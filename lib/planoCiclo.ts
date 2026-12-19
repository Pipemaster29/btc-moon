/**
 * O PLANO, pedido em 07/12 como "a estratégia [...] menos radical": entrar no
 * fundo igual ao algoritmo da aba Bitcoin, comprado a 3x com 60% do dinheiro;
 * guardar o resto e o US$ 1 mil de cada mês como margem e "fazer DCA toda vez
 * que o BTC cair 10–15%" — "caiu 10% bota dos 40% que estão parados como
 * margem bota 5% dele, caiu 15% bota 10%, caiu 20% bota 15%. E por aí vai" —;
 * no sinal de topo, "vender a posição toda e abrir um short com 50% do
 * dinheiro", segurado até o fundo seguinte. "Fica só olhando e vendo ele."
 *
 * A LEITURA DO PEDIDO, onde ele deixa margem para mais de uma:
 *
 * - "60% comprado a 3x": 60% do patrimônio vira MARGEM à alavancagem de 3x —
 *   nocional de 1,8x o patrimônio. Os outros 40% são a RESERVA (`reserva`), que
 *   na margem cruzada já protege a posição sem estar nela;
 * - a escada mede a queda a partir do TOPO: o maior fechamento desde a compra.
 *   Cada degrau é uma limitada que já está no livro antes da vela e põe uma
 *   fração da reserva como margem, a 3x. A fração é da reserva de quando a
 *   escada foi armada (`base`), "dos 40% que estão parados" — e por isso ela
 *   para em −30%: com 5%, 10%, 15%, 20% e 25%, 75% da reserva já entrou, e o
 *   degrau seguinte (30% a −35%) passaria do que existe. Um fechamento acima do
 *   topo rearma a escada inteira com a reserva daquele dia;
 * - "short com 50% do dinheiro": nocional de 0,5x o patrimônio. A medição põe
 *   0, 1x e 1,5x ao lado;
 * - "gerenciamento de risco": o pedido não diz um número. A guarda (`guarda`)
 *   é a regra que a medição testa: nenhuma compra deixa a liquidação a menos
 *   de uma distância do preço da compra — a ordem encolhe até caber. No plano
 *   como escrito, sem guarda.
 *
 * O MOTOR é o da conta alavancada (`lib/alavancado.ts`): as mesmas velas (a
 * Bitstamp antes de 08/09/2019, o perpétuo da Binance depois), a liquidação da
 * margem cruzada pela fórmula da Binance na mínima da marcação, o financiamento
 * cobrado no fechamento, só vela fechada decide e a ordem do fechamento sai na
 * abertura seguinte; a compra parada do ciclo e os degraus da escada executam
 * DENTRO da vela, e a mínima conta depois de toda compra do dia. A escada só
 * vale da vela seguinte à compra: na vela da compra não se sabe se a mínima
 * veio antes ou depois dela.
 *
 * Unidades: as de `lib/alavancado.ts`. `fracaoCompra`, `fracao` e `vendida` são
 * frações do PATRIMÔNIO (a última, de nocional); `queda` e `guarda`, do PREÇO;
 * `reserva` e `base`, DÓLARES.
 *
 * **Puro e sem `node:`**: a medição e a página chamam as mesmas funções.
 */
import * as A from "./alavancado";
import type { Degrau } from "./robos";

const DIA = 86_400;

export interface DegrauEscada {
  /** A queda a partir do topo, fração do PREÇO. */
  queda: number;
  /** A fração da reserva armada que entra como margem. */
  fracao: number;
}

export interface RegrasPlano {
  /** A fração do patrimônio que vira margem na compra do fundo (os "60%"). */
  fracaoCompra: number;
  /** A alavancagem da margem (o "3x"), na compra e na escada. */
  alavancagem: number;
  escada: DegrauEscada[];
  /** A liquidação depois de uma compra fica pelo menos esta fração abaixo do preço dela (acima, na vendida); nulo, sem guarda. */
  guarda: number | null;
  /** O nocional da vendida no sinal de topo, em fração do patrimônio; zero fica em dólar. */
  vendida: number;
  /** Vende no sinal de topo. Falso: segura a comprada para sempre — o "abre um 3x e não é liquidado nunca mais". */
  vende: boolean;
  /**
   * O corte: uma ordem parada a esta fração da liquidação (acima dela na
   * comprada, abaixo na vendida) reduz a posição até a liquidação voltar a
   * `volta` do preço. Nulo, sem corte — o plano como escrito.
   */
  corte?: number | null;
  /** Até onde o corte devolve a liquidação, fração do PREÇO (padrão `VOLTA_DO_CORTE`). */
  volta?: number;
  /**
   * A escada só nos primeiros N dias da comprada — "o ano do 364 em diante seria
   * o ano de acumulação", e nos outros "não fazer nada, só deixar o dinheiro lá
   * para diminuir o preço de liquidação". Nulo: a escada vale a comprada inteira.
   */
  acumulacaoDias?: number | null;
  /**
   * O piso do ciclo: nenhuma compra deixa a liquidação acima da menor mínima
   * desde que a comprada saiu (o fundo do urso) — "o preço médio não poderia
   * subir suficiente para ser liquidado numa correção". A ordem encolhe até
   * caber, como na guarda. Na vendida, a liquidação fica acima da maior máxima
   * da comprada.
   */
  piso?: boolean;
  /**
   * Fora da acumulação, esta fração do aporte do mês compra BTC À VISTA, fora da
   * conta, e fica guardada — "os 1k dos outros anos 500 para margem e outros 500
   * spot". O à vista não é margem: não baixa a liquidação e não é liquidado.
   */
  aporteAVista?: number;
  /**
   * De onde sai o dinheiro da escada (pedido de 07/12, à noite: "o lucro deixa no
   * caixa e não usa ele, e os 1k por mês"). Nulo: da reserva inteira — os 40% da
   * compra, que desde o 2º ciclo carregam o lucro do anterior, mais os aportes.
   * "aporte": só dos aportes entrados desde a compra, com as mesmas frações do
   * que estiver juntado quando a escada é armada; "mil": cada degrau põe até
   * US$ 1 mil desse mesmo pote. O resto fica na conta, segurando a posição.
   */
  escadaDoAporte?: "aporte" | "mil" | null;
  /**
   * O tamanho pela volatilidade (regra 13 do guia de 19/12: "posição = alvo ÷
   * volatilidade do ativo"): na compra, a fração vira `fracaoCompra` ×
   * `anual` ÷ a volatilidade anual dos fechamentos dos `janela` dias ANTES do
   * dia da compra, entre `piso` e `teto` vezes. Nulo, a fração fixa do pedido.
   */
  alvoVol?: { anual: number; janela: number; piso: number; teto: number } | null;
}

