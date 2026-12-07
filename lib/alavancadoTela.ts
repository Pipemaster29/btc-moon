/**
 * A ABA ALAVANCADA, montada a cada visita sobre as velas de hoje. O que a
 * medição (`scripts/medir-alavancado.mts`) gravou é a AGENDA de cada robô — que
 * regra cada subconta usa em cada ano, escolhida no 1º de janeiro só com o
 * passado —; o resto é refeito aqui com o MESMO motor (`rodarCesta`), as velas
 * diárias da Bitstamp e o perpétuo da Binance completado até ontem. Assim o
 * patrimônio, a posição e as ordens andam com o preço, e não com a última vez
 * que alguém rodou a medição.
 *
 * A vela de HOJE (aberta) entra à parte, em `hoje`: a conta refeita com ela no
 * fim diz o que JÁ executou dentro dela — a compra parada do ciclo, a limitada
 * da queda, o corte, a liquidação, todas ordens que estavam no livro antes de
 * a vela abrir — e quanto a conta vale se a vela fechar agora. O que depende do
 * fechamento (a virada do regime) só sai amanhã, como na medição.
 *
 * Se o ano virou e a agenda não tem o ano novo, a escolha é feita aqui, com a
 * grade inteira (`gradeDeRegras`, ~1,5 s): é a mesma `escolherPeloPassado`, e
 * para os anos que a agenda já tinha ela dá o mesmo resultado.
 *
 * **Puro e sem `node:`**: a página lê os arquivos e as velas e chama isto.
 */
import * as A from "./alavancado";
import type { DiaBtc } from "./cicloBtc";
import { DATAS_ANTES_DE_2013, REGRAS_CICLO, simularAdaptativo } from "./cicloBtc";
import type { VelaDeHojePerp } from "./perpetuoBtc";
import * as P from "./planoCiclo";

const DIA = 86_400;
/** O primeiro dia da série da conta: a grade é medida daqui. */
export const T0_ALAVANCADA = Date.UTC(2014, 0, 1) / 1000;
/** O robô começa em 01/01/2017, como no pedido ("começou em 2017"). */
export const INICIO_ROBO = Date.UTC(2017, 0, 1) / 1000;
/** A régua de quem faz DCA alavancado: 3x, compra a mercado todo mês, sem corte. */
export const INGENUO_3X: A.Regras3x = { regime: "sempre", alavancagem: 3, modo: "aporte", entrada: "mercado", corte: null, baixa: "caixa" };

export interface Ponto {
  t: number;
  v: number;
}

/** O que uma subconta tem e faz hoje. */
export interface FaixaTela {
  nome: string;
  regras: A.Regras3x;
  estado: A.ResultadoConta["estado"];
  amanha: A.OrdensDeAmanha;
  /** Se a compra parada executar no nível: o preço e a liquidação que a posição teria. */
  hipotese: { preco: number; liquidacao: number } | null;
  /** O que já executou na vela de hoje, aberta. */
  hoje: A.Operacao[];
  /** O patrimônio da subconta com a vela de hoje fechando no último negócio. */
  seFecharAgora: number | null;
}

export interface EventoTela {
  t: number;
  /** Uma linha por subconta que operou no dia: "2: abre 3x a US$ 49.050 — motivo". */
  linhas: { faixa: number; tipo: A.TipoOperacao; preco: number; nocional: number; liquidacao: number; motivo: string; onde: A.Operacao["onde"] }[];
  patrimonio: number;
}

export interface RoboTela {
  id: A.IdRobo;
  k: number;
  teto: number | null;
  curva: Ponto[];
  /** A liquidação mais alta entre as subcontas compradas (a que chega primeiro), por semana; nulo sem posição. */
  liq: { t: number; v: number | null }[];
  final: number;
  aportado: number;
  pago: A.ResultadoConta["pago"];
  liquidacoes: number;
  cortes: number;
  perto: A.PertoDaLiquidacao | null;
  queda: A.QuedaEmDinheiro;
  cagr: number;
  faixas: FaixaTela[];
  /** Os dias em que a regra mexeu na posição (sem os aportes do mês). */
  eventos: EventoTela[];
  /** Quantas ordens foram só rotina: o aporte do mês e a volta à alavancagem no dia 1º. */
  aportes: number;
  /** O patrimônio somado com a vela de hoje fechando agora. */
  seFecharAgora: number | null;
}

