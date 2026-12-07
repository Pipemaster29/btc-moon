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
}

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

  let caixa = 0;
  let qtd = 0;
  let entrada = 0;
  let fase = "fora" as FasePlano;
  let reserva = 0;
  let topo = NaN;
  let base = 0;
  let feitos = new Set<number>();
  let armada = false;
  let liquidacoes = 0;
  let barrados = 0;
  let cortes = 0;
  let aportado = 0;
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
  // A liquidação depois de levar a posição a `alvoQtd` fica a pelo menos `distancia` do preço?
  const cabe = (alvoQtd: number, p: number, taxa: number, distancia: number | null) => {
    if (distancia === null || alvoQtd === 0) return true;
    const r = depois(alvoQtd, p, taxa);
    const l = A.precoDeLiquidacao(r.q, r.e, r.cx, degraus);
    if (!Number.isFinite(l)) return true;
    return alvoQtd > 0 ? l <= (1 - distancia) * p : l >= (1 + distancia) * p;
  };
  // O maior alvo entre `de` e `alvoQtd` que cabe (busca binária: a liquidação anda com o tamanho).
  const oMaiorQueCabe = (de: number, alvoQtd: number, p: number, taxa: number, distancia: number | null) => {
    if (cabe(alvoQtd, p, taxa, distancia)) return alvoQtd;
    if (!cabe(de, p, taxa, distancia)) return de;
    let lo = de;
    let hi = alvoQtd;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (cabe(m, p, taxa, distancia)) lo = m;
      else hi = m;
    }
    return lo;
  };
  // O maior alvo, entre a posição de agora (zero, se muda de lado) e o pedido, que cabe na guarda.
  const naGuarda = (alvoQtd: number, p: number, taxa: number) => oMaiorQueCabe(Math.sign(qtd) === Math.sign(alvoQtd) ? qtd : 0, alvoQtd, p, taxa, regras.guarda);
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
  const comprar = (t: number, p: number, motivo: string, onde: A.Operacao["onde"]) => {
    const pl = patrimonio(p);
    if (!(pl > 0)) return;
    const antes = qtd;
    const alvo = naGuarda((regras.fracaoCompra * alav * pl) / p, p, c.taxaMercado);
    const dq = negociar(alvo, p, c.taxaMercado);
    if (dq !== 0) registrar(t, antes > 0 ? "aumenta" : "abre", dq, p, motivo, onde);
    fase = qtd > 0 ? "comprado" : "fora";
    reserva = livre(p);
    topo = p;
    feitos = new Set();
    armada = false;
  };
  // Vende tudo e abre a vendida do plano, na abertura.
  const venderTudo = (d: A.DiaConta, motivo: string) => {
    const pl = patrimonio(d.abre);
    const alvoN = -regras.vendida * Math.max(pl, 0);
    const valor = Math.abs(alvoN - qtd * d.abre);
    const p = d.abre * (1 - escorregada(c.escorregadaMercado, valor));
    const alvo = naGuarda(alvoN / p, p, c.taxaMercado);
    const dq = negociar(alvo, p, c.taxaMercado);
    if (dq !== 0) registrar(d.t, qtd === 0 ? "fecha" : "abre", dq, p, motivo, "abertura");
    fase = qtd < 0 ? "vendido" : "fora";
    reserva = livre(p);
    topo = NaN;
    feitos = new Set();
    armada = false;
  };

  for (let i = 0; i < serie.length; i++) {
    const d = serie[i];
    if (d.t < opcoes.inicio) continue;
    const reg = regime[i];
    const ontem = iUltimo >= 0 ? serie[iUltimo] : null;
    const viradaDoMes = !ontem || new Date(ontem.t * 1000).getUTCMonth() !== new Date(d.t * 1000).getUTCMonth();
    // Sem venda, a comprada fica para sempre; o regime só decide a primeira compra (e a de depois de uma liquidação).
    const alta = reg.alta || (!regras.vende && fase === "comprado");

    // 1. O dinheiro do mês, antes da abertura: vai para a reserva.
    let aporte = 0;
    if (iUltimo < 0) aporte = capital;
    else if (viradaDoMes) aporte = aporteMensal;
    caixa += aporte;
    aportado += aporte;
    reserva += aporte;

    // 2. Na abertura: o que o fechamento de ontem decidiu.
    if (alta && fase !== "comprado") {
      const pl = patrimonio(d.abre);
      const valor = Math.abs(regras.fracaoCompra * alav * pl - qtd * d.abre);
      comprar(
        d.t,
        d.abre * (1 + escorregada(c.escorregadaMercado, valor)),
        fase === "vendido"
          ? `o regime virou de alta: fecha a vendida e compra ${pct(regras.fracaoCompra)} do patrimônio a ${vezes(alav)}`
          : `o regime está de alta: compra ${pct(regras.fracaoCompra)} do patrimônio a ${vezes(alav)}`,
        "abertura",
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
      const valor = regras.fracaoCompra * alav * Math.max(patrimonio(nivel), 0);
      const p = Math.min(d.alta, nivel * (1 + escorregada(c.escorregadaParada, valor)));
      comprar(
        d.t,
        p,
        `compra parada do ciclo a ${usd(reg.parada)} alcançada: fundo confirmado, ${fase === "vendido" ? "fecha a vendida e " : ""}compra ${pct(regras.fracaoCompra)} do patrimônio a ${vezes(alav)}`,
        "vela",
      );
    }

    // Depois o que a vela alcança descendo (ou subindo, na vendida), do primeiro
    // nível ao último: os degraus da escada e o corte.
    for (let passo = 0; passo < 40; passo++) {
      const degrau = fase === "comprado" && armada ? escada.find((e) => !feitos.has(e.j)) : undefined;
      const nivelDegrau = degrau ? topo * (1 - degrau.queda) : NaN;
      const alcancaDegrau = degrau !== undefined && d.baixa <= nivelDegrau * (1 - c.toqueLimitada);
      const nc = nivelDoCorte();
      const alcancaCorte = Number.isFinite(nc) && (qtd > 0 ? d.baixa <= nc : d.alta >= nc);
      if (alcancaDegrau && (!alcancaCorte || qtd < 0 || nivelDegrau >= nc)) {
        feitos.add(degrau.j);
        const p = Math.min(nivelDegrau, d.abre);
        const margem = Math.min(degrau.fracao * base, reserva, livre(p));
        const alvo = margem > 10 ? naGuarda(qtd + (alav * margem) / p, p, c.taxaLimitada) : qtd;
        const dq = alvo - qtd > 1e-9 ? negociar(alvo, p, c.taxaLimitada) : 0;
        if (dq === 0) {
          barrados++;
          continue;
        }
        reserva = Math.max(0, reserva - (dq * p) / alav);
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
      fase = "fora";
      topo = NaN;
      feitos = new Set();
      armada = false;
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
      }
    }

    curva.push({ t: d.t, patrimonio: patrimonio(d.fecha), aporte, nocional: Math.abs(qtd) * d.fecha, lado: Math.sign(qtd), liquidacao: liq(), fecha: d.fecha, folga });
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
    if (fase === "comprado" && armada)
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
    escada: [...regras.escada].sort((a, b) => a.queda - b.queda).map((e) => ({ preco: p * (1 - e.queda), margem: e.fracao * reserva })),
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
  return `${compra}, ${escada}, ${guarda}${corte}, ${venda}`;
}

export function chaveDoPlano(r: RegrasPlano): string {
  return [r.fracaoCompra, r.alavancagem, r.escada.map((e) => `${e.queda}:${e.fracao}`).join(","), r.guarda ?? "-", r.vendida, r.vende, r.corte ?? "-", r.volta ?? VOLTA_DO_CORTE].join("|");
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
}