/**
 * A volatilidade ANUAL (desvio dos retornos diários de fechamento × √365) dos
 * `janela` dias antes do dia `i`: o próprio dia fica de fora, porque a compra
 * acontece dentro dele. Nulo sem dias suficientes.
 */
export function volatilidadeAnual(serie: readonly A.DiaConta[], i: number, janela: number): number | null {
  if (i - janela - 1 < 0) return null;
  const r: number[] = [];
  for (let k = i - janela; k < i; k++) {
    const a = serie[k - 1].fecha, b = serie[k].fecha;
    if (!(a > 0) || !(b > 0)) return null;
    r.push(Math.log(b / a));
  }
  const m = r.reduce((x, y) => x + y, 0) / r.length;
  const v = r.reduce((x, y) => x + (y - m) ** 2, 0) / (r.length - 1);
  const d = Math.sqrt(v) * Math.sqrt(365);
  return d > 0 && Number.isFinite(d) ? d : null;
}

/** A janela de acumulação do pedido: um ano depois da compra do fundo. */
export const ACUMULACAO_DO_PEDIDO = 365;
/** A taxa da compra à vista, a mesma do à vista da conta alavancada (`dcaAVista`). */
export const TAXA_A_VISTA = 0.001;

/** Até onde o corte devolve a liquidação: 50% abaixo do preço (acima, na vendida). Escolhido antes de medir, como os 20%. */
export const VOLTA_DO_CORTE = 0.5;

/** A escada do pedido: −10% → 5%, −15% → 10%, −20% → 15%, "e por aí vai" até −30% → 25%. */
export const ESCADA_DO_PEDIDO: DegrauEscada[] = [
  { queda: 0.1, fracao: 0.05 },
  { queda: 0.15, fracao: 0.1 },
  { queda: 0.2, fracao: 0.15 },
  { queda: 0.25, fracao: 0.2 },
  { queda: 0.3, fracao: 0.25 },
];

/** O plano como foi escrito. */
export const PLANO_DO_PEDIDO: RegrasPlano = { fracaoCompra: 0.6, alavancagem: 3, escada: ESCADA_DO_PEDIDO, guarda: null, vendida: 0.5, vende: true, corte: null };

export type FasePlano = "fora" | "comprado" | "vendido";

export interface EstadoPlano {
  t: number;
  fase: FasePlano;
  qtd: number;
  entrada: number;
  caixa: number;
  patrimonio: number;
  nocional: number;
  alavancagem: number;
  liquidacao: number;
  /** Os dólares fora da posição que o plano guarda para a escada. */
  reserva: number;
  /** O maior fechamento desde a compra (NaN fora da comprada). */
  topo: number;
  /** A reserva de quando a escada foi armada. */
  base: number;
  /** Os índices dos degraus que já executaram desde o topo. */
  feitos: number[];
  /** O dia em que a comprada abriu (NaN fora dela). */
  compradoDesde: number;
  /** O piso do ciclo da posição de agora (NaN sem `piso` ou sem posição). */
  piso: number;
  /** O BTC guardado à vista, fora da conta. */
  aVista: number;
}

export interface OrdemPlano {
  tipo: "compra parada" | "escada" | "corte" | "liquidação";
  preco: number;
  texto: string;
}

export interface ResultadoPlano {
  curva: A.PontoConta[];
  operacoes: A.Operacao[];
  liquidacoes: number;
  /** Degraus que a guarda ou a margem disponível barraram inteiros. */
  barrados: number;
  /** Quantas vezes o corte reduziu a posição. */
  cortes: number;
  final: number;
  aportado: number;
  pago: A.ResultadoConta["pago"];
  estado: EstadoPlano;
  amanha: { naAbertura: string[]; noLivro: OrdemPlano[] };
}