/** Uma conta do plano, refeita nesta montagem. */
export interface ContaPlanoTela {
  id: string;
  nome: string;
  regras: P.RegrasPlano;
  final: number;
  liquidacoes: { t: number; preco: number }[];
  cortes: number;
  perto: A.PertoDaLiquidacao | null;
  queda: A.QuedaEmDinheiro;
  estado: P.EstadoPlano;
  amanha: P.ResultadoPlano["amanha"];
  /** Se a compra parada de amanhã executar no nível: a comprada que o plano abre. */
  hipotese: ReturnType<typeof P.seComprarNaParada>;
  curva: Ponto[];
  /** A liquidação da comprada, por semana; nulo vendido, em dólar ou abaixo de 5% do preço. */
  liq: { t: number; v: number | null }[];
  operacoes: A.Operacao[];
  /** O que já executou na vela de hoje, aberta. */
  hoje: A.Operacao[];
  seFecharAgora: number | null;
}

/** O plano do pedido de 07/12 ("menos radical"), começando em 01/12/2018. */
export interface PlanoTela {
  inicio: number;
  /** As contas com a agenda da aba Bitcoin, a do pedido. */
  contas: ContaPlanoTela[];
  /** As mesmas contas com a agenda aprendida: o patrimônio e as liquidações. */
  aprendida: { id: ContaPlanoTela["id"]; final: number; liquidacoes: number; fase: P.FasePlano }[];
  /** As operações do ciclo publicado desde 2018: compra, venda, topo falso. */
  marcas: { t: number; tipo: string; preco: number }[];
  /** O fundo candidato da agenda publicada e a compra parada armada com ele. */
  candidato: { t: number; preco: number } | null;
  dca: { curva: Ponto[]; final: number; queda: A.QuedaEmDinheiro };
  aportado: Ponto[];
  aportadoTotal: number;
  preco: Ponto[];
  /** A estratégia do ciclo de 2026, ao vivo, com a agenda aprendida. */
  estrategia: EstrategiaTela;
}

/** A estratégia do ciclo de 2026 (`P.ESTRATEGIA_2026`), refeita a cada montagem com a agenda aprendida. */
export interface EstrategiaTela {
  contas: ContaPlanoTela[];
  /** Quem começar hoje com US$ 10 mil: a comprada que a compra parada abriria. */
  comecarHoje: ReturnType<typeof P.seComprarNaParada>;
  /** A carteira que começou do zero no dia do pedido (`INICIO_DO_ZERO`), andando dia a dia. */
  doZero: CarteiraDoZeroTela;
}

/** Uma conta da carteira do zero: os dias fechados, o estado de agora e a compra que a ordem abriria. */
export interface ContaDoZero {
  id: string;
  nome: string;
  /** O patrimônio de cada dia FECHADO desde o início, com o que entrou até ali. */
  pontos: { t: number; v: number; aportado: number }[];
  /** O estado com a vela de hoje até a montagem (ou o do último fechamento): o patrimônio é `caixa + qtd × (preço − entrada)`. */
  agora: { t: number; qtd: number; entrada: number; caixa: number; fase: P.FasePlano; liquidacao: number } | null;
  /** Se a compra parada de hoje executar: a comprada que abre (o patrimônio na hora da compra). */
  seComprar: { qtd: number; preco: number; patrimonio: number; liquidacao: number } | null;
  aportado: number;
  operacoes: A.Operacao[];
}

export interface CarteiraDoZeroTela {
  inicio: number;
  /** A compra parada que vale hoje; nulo se o ciclo não procura fundo. */
  nivel: number | null;
  contas: ContaDoZero[];
}

/**
 * O começo da carteira do zero: a abertura de 07/12/2026, o dia do pedido
 * ("crie um gráfico ao vivo com uma carteira começando do 0 para essa
 * estratégia"). Fixo: a carteira só anda para frente, um dia fechado de cada
 * vez, e nada nela foi visto antes de acontecer.
 */
export const INICIO_DO_ZERO = Date.UTC(2026, 11, 7) / 1000;

export interface TelaAlavancada {
  /** O último dia FECHADO das velas da conta. */
  ultimoDia: number;
  /** A vela de hoje do perpétuo, aberta, se a Binance respondeu. */
  hoje: VelaDeHojePerp | null;
  /** Quantos dias fechados vieram da Binance além do arquivo. */
  diasAoVivo: number;
  /** A agenda do ano corrente foi escolhida aqui (a medição não tinha o ano). */
  escolhidoAqui: boolean;
  ciclo: {
    procurando: "fundo" | "topo";
    candidato: { t: number; preco: number } | null;
    abre: number;
    ancora: { t: number; preco: number; tipo: "fundo" | "topo" };
    ultimaVenda: { t: number; preco: number } | null;
    ultimaCompra: { t: number; preco: number } | null;
    parada: number | null;
    gatilhoVenda: number | null;
  };
  robos: RoboTela[];
  dca: { curva: Ponto[]; final: number; queda: A.QuedaEmDinheiro };
  aportado: Ponto[];
  aportadoTotal: number;
  ingenuo: {
    curva: Ponto[];
    liq: { t: number; v: number | null }[];
    liquidacoes: { t: number; preco: number }[];
    final: number;
    pago: A.ResultadoConta["pago"];
    estado: A.ResultadoConta["estado"];
  };
  preco: Ponto[];
  plano: PlanoTela;
}

/** O começo do plano: 01/12/2018, para a conta existir antes da compra de 19/12/2018 ("se ele entrar igual o algoritmo da página do bitcoin no dia 19/12/2018"). */
export const INICIO_PLANO = Date.UTC(2018, 11, 1) / 1000;

/** Uma amostra por semana (domingo UTC), mais o último dia e os dias pedidos em `manter`. */
function semanal<T extends { t: number }>(xs: T[], manter?: Set<number>): T[] {
  return xs.filter((p, i) => new Date(p.t * 1000).getUTCDay() === 0 || i === xs.length - 1 || i === 0 || manter?.has(p.t));
}

/** A vela de hoje como dia da conta, com o financiamento já cobrado nela. */
export function diaDeHoje(h: VelaDeHojePerp): A.DiaConta {
  return {
    t: h.t,
    abre: h.abre,
    alta: h.alta,
    baixa: h.baixa,
    fecha: h.ultimo,
    baixaLiq: h.baixaMarcacao !== null && h.baixaMarcacao > 0 ? Math.min(h.baixaMarcacao, h.alta) : h.baixa,
    altaLiq: h.altaMarcacao !== null && h.altaMarcacao > 0 ? Math.max(h.altaMarcacao, h.baixa) : h.alta,
    financiamento: h.financiamento,
    fonte: "binance",
  };
}

/** A liquidação de uma posição comprada de `alavancagem` × `patrimonio` aberta em `preco`. */
export function liquidacaoSeComprar(patrimonio: number, alavancagem: number, preco: number): number {
  if (!(patrimonio > 0) || !(preco > 0)) return NaN;
  const qtd = (alavancagem * patrimonio) / preco;
  return A.precoDeLiquidacao(qtd, preco, patrimonio - qtd * preco * A.CUSTOS.taxaMercado, A.DEGRAUS_BTCUSDT);
}