const vezes = (x: number) => `${x.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x`;
const usd = (x: number) => `US$ ${Math.round(x).toLocaleString("pt-BR")}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function simularPlano(
  serie: A.DiaConta[],
  regime: A.PassoRegime[],
  regras: RegrasPlano,
  opcoes: { inicio: number; capital?: number; aporte?: number; degraus?: readonly Degrau[]; custos?: A.Custos },
): ResultadoPlano {
  const capital = opcoes.capital ?? A.CAPITAL_3X;
  const aporteMensal = opcoes.aporte ?? A.APORTE_3X;
  const degraus = opcoes.degraus ?? A.DEGRAUS_BTCUSDT;
  const c = opcoes.custos ?? A.CUSTOS;
  const alav = regras.alavancagem;
  const volta = regras.volta ?? VOLTA_DO_CORTE;
  // Os degraus do mais raso ao mais fundo: na vela, o nível mais alto é alcançado primeiro.
  const escada = regras.escada.map((e, j) => ({ ...e, j })).sort((a, b) => a.queda - b.queda);
  // A fração da compra no dia `i`: a do pedido, ou pela volatilidade lida até a véspera.
  const fracaoNoDia = (i: number): number => {
    const av = regras.alvoVol;
    if (!av) return regras.fracaoCompra;
    const v = volatilidadeAnual(serie, i, av.janela);
    if (v === null) return regras.fracaoCompra;
    return regras.fracaoCompra * Math.min(av.teto, Math.max(av.piso, av.anual / v));
  };

  let caixa = 0;
  let qtd = 0;
  let entrada = 0;
  let fase = "fora" as FasePlano;
  let reserva = 0;
  let topo = NaN;
  let base = 0;
  // O pote da escada só com os aportes desde a compra (`escadaDoAporte`), e o dele quando a escada foi armada.
  let pote = 0;
  let basePote = 0;
  let feitos = new Set<number>();
  let armada = false;
  let liquidacoes = 0;
  let barrados = 0;
  let cortes = 0;
  let aportado = 0;
  let compradoDesde = NaN;
  // O fundo e o topo do ciclo, lidos só com o passado: a menor mínima desde que a
  // comprada saiu (começa na do ano antes do início) e a maior máxima desde que ela entrou.
  let minimaDesdeSaida = Infinity;
  for (const d of serie) if (d.t >= opcoes.inicio - 365 * DIA && d.t < opcoes.inicio) minimaDesdeSaida = Math.min(minimaDesdeSaida, d.baixa);
  let maximaDesdeCompra = -Infinity;
  // O limite que a liquidação não passa na posição de agora (NaN: sem limite).
  let limite = NaN;
  let aVista = 0;
  const naAcumulacao = (t: number) => fase === "comprado" && (regras.acumulacaoDias == null || t - compradoDesde < regras.acumulacaoDias * DIA);
  const pago = { financiamento: 0, taxas: 0 };
  const curva: A.PontoConta[] = [];
  const operacoes: A.Operacao[] = [];
  let iUltimo = -1;

  const patrimonio = (p: number) => caixa + qtd * (p - entrada);
  const liq = () => A.precoDeLiquidacao(qtd, entrada, caixa, degraus);
  const escorregada = (b: number, valor: number) => b + c.impacto * Math.sqrt(Math.abs(valor) / 1e6);

  // A conta depois de levar a posição a `alvoQtd` ao preço `p`, sem mexer na de agora.
  const depois = (alvoQtd: number, p: number, taxa: number) => {
    let q = qtd;
    let e = entrada;
    let cx = caixa;
    const dq = alvoQtd - q;
    if (q !== 0 && Math.sign(alvoQtd) !== Math.sign(q)) {
      cx += q * (p - e);
      q = 0;
      e = 0;
    }
    const resto = alvoQtd - q;
    if (resto !== 0) {
      if (q === 0 || Math.sign(resto) === Math.sign(q)) {
        e = (q * e + resto * p) / (q + resto);
        q += resto;
      } else {
        cx += -resto * (p - e);
        q += resto;
        if (Math.abs(q) < 1e-12) {
          q = 0;
          e = 0;
        }
      }
    }
    cx -= Math.abs(dq) * p * taxa;
    return { q, e, cx, dq };
  };
  const negociar = (alvoQtd: number, p: number, taxa: number) => {
    const r = depois(alvoQtd, p, taxa);
    if (Math.abs(r.dq) * p < 1) return 0;
    qtd = r.q;
    entrada = r.e;
    caixa = r.cx;
    pago.taxas += Math.abs(r.dq) * p * taxa;
    return r.dq;
  };
  // A liquidação depois de levar a posição a `alvoQtd` fica a pelo menos `distancia`
  // do preço, e aquém do `teto` (o piso do ciclo: abaixo dele na comprada, acima na vendida)?
  const cabe = (alvoQtd: number, p: number, taxa: number, distancia: number | null, teto = NaN) => {
    if (alvoQtd === 0 || (distancia === null && !Number.isFinite(teto))) return true;
    const r = depois(alvoQtd, p, taxa);
    const l = A.precoDeLiquidacao(r.q, r.e, r.cx, degraus);
    if (!Number.isFinite(l)) return true;
    if (alvoQtd > 0) return (distancia === null || l <= (1 - distancia) * p) && (!Number.isFinite(teto) || l <= teto);
    return (distancia === null || l >= (1 + distancia) * p) && (!Number.isFinite(teto) || l >= teto);
  };
  // O maior alvo entre `de` e `alvoQtd` que cabe (busca binária: a liquidação anda com o tamanho).
  const oMaiorQueCabe = (de: number, alvoQtd: number, p: number, taxa: number, distancia: number | null, teto = NaN) => {
    if (cabe(alvoQtd, p, taxa, distancia, teto)) return alvoQtd;
    if (!cabe(de, p, taxa, distancia, teto)) return de;
    let lo = de;
    let hi = alvoQtd;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (cabe(m, p, taxa, distancia, teto)) lo = m;
      else hi = m;
    }
    return lo;
  };
  // O maior alvo, entre a posição de agora (zero, se muda de lado) e o pedido, que cabe na guarda e no piso.
  const naGuarda = (alvoQtd: number, p: number, taxa: number) =>
    oMaiorQueCabe(Math.sign(qtd) === Math.sign(alvoQtd) ? qtd : 0, alvoQtd, p, taxa, regras.guarda, regras.piso ? limite : NaN);
  // O nível da ordem parada do corte: a `corte` da liquidação, do lado do preço.
  const nivelDoCorte = () => {
    if (!regras.corte || qtd === 0) return NaN;
    const l = liq();
    if (!Number.isFinite(l) || l <= 0) return NaN;
    return qtd > 0 ? l / (1 - regras.corte) : l / (1 + regras.corte);
  };
  const registrar = (t: number, tipo: A.TipoOperacao, dq: number, preco: number, motivo: string, onde: A.Operacao["onde"]) => {
    operacoes.push({ t, tipo, qtd: dq, preco, nocional: Math.abs(qtd) * preco, patrimonio: patrimonio(preco), liquidacao: liq(), motivo, onde });
  };
  // A margem que a posição de agora prende à alavancagem do plano; o resto do patrimônio é a reserva.
  const livre = (p: number) => Math.max(0, patrimonio(p) - (Math.abs(qtd) * p) / alav);

  // Vai à comprada do plano ao preço `p` (já com a escorregada): fecha a vendida se houver.
  // O piso é o fundo do ciclo até a abertura do dia da compra: a mínima do próprio
  // dia pode ter vindo depois dela.
  const comprar = (d: A.DiaConta, p: number, motivo: string, onde: A.Operacao["onde"], fracao = regras.fracaoCompra) => {
    const pl = patrimonio(p);
    if (!(pl > 0)) return;
    const antes = qtd;
    limite = Math.min(minimaDesdeSaida, d.abre);
    const alvo = naGuarda((fracao * alav * pl) / p, p, c.taxaMercado);
    const dq = negociar(alvo, p, c.taxaMercado);
    if (dq !== 0) registrar(d.t, antes > 0 ? "aumenta" : "abre", dq, p, motivo, onde);
    fase = qtd > 0 ? "comprado" : "fora";
    if (fase === "comprado") {
      compradoDesde = d.t;
      maximaDesdeCompra = Math.max(d.abre, p);
    } else limite = NaN;
    reserva = livre(p);
    pote = 0;
    topo = p;
    feitos = new Set();
    armada = false;
  };
  // Vende tudo e abre a vendida do plano, na abertura. O teto da vendida é a maior máxima da comprada.
  const venderTudo = (d: A.DiaConta, motivo: string) => {
    const pl = patrimonio(d.abre);
    const alvoN = -regras.vendida * Math.max(pl, 0);
    const valor = Math.abs(alvoN - qtd * d.abre);
    const p = d.abre * (1 - escorregada(c.escorregadaMercado, valor));
    limite = Math.max(maximaDesdeCompra, d.abre);
    const alvo = naGuarda(alvoN / p, p, c.taxaMercado);
    const dq = negociar(alvo, p, c.taxaMercado);
    if (dq !== 0) registrar(d.t, qtd === 0 ? "fecha" : "abre", dq, p, motivo, "abertura");
    fase = qtd < 0 ? "vendido" : "fora";
    if (fase !== "vendido") limite = NaN;
    reserva = livre(p);
    topo = NaN;
    feitos = new Set();
    armada = false;
    compradoDesde = NaN;
    minimaDesdeSaida = d.abre;
  };

  for (let i = 0; i < serie.length; i++) {
    const d = serie[i];
    if (d.t < opcoes.inicio) continue;
    const reg = regime[i];
    const ontem = iUltimo >= 0 ? serie[iUltimo] : null;
    const viradaDoMes = !ontem || new Date(ontem.t * 1000).getUTCMonth() !== new Date(d.t * 1000).getUTCMonth();
    // Sem venda, a comprada fica para sempre; o regime só decide a primeira compra (e a de depois de uma liquidação).
    const alta = reg.alta || (!regras.vende && fase === "comprado");

    // 1. O dinheiro do mês, antes da abertura: vai para a reserva — fora da
    // acumulação, a parte `aporteAVista` compra BTC à vista na abertura.
    let aporte = 0;
    if (iUltimo < 0) aporte = capital;
    else if (viradaDoMes) aporte = aporteMensal;
    const paraAVista = iUltimo >= 0 && !naAcumulacao(d.t) ? aporte * (regras.aporteAVista ?? 0) : 0;
    if (paraAVista > 0) {
      aVista += (paraAVista * (1 - TAXA_A_VISTA)) / d.abre;
      pago.taxas += paraAVista * TAXA_A_VISTA;
    }
    caixa += aporte - paraAVista;
    aportado += aporte;
    reserva += aporte - paraAVista;
    // O aporte que entra com a escada armada soma à base dela: sem isso, entre dois
    // topos o dinheiro novo nunca entraria (a base é a do último topo).
    if (iUltimo >= 0) {
      pote += aporte - paraAVista;
      if (armada) basePote += aporte - paraAVista;
    }

    // 2. Na abertura: o que o fechamento de ontem decidiu.
    if (alta && fase !== "comprado") {
      const pl = patrimonio(d.abre);
      const fr = fracaoNoDia(i);
      const valor = Math.abs(fr * alav * pl - qtd * d.abre);
      comprar(
        d,
        d.abre * (1 + escorregada(c.escorregadaMercado, valor)),
        fase === "vendido"
          ? `o regime virou de alta: fecha a vendida e compra ${pct(fr)} do patrimônio a ${vezes(alav)}`
          : `o regime está de alta: compra ${pct(fr)} do patrimônio a ${vezes(alav)}`,
        "abertura",
        fr,
      );
    } else if (!alta && fase === "comprado") {
      venderTudo(
        d,
        regras.vendida > 0
          ? `o sinal de topo do ciclo: vende tudo e abre vendida de ${vezes(regras.vendida)} o patrimônio até o fundo`
          : "o sinal de topo do ciclo: vende tudo e fica em dólar até o fundo",
      );
    }

    // 3. Dentro da vela. Primeiro a compra parada do ciclo, que confirma o fundo.
    if (!alta && fase !== "comprado" && reg.parada !== null && d.alta >= reg.parada) {
      const nivel = Math.max(d.abre, reg.parada);
      const fr = fracaoNoDia(i);
      const valor = fr * alav * Math.max(patrimonio(nivel), 0);
      const p = Math.min(d.alta, nivel * (1 + escorregada(c.escorregadaParada, valor)));
      comprar(
        d,
        p,
        `compra parada do ciclo a ${usd(reg.parada)} alcançada: fundo confirmado, ${fase === "vendido" ? "fecha a vendida e " : ""}compra ${pct(fr)} do patrimônio a ${vezes(alav)}`,
        "vela",
        fr,
      );
    }

    // Depois o que a vela alcança descendo (ou subindo, na vendida), do primeiro
    // nível ao último: os degraus da escada e o corte.
    for (let passo = 0; passo < 40; passo++) {
      const degrau = fase === "comprado" && armada && naAcumulacao(d.t) ? escada.find((e) => !feitos.has(e.j)) : undefined;
      const nivelDegrau = degrau ? topo * (1 - degrau.queda) : NaN;
      const alcancaDegrau = degrau !== undefined && d.baixa <= nivelDegrau * (1 - c.toqueLimitada);
      const nc = nivelDoCorte();
      const alcancaCorte = Number.isFinite(nc) && (qtd > 0 ? d.baixa <= nc : d.alta >= nc);
      if (alcancaDegrau && (!alcancaCorte || qtd < 0 || nivelDegrau >= nc)) {
        feitos.add(degrau.j);
        const p = Math.min(nivelDegrau, d.abre);
        const doAporte = regras.escadaDoAporte ?? null;
        const margem =
          doAporte === null
            ? Math.min(degrau.fracao * base, reserva, livre(p))
            : Math.min(doAporte === "mil" ? 1_000 : degrau.fracao * basePote, pote, reserva, livre(p));
        const alvo = margem > 10 ? naGuarda(qtd + (alav * margem) / p, p, c.taxaLimitada) : qtd;
        const dq = alvo - qtd > 1e-9 ? negociar(alvo, p, c.taxaLimitada) : 0;
        if (dq === 0) {
          barrados++;
          continue;
        }
        reserva = Math.max(0, reserva - (dq * p) / alav);
        pote = Math.max(0, pote - (dq * p) / alav);
        registrar(
          d.t,
          "aumenta",
          dq,
          p,
          `escada: −${pct(degrau.queda)} do topo de ${usd(topo)}, põe ${pct(degrau.fracao)} da reserva (${usd((dq * p) / alav)}) a ${vezes(alav)}`,
          "vela",
        );
        continue;
      }
      if (alcancaCorte) {
        const gatilho = qtd > 0 ? Math.min(d.abre, nc) : Math.max(d.abre, nc);
        const p = gatilho * (1 + (qtd > 0 ? -1 : 1) * escorregada(c.escorregadaParada, Math.abs(qtd) * gatilho));
        if (!(p > 0) || !(patrimonio(p) > 0)) break;
        const alvo = oMaiorQueCabe(0, qtd, p, c.taxaMercado, volta);
        const dq = Math.abs(alvo) < Math.abs(qtd) - 1e-12 ? negociar(alvo, p, c.taxaMercado) : 0;
        if (dq === 0) break;
        cortes++;
        reserva += (Math.abs(dq) * p) / alav;
        registrar(d.t, "corte", dq, p, `o preço chegou a ${pct(regras.corte!)} da liquidação: a parada ${qtd >= 0 ? "vende" : "recompra"} até a liquidação voltar a ${pct(volta)} do preço`, "vela");
        continue;
      }
      break;
    }

    // 4. A liquidação, na mínima (ou máxima) da marcação, depois de toda compra do dia.
    const pl = liq();
    const folga = qtd !== 0 && Number.isFinite(pl) && pl > 0 ? (qtd > 0 ? Math.min(d.baixaLiq, d.abre) / pl - 1 : pl / Math.max(d.altaLiq, d.abre) - 1) : null;
    if (qtd !== 0 && Number.isFinite(pl) && ((qtd > 0 && pl > 0 && Math.min(d.baixaLiq, d.abre) <= pl) || (qtd < 0 && Math.max(d.altaLiq, d.abre) >= pl))) {
      const dq = -qtd;
      liquidacoes++;
      qtd = 0;
      entrada = 0;
      caixa = 0;
      reserva = 0;
      pote = 0;
      fase = "fora";
      topo = NaN;
      feitos = new Set();
      armada = false;
      compradoDesde = NaN;
      limite = NaN;
      minimaDesdeSaida = Infinity;
      operacoes.push({ t: d.t, tipo: "liquidada", qtd: dq, preco: pl, nocional: 0, patrimonio: 0, liquidacao: NaN, motivo: `o preço de marcação chegou à liquidação, ${usd(pl)}: a corretora leva a conta inteira`, onde: "vela" });
    }

    // 5. O financiamento do dia, no fechamento. Na estimativa, a vendida não recebe.
    if (qtd !== 0) {
      const f = d.financiamento * c.financiamento;
      const taxa = d.fonte === "bitstamp" && qtd < 0 ? Math.min(f, 0) : f;
      caixa -= qtd * d.fecha * taxa;
      pago.financiamento += qtd * d.fecha * taxa;
    }

    // 6. O fechamento arma a escada (no dia da compra) ou a rearma (num topo novo).
    if (fase === "comprado") {
      if (!armada || d.fecha > topo) {
        topo = Math.max(topo, d.fecha);
        armada = true;
        feitos = new Set();
        base = reserva;
        basePote = pote;
      }
    }

    // O fundo e o topo do ciclo andam com o dia que fechou.
    if (fase === "comprado") maximaDesdeCompra = Math.max(maximaDesdeCompra, d.alta);
    else minimaDesdeSaida = Math.min(minimaDesdeSaida, d.baixa);

    curva.push({ t: d.t, patrimonio: patrimonio(d.fecha) + aVista * d.fecha, aporte, nocional: Math.abs(qtd) * d.fecha, lado: Math.sign(qtd), liquidacao: liq(), fecha: d.fecha, folga });
    iUltimo = i;
  }

  // As ordens para a vela seguinte ao último fechamento.
  const amanha: ResultadoPlano["amanha"] = { naAbertura: [], noLivro: [] };
  const ult = iUltimo >= 0 ? serie[iUltimo] : null;
  const regAmanha = regime[iUltimo + 1] ?? null;
  if (ult) {
    if (new Date((ult.t + DIA) * 1000).getUTCMonth() !== new Date(ult.t * 1000).getUTCMonth())
      amanha.naAbertura.push(`entra o aporte de ${usd(aporteMensal)}, que vai para a reserva`);
    const altaAmanha = regAmanha ? regAmanha.alta || (!regras.vende && fase === "comprado") : fase === "comprado";
    if (altaAmanha && fase !== "comprado") amanha.naAbertura.push(`o regime virou de alta: ${fase === "vendido" ? "fecha a vendida e " : ""}compra ${pct(regras.fracaoCompra)} do patrimônio a ${vezes(alav)}`);
    if (!altaAmanha && fase === "comprado") amanha.naAbertura.push(`o sinal de topo: vende tudo${regras.vendida > 0 ? ` e abre vendida de ${vezes(regras.vendida)}` : ""}`);
    if (!altaAmanha && fase !== "comprado" && regAmanha?.parada)
      amanha.noLivro.push({
        tipo: "compra parada",
        preco: regAmanha.parada,
        texto: `o ciclo confirma o fundo: ${fase === "vendido" ? "fecha a vendida e " : ""}compra ${pct(regras.fracaoCompra)} do patrimônio a ${vezes(alav)}`,
      });
    if (fase === "comprado" && armada && naAcumulacao(ult.t + DIA))
      for (const e of escada) {
        if (feitos.has(e.j)) continue;
        amanha.noLivro.push({ tipo: "escada", preco: topo * (1 - e.queda), texto: `−${pct(e.queda)} do topo: põe ${pct(e.fracao)} da reserva armada (${usd(Math.min(e.fracao * base, reserva))}) a ${vezes(alav)}` });
      }
    const nc = nivelDoCorte();
    if (Number.isFinite(nc)) amanha.noLivro.push({ tipo: "corte", preco: nc, texto: `${qtd > 0 ? "vende" : "recompra"} até a liquidação voltar a ${pct(volta)} do preço` });
    const l = liq();
    if (qtd !== 0 && Number.isFinite(l) && l > 0) amanha.noLivro.push({ tipo: "liquidação", preco: l, texto: "o preço de marcação que liquida a conta" });
  }

  const precoFim = ult?.fecha ?? NaN;
  const plFim = patrimonio(precoFim);
  return {
    curva,
    operacoes,
    liquidacoes,
    barrados,
    cortes,
    final: curva.at(-1)?.patrimonio ?? 0,
    aportado,
    pago,
    estado: {
      t: ult?.t ?? 0,
      fase,
      qtd,
      entrada,
      caixa,
      patrimonio: plFim,
      nocional: Math.abs(qtd) * precoFim,
      alavancagem: plFim > 0 ? (Math.abs(qtd) * precoFim) / plFim : NaN,
      liquidacao: liq(),
      reserva,
      topo,
      base,
      feitos: [...feitos],
      compradoDesde,
      piso: limite,
      aVista,
    },
    amanha,
  };
}

/**
 * Se a compra parada executar em `preco`: a comprada que o plano abriria (com
 * a vendida fechada), a liquidação dela, a reserva e os degraus da escada a
 * partir dali — supondo o topo no próprio preço da compra, que é onde ele
 * começa. Para a tela: "o que acontece quando a ordem de hoje executar".
 */
export function seComprarNaParada(
  estado: Pick<EstadoPlano, "qtd" | "entrada" | "caixa">,
  regras: RegrasPlano,
  preco: number,
  custos: A.Custos = A.CUSTOS,
  degraus: readonly Degrau[] = A.DEGRAUS_BTCUSDT,
): { preco: number; qtd: number; nocional: number; liquidacao: number; reserva: number; patrimonio: number; escada: { preco: number; margem: number }[] } | null {
  const p = preco * (1 + custos.escorregadaParada);
  const pl = estado.caixa + estado.qtd * (p - estado.entrada);
  if (!(pl > 0) || !(p > 0)) return null;
  const nocional = regras.fracaoCompra * regras.alavancagem * pl;
  const qtd = nocional / p;
  const caixa = pl - (Math.abs(qtd) + Math.abs(estado.qtd)) * p * custos.taxaMercado;
  const reserva = Math.max(0, caixa - nocional / regras.alavancagem);
  return {
    preco: p,
    qtd,
    nocional,
    liquidacao: A.precoDeLiquidacao(qtd, p, caixa, degraus),
    reserva,
    patrimonio: caixa,
    // Com a escada dos aportes, o pote zera na compra: o degrau só tem dinheiro depois do primeiro aporte.
    escada: [...regras.escada].sort((a, b) => a.queda - b.queda).map((e) => ({ preco: p * (1 - e.queda), margem: regras.escadaDoAporte ? 0 : e.fracao * reserva })),
  };
}

/** A grade da medição: as peças do plano, uma a uma, em volta dos números do pedido. */
export function gradeDoPlano(): RegrasPlano[] {
  const saida: RegrasPlano[] = [];
  for (const fracaoCompra of [0.4, 0.6, 0.8, 1])
    for (const alavancagem of [2, 3])
      for (const escada of [[], ESCADA_DO_PEDIDO])
        for (const guarda of [null, 0.5])
          for (const corte of [null, 0.2])
            for (const vendida of [0, 0.5, 1, 1.5]) saida.push({ fracaoCompra, alavancagem, escada, guarda, vendida, vende: true, corte });
  return saida;
}

export function nomeDoPlano(r: RegrasPlano): string {
  const compra = `${pct(r.fracaoCompra)} a ${vezes(r.alavancagem)}`;
  const escada = r.escada.length ? `escada até −${pct(Math.max(...r.escada.map((e) => e.queda)))}` : "sem escada";
  const guarda = r.guarda === null ? "sem guarda" : `guarda de ${pct(r.guarda)}`;
  const venda = !r.vende ? "nunca vende" : r.vendida > 0 ? `vendida de ${vezes(r.vendida)}` : "em dólar no urso";
  const corte = r.corte ? `, corte a ${pct(r.corte)} da liquidação` : "";
  const acumula = r.escada.length && r.acumulacaoDias != null ? `, escada só nos ${r.acumulacaoDias} dias depois do fundo` : "";
  const piso = r.piso ? ", piso do ciclo" : "";
  const aVista =
    (r.aporteAVista ? `, ${pct(r.aporteAVista)} do aporte à vista fora da acumulação` : "") +
    (r.escadaDoAporte === "aporte" ? ", escada só com os aportes" : r.escadaDoAporte === "mil" ? ", escada de US$ 1 mil por degrau dos aportes" : "");
  return `${compra}, ${escada}${acumula}, ${guarda}${piso}${corte}, ${venda}${aVista}`;
}

export function chaveDoPlano(r: RegrasPlano): string {
  return [
    r.fracaoCompra,
    r.alavancagem,
    r.escada.map((e) => `${e.queda}:${e.fracao}`).join(","),
    r.guarda ?? "-",
    r.vendida,
    r.vende,
    r.corte ?? "-",
    r.volta ?? VOLTA_DO_CORTE,
    r.acumulacaoDias ?? "-",
    r.piso ? 1 : 0,
    r.aporteAVista ?? 0,
    r.escadaDoAporte ?? "-",
  ].join("|");
}

// ---------------------------------------------------------------- as contas e a medição gravada

/** As duas agendas do ciclo: a da aba Bitcoin (datas de hoje) e a que só usa as datas que se sabiam em cada dia. */
export type IdAgenda = "publicada" | "aprendida";

/** As contas que a medição e a página mostram lado a lado. */
export const CONTAS_DO_PLANO: { id: "pedido" | "corte" | "semEscada" | "semVendida"; nome: string; regras: RegrasPlano }[] = [
  { id: "pedido", nome: "o plano como escrito", regras: PLANO_DO_PEDIDO },
  { id: "corte", nome: "o plano com corte", regras: { ...PLANO_DO_PEDIDO, corte: 0.2 } },
  { id: "semEscada", nome: "sem a escada", regras: { ...PLANO_DO_PEDIDO, escada: [] } },
  { id: "semVendida", nome: "sem a vendida", regras: { ...PLANO_DO_PEDIDO, vendida: 0 } },
];

/**
 * A ESTRATÉGIA DO CICLO DE 2026, AO VIVO (07/12, a pedido: "coloque esse
 * algoritmo no ao vivo com essa estratégia para o ciclo de 2026 [...] com
 * alerta de que iria comprar"). Roda com a agenda APRENDIDA (as datas que se
 * sabiam em cada dia), a do pedido de "entender o passado para ajustar e
 * prever o futuro". São três contas desde 12/2018, medidas na mesma noite:
 * sem a escada (a recomendada: nunca liquidada nas 8 colunas), a versão do
 * usuário (a escada só com os aportes desde a compra, o lucro parado) e ela com
 * o corte, que é a única das três que tem uma ordem para não ser liquidada.
 */
export const ESTRATEGIA_2026: { id: "semEscada" | "aportes" | "aportesCorte"; nome: string; regras: RegrasPlano }[] = [
  { id: "semEscada", nome: "sem a escada (a recomendada)", regras: { ...PLANO_DO_PEDIDO, escada: [] } },
  { id: "aportes", nome: "escada só com os aportes", regras: { ...PLANO_DO_PEDIDO, escadaDoAporte: "aporte" } },
  { id: "aportesCorte", nome: "escada só com os aportes + corte", regras: { ...PLANO_DO_PEDIDO, escadaDoAporte: "aporte", corte: 0.2 } },
];

/**
 * As FASES (07/12, a pedido: "anos de acumulação e anos de não fazer nada só
 * deixar o dinheiro lá para diminuir o preço de liquidação [...] o preço médio
 * não poderia subir suficiente para ser liquidado [...] 500 para margem e
 * outros 500 spot"): as peças uma a uma sobre o plano como escrito, cada uma
 * com e sem o corte. Os números (365 dias, metade à vista) vêm do pedido e
 * foram fixados antes de medir.
 */
export const FASES_DO_PLANO: { id: string; nome: string; regras: RegrasPlano }[] = [
  { id: "pedido", nome: "o plano como escrito", regras: PLANO_DO_PEDIDO },
  { id: "acumula", nome: "escada só no 1º ano", regras: { ...PLANO_DO_PEDIDO, acumulacaoDias: ACUMULACAO_DO_PEDIDO } },
  { id: "piso", nome: "1º ano + piso do ciclo", regras: { ...PLANO_DO_PEDIDO, acumulacaoDias: ACUMULACAO_DO_PEDIDO, piso: true } },
  { id: "pisoAVista", nome: "1º ano + piso + metade do aporte à vista", regras: { ...PLANO_DO_PEDIDO, acumulacaoDias: ACUMULACAO_DO_PEDIDO, piso: true, aporteAVista: 0.5 } },
  { id: "aVista", nome: "1º ano + metade do aporte à vista", regras: { ...PLANO_DO_PEDIDO, acumulacaoDias: ACUMULACAO_DO_PEDIDO, aporteAVista: 0.5 } },
  { id: "semEscada", nome: "sem a escada", regras: { ...PLANO_DO_PEDIDO, escada: [] } },
];

export type ContaMedida = A.Ficha & {
  emDinheiro: A.QuedaEmDinheiro;
  perto: A.PertoDaLiquidacao | null;
  /** Os dias das liquidações. */
  datas: number[];
  cortesFeitos: number;
  barrados: number;
  pago: A.ResultadoConta["pago"];
};

type Mediana = { mediana: number; liquidadas: number; n: number };

/** `data/plano-medicao.json`, gravado por `npm run medir-plano`. */
export interface MedicaoPlano {
  geradoEm: string;
  ate: number;
  capital: number;
  aporte: number;
  custos: A.Custos;
  voltaDoCorte: number;
  agendas: Record<IdAgenda, { t: number; tipo: string; preco: number }[]>;
  inicios: {
    id: "2017" | "2018-12";
    inicio: number;
    aportado: number;
    avista: A.Ficha & { emDinheiro: A.QuedaEmDinheiro };
    contas: { id: (typeof CONTAS_DO_PLANO)[number]["id"]; agenda: IdAgenda; nome: string; regras: RegrasPlano; ficha: ContaMedida }[];
  }[];
  afirmacao: {
    id: string;
    nome: string;
    regras: RegrasPlano;
    final: number;
    liquidacoes: { t: number; preco: number }[];
    financiamento: number;
    liqEntrada: { t: number; liq: number; preco: number } | null;
    liqMinima: { t: number; liq: number; preco: number } | null;
    liqMaxima: { t: number; liq: number; preco: number } | null;
  }[];
  grades: {
    agenda: IdAgenda;
    inicio: "2017" | "2018-12";
    regras: number;
    nuncaLiquidadas: number;
    posicaoDoPedido: number;
    posicaoComCorte: number;
    melhor: { nome: string; final: number; perto: A.PertoDaLiquidacao | null };
    pecas: Record<"escada" | "semEscada" | "corte" | "semCorte" | "guarda" | "semGuarda", Mediana>;
  }[];
  colunasDoPlato: string[];
  plato: { corte: number | null; volta: number; colunas: { final: number; liquidacoes: number }[] }[];
  /** As fases, nas mesmas colunas do platô. Ausente nas medições de antes de 07/12 à noite. */
  fases?: MedicaoFases;
}

type Coluna = { final: number; liquidacoes: number; perto: number | null };

export interface MedicaoFases {
  variantes: { id: string; nome: string; corte: boolean; regras: RegrasPlano; colunas: Coluna[] }[];
  /** A janela de acumulação, com e sem o piso. */
  janela: { dias: number | null; piso: boolean; colunas: Coluna[] }[];
  /** A fração do aporte à vista, com a acumulação de 1 ano e o piso. */
  aVista: { fracao: number; colunas: Coluna[] }[];
  /** A escada de 2019 no plano como escrito (agenda da aba Bitcoin, desde 12/2018), até a liquidação. */
  escada2019: { t: number; preco: number; margem: number; liquidacao: number }[];
  /** A vela da liquidação de 2020: a mínima negociada e a da marcação, e a liquidação em vigor. */
  vela2020: { t: number; baixa: number; baixaMarcacao: number; liquidacao: number };
  /** A liquidação de 12/03/2020 sem a escada, na mesma coluna. */
  semEscada2020: number;
  /** Com o piso: o fundo do ciclo e a liquidação de 12/03/2020 em cada coluna (o financiamento a sobe depois da última compra). */
  piso2020: { coluna: string; piso: number; liquidacao: number; liquidada: boolean }[];
  /** Cada degrau da escada no plano com corte (agenda da aba Bitcoin, desde 12/2018), com os dias desde a compra do fundo daquele ciclo. */
  degraus?: { t: number; preco: number; dias: number; compra: number }[];
}