export function montarTela(entrada: {
  bitstamp: DiaBtc[];
  perpetuo: A.LinhaPerpetuo[];
  hoje: VelaDeHojePerp | null;
  diasAoVivo: number;
  medicao: A.MedicaoAlavancada;
}): TelaAlavancada {
  const { bitstamp, perpetuo, medicao } = entrada;
  const { serie } = A.montarSerie(bitstamp, perpetuo, T0_ALAVANCADA);
  const ultimo = serie.at(-1)!;
  // A vela de hoje só vale se for a do dia seguinte ao último fechado: com um buraco no meio, a conta não pula.
  const hoje = entrada.hoje && entrada.hoje.t === ultimo.t + DIA ? entrada.hoje : null;
  const ciclo = simularAdaptativo(bitstamp, { ...REGRAS_CICLO, datasPeloPassado: DATAS_ANTES_DE_2013 });
  const regimes = { ciclo: A.regimeDoCiclo(serie, ciclo), media: A.regimeDaMedia(serie, bitstamp), sempre: A.regimeSempre(serie) };

  // A agenda: a gravada, ou a escolhida aqui se o ano do dia a decidir não está nela.
  const decidir = ultimo.t + DIA;
  const anoDecidir = new Date(decidir * 1000).getUTCFullYear();
  const temAno = medicao.publicados.every((p) => p.faixas.every((f) => f.some((e) => new Date(e.desde * 1000).getUTCFullYear() === anoDecidir)));
  let faixasDe: (id: A.IdRobo) => A.Escolha[][];
  if (temAno) {
    faixasDe = (id) => medicao.publicados.find((p) => p.id === id)!.faixas.map((f) => f.map((e) => ({ desde: e.desde, regras: e.regras, ranking: [] })));
  } else {
    const cand = A.gradeDeRegras().map((regras) => ({ regras, resultado: A.simularConta(serie, regimes, () => regras, { inicio: T0_ALAVANCADA }) }));
    faixasDe = (id) => {
      const p = medicao.publicados.find((x) => x.id === id)!;
      const escolhas = A.escolherPeloPassado(cand, INICIO_ROBO, decidir, { desde: T0_ALAVANCADA, topo: Math.max(p.k, 5), tetoQueda: p.teto ?? undefined });
      return A.faixasDaCesta(escolhas, p.k);
    };
  }

  const comHoje = hoje ? [...serie, diaDeHoje(hoje)] : null;

  const robos: RoboTela[] = medicao.publicados.map((pub) => {
    const faixas = faixasDe(pub.id);
    const { partes, soma } = A.rodarCesta(serie, regimes, faixas, { inicio: INICIO_ROBO });
    const provisorio = comHoje ? A.rodarCesta(comHoje, regimes, faixas, { inicio: INICIO_ROBO }) : null;
    // A liquidação que chega primeiro, dia a dia: a mais alta entre as subcontas compradas.
    const liqDia = new Map<number, number>();
    // Abaixo de 20% do preço (uma queda de 80% para liquidar) a linha fica fora: depois de um corte para 1x ela desce a centenas de dólares e achata o gráfico; a folga continua em `perto`.
    for (const p of partes)
      for (const c of p.curva)
        if (c.lado > 0 && c.liquidacao > 0.2 * c.fecha && Number.isFinite(c.liquidacao)) liqDia.set(c.t, Math.max(liqDia.get(c.t) ?? 0, c.liquidacao));
    let perto: A.PertoDaLiquidacao | null = null;
    for (const p of partes) {
      const x = A.pertoDaLiquidacao(p.curva);
      if (x && (!perto || x.distancia < perto.distancia)) perto = x;
    }
    // Os eventos: cada dia em que alguma subconta operou por outra razão que o aporte do mês.
    const porDia = new Map<number, EventoTela["linhas"]>();
    let aportes = 0;
    partes.forEach((p, i) => {
      for (const o of p.operacoes) {
        // A rotina — o aporte do mês e a volta à alavancagem no dia 1º — fica contada e fora da lista.
        if ((o.tipo === "aumenta" && o.motivo.startsWith("aporte")) || o.motivo.startsWith("dia 1º")) {
          aportes++;
          continue;
        }
        const l = porDia.get(o.t) ?? [];
        l.push({ faixa: i + 1, tipo: o.tipo, preco: o.preco, nocional: o.nocional, liquidacao: o.liquidacao, motivo: o.motivo, onde: o.onde });
        porDia.set(o.t, l);
      }
    });
    const patrimonioDia = new Map(soma.curva.map((c) => [c.t, c.patrimonio]));
    const eventos = [...porDia]
      .sort((a, b) => b[0] - a[0])
      .map(([t, linhas]) => ({ t, linhas: linhas.sort((a, b) => a.faixa - b.faixa), patrimonio: patrimonioDia.get(t) ?? NaN }));
    const ops = new Set(eventos.map((e) => e.t));
    const ficha = A.fichaDe(soma);
    return {
      id: pub.id,
      k: pub.k,
      teto: pub.teto,
      curva: semanal(soma.curva, ops).map((c) => ({ t: c.t, v: c.patrimonio })),
      liq: semanal(soma.curva, ops).map((c) => ({ t: c.t, v: liqDia.get(c.t) ?? null })),
      final: soma.curva.at(-1)?.patrimonio ?? 0,
      aportado: soma.curva.reduce((s, c) => s + c.aporte, 0),
      pago: soma.pago,
      liquidacoes: soma.liquidacoes,
      cortes: soma.operacoes.filter((o) => o.tipo === "corte").length,
      perto,
      queda: A.quedaEmDinheiro(soma.curva),
      cagr: ficha.cagr,
      faixas: partes.map((p, i) => {
        const par = p.amanha.noLivro.find((o) => o.tipo === "compra parada");
        const prov = provisorio?.partes[i];
        return {
          nome: A.nomeDasRegras(p.estado.regras),
          regras: p.estado.regras,
          estado: p.estado,
          amanha: p.amanha,
          hipotese: par && p.estado.qtd === 0 ? { preco: par.preco, liquidacao: liquidacaoSeComprar(p.estado.patrimonio, p.estado.regras.alavancagem, par.preco) } : null,
          hoje: prov && hoje ? prov.operacoes.filter((o) => o.t === hoje.t) : [],
          seFecharAgora: prov && hoje ? prov.final : null,
        };
      }),
      eventos,
      aportes,
      seFecharAgora: provisorio && hoje ? provisorio.soma.curva.at(-1)?.patrimonio ?? null : null,
    };
  });

  const dca = A.dcaAVista(serie, INICIO_ROBO);
  const ing = A.simularConta(serie, regimes, () => INGENUO_3X, { inicio: INICIO_ROBO });
  const liqs = new Set(ing.operacoes.filter((o) => o.tipo === "liquidada").map((o) => o.t));
  let acumulado = 0;
  const aportado = dca.map((c) => ({ t: c.t, v: (acumulado += c.aporte) }));
  const plano = montarPlano(serie, comHoje, hoje, bitstamp, regimes.ciclo);
  const estadoCiclo = ciclo.estado;
  const vendas = ciclo.marcas.filter((m) => m.tipo === "venda");
  const compras = ciclo.marcas.filter((m) => m.tipo === "compra" || m.tipo === "topo falso");
  return {
    ultimoDia: ultimo.t,
    hoje,
    diasAoVivo: entrada.diasAoVivo,
    escolhidoAqui: !temAno,
    ciclo: {
      procurando: estadoCiclo.procurando,
      candidato: estadoCiclo.candidato,
      abre: estadoCiclo.abre,
      ancora: estadoCiclo.ancora,
      ultimaVenda: vendas.length ? { t: vendas.at(-1)!.t, preco: vendas.at(-1)!.preco } : null,
      ultimaCompra: compras.length ? { t: compras.at(-1)!.t, preco: compras.at(-1)!.preco } : null,
      parada: estadoCiclo.parada?.nivel ?? null,
      gatilhoVenda: estadoCiclo.procurando === "topo" ? estadoCiclo.gatilho : null,
    },
    robos,
    dca: { curva: semanal(dca).map((c) => ({ t: c.t, v: c.patrimonio })), final: dca.at(-1)?.patrimonio ?? 0, queda: A.quedaEmDinheiro(dca) },
    aportado: semanal(aportado),
    aportadoTotal: acumulado,
    ingenuo: {
      curva: semanal(ing.curva, liqs).map((c) => ({ t: c.t, v: c.patrimonio })),
      liq: semanal(ing.curva, liqs).map((c) => ({ t: c.t, v: c.lado > 0 && c.liquidacao > 0.2 * c.fecha ? c.liquidacao : null })),
      liquidacoes: ing.operacoes.filter((o) => o.tipo === "liquidada").map((o) => ({ t: o.t, preco: o.preco })),
      final: ing.final,
      pago: ing.pago,
      estado: ing.estado,
    },
    preco: semanal(serie.filter((d) => d.t >= INICIO_ROBO), liqs).map((d) => ({ t: d.t, v: d.fecha })),
    plano,
  };
}

/**
 * O PLANO na tela: as contas de `P.CONTAS_DO_PLANO` com a agenda da aba
 * Bitcoin, refeitas com as velas de hoje, e as mesmas com a agenda aprendida.
 * O mesmo motor de `npm run medir-plano`.
 */
function montarPlano(serie: A.DiaConta[], comHoje: A.DiaConta[] | null, hoje: VelaDeHojePerp | null, bitstamp: DiaBtc[], regimeAprendido: A.PassoRegime[]): PlanoTela {
  const publicada = simularAdaptativo(bitstamp, REGRAS_CICLO);
  const regime = A.regimeDoCiclo(serie, publicada);
  const contas = P.CONTAS_DO_PLANO.map((c) => contaNaTela(c, serie, comHoje, hoje, regime));
  const aprendida = P.CONTAS_DO_PLANO.map((c) => {
    const r = P.simularPlano(serie, regimeAprendido, c.regras, { inicio: INICIO_PLANO });
    return { id: c.id, final: r.final, liquidacoes: r.liquidacoes, fase: r.estado.fase };
  });
  const dca = A.dcaAVista(serie, INICIO_PLANO);
  let acumulado = 0;
  const aportado = dca.map((c) => ({ t: c.t, v: (acumulado += c.aporte) }));
  const dias = new Set(contas.flatMap((c) => c.operacoes.filter((o) => o.tipo === "liquidada").map((o) => o.t)));
  return {
    inicio: INICIO_PLANO,
    contas,
    aprendida,
    marcas: publicada.marcas.filter((m) => m.t >= Date.UTC(2017, 6, 1) / 1000).map((m) => ({ t: m.t, tipo: m.tipo, preco: m.preco })),
    candidato: publicada.estado.procurando === "fundo" ? publicada.estado.candidato : null,
    dca: { curva: semanal(dca).map((c) => ({ t: c.t, v: c.patrimonio })), final: dca.at(-1)?.patrimonio ?? 0, queda: A.quedaEmDinheiro(dca) },
    aportado: semanal(aportado),
    aportadoTotal: acumulado,
    preco: semanal(serie.filter((d) => d.t >= INICIO_PLANO), dias).map((d) => ({ t: d.t, v: d.fecha })),
    estrategia: {
      contas: P.ESTRATEGIA_2026.map((c) => contaNaTela(c, serie, comHoje, hoje, regimeAprendido)),
      comecarHoje: (() => {
        const par = estrategiaParada(serie, regimeAprendido);
        return par === null ? null : P.seComprarNaParada({ qtd: 0, entrada: 0, caixa: A.CAPITAL_3X }, P.ESTRATEGIA_2026[0].regras, par);
      })(),
      doZero: carteiraDoZero(serie, comHoje, regimeAprendido),
    },
  };
}

/**
 * A carteira do zero: as contas de `P.ESTRATEGIA_2026` desde `INICIO_DO_ZERO`,
 * no mesmo motor. Os dias fechados vêm da série; o estado de agora, da mesma
 * conta com a vela de hoje no fim (o regime ganha o passo de hoje, como em
 * `contaNaTela`). Antes do primeiro dia, a conta não existe.
 */
function carteiraDoZero(serie: A.DiaConta[], comHoje: A.DiaConta[] | null, regime: A.PassoRegime[]): CarteiraDoZeroTela {
  const nivel = estrategiaParada(serie, regime);
  const contas = P.ESTRATEGIA_2026.map((c): ContaDoZero => {
    const r = P.simularPlano(serie, regime, c.regras, { inicio: INICIO_DO_ZERO });
    const prov = comHoje ? P.simularPlano(comHoje, [...regime.slice(0, serie.length + 1), regime[serie.length]], c.regras, { inicio: INICIO_DO_ZERO }) : null;
    let aportado = 0;
    const pontos = r.curva.map((p) => ({ t: p.t, v: p.patrimonio, aportado: (aportado += p.aporte) }));
    const fonte = prov && prov.curva.length ? prov : r.curva.length ? r : null;
    const e = fonte?.estado ?? null;
    const t = fonte?.curva.at(-1)?.t ?? NaN;
    const agora = e ? { t, qtd: e.qtd, entrada: e.entrada, caixa: e.caixa, fase: e.fase, liquidacao: e.liquidacao } : null;
    // A compra de hoje só falta se a conta está fora da comprada e a ordem vale hoje.
    const h = agora && agora.qtd <= 0 && nivel !== null ? P.seComprarNaParada(e!, c.regras, nivel) : null;
    return {
      id: c.id,
      nome: c.nome,
      pontos,
      agora,
      seComprar: h ? { qtd: h.qtd, preco: h.preco, patrimonio: h.patrimonio, liquidacao: h.liquidacao } : null,
      aportado: fonte?.aportado ?? 0,
      operacoes: fonte?.operacoes ?? [],
    };
  });
  return { inicio: INICIO_DO_ZERO, nivel, contas };
}

/** O nível da compra parada que o regime pede para amanhã, se pedir. */
function estrategiaParada(serie: A.DiaConta[], regime: A.PassoRegime[]): number | null {
  const passo = regime[serie.length];
  return passo && passo.parada !== null && Number.isFinite(passo.parada) ? passo.parada : null;
}

/**
 * Uma conta do plano na tela, com qualquer agenda. Com a vela de hoje no fim,
 * o regime ganha um passo: o de hoje é o "amanhã" do último fechamento.
 */
function contaNaTela(
  c: { id: string; nome: string; regras: P.RegrasPlano },
  serie: A.DiaConta[],
  comHoje: A.DiaConta[] | null,
  hoje: VelaDeHojePerp | null,
  regime: A.PassoRegime[],
): ContaPlanoTela {
  const r = P.simularPlano(serie, regime, c.regras, { inicio: INICIO_PLANO });
  const prov = comHoje ? P.simularPlano(comHoje, [...regime.slice(0, serie.length + 1), regime[serie.length]], c.regras, { inicio: INICIO_PLANO }) : null;
  const dias = new Set(r.operacoes.map((o) => o.t));
  const amostra = semanal(r.curva, dias);
  const par = r.amanha.noLivro.find((o) => o.tipo === "compra parada");
  return {
    id: c.id,
    nome: c.nome,
    regras: c.regras,
    final: r.final,
    liquidacoes: r.operacoes.filter((o) => o.tipo === "liquidada").map((o) => ({ t: o.t, preco: o.preco })),
    cortes: r.cortes,
    perto: A.pertoDaLiquidacao(r.curva),
    queda: A.quedaEmDinheiro(r.curva),
    estado: r.estado,
    amanha: r.amanha,
    hipotese: par ? P.seComprarNaParada(r.estado, c.regras, par.preco) : null,
    curva: amostra.map((p) => ({ t: p.t, v: p.patrimonio })),
    // Abaixo de 5% do preço a linha fica fora: a conta recomeçada com US$ 1 mil em 04/2020 liquidaria a US$ 300 e achataria o gráfico. Os 20% do
    // robô cortariam aqui 2019 inteiro, que é a história da liquidação.
    liq: amostra.map((p) => ({ t: p.t, v: p.lado > 0 && p.liquidacao > 0.05 * p.fecha ? p.liquidacao : null })),
    operacoes: r.operacoes,
    hoje: prov && hoje ? prov.operacoes.filter((o) => o.t === hoje.t) : [],
    seFecharAgora: prov && hoje ? prov.final : null,
  };
}
