/**
 * A CARTEIRA ALAVANCADA DO BTC, que só conhece o passado. Pedido de 07/12:
 * "começar com 10k de dols, tentar otimizar o máximo o lucro sem ser liquidado
 * e adicionando margem de 1k por mês [...] comprar em um período de red candle
 * ou usar para diminuir o preço de liquidação [...] na hora da simulação ele
 * tem que iniciar como se não conhecesse o passado [...] vai acompanhando a
 * geração de candle e tomando as decisões". E: "depois de 2019 para cá a
 * realidade".
 *
 * O QUE É REAL E O QUE É SUPOSTO, dia a dia:
 *
 * - de 08/09/2019 em diante, as velas do PERPÉTUO BTCUSDT da Binance: as ordens
 *   saem no preço negociado dele, e a liquidação é testada na mínima do PREÇO
 *   DE MARCAÇÃO (desde 23/12/2019; antes, na do negociado, que pavia mais),
 *   que é o preço com que a Binance liquida. O financiamento é o cobrado, a
 *   soma das três cobranças do dia;
 * - antes disso, as velas da Bitstamp (BTC/USD à vista) fazem as vezes do
 *   perpétuo — a Binance não tinha perpétuo —, e o financiamento é ESTIMADO
 *   (`modeloDeFinanciamento`): a média do cobrado pela Binance nos dias com a
 *   mesma alta de 30 dias. A BitMEX, que cobrava em 2017, não responde deste
 *   ambiente. Na estimativa, a vendida nunca recebe;
 * - a tabela de degraus de margem é a da Binance de 07/12/2026, para todo o
 *   período: em 2017 a Binance não existia;
 * - custo de ordem e escorregada são suposições (`CUSTOS`), atacadas na medição.
 *
 * A LIQUIDAÇÃO É A FÓRMULA DA BINANCE, margem cruzada (`precoDeLiquidacao`):
 * a conta inteira é a margem — o aporte que fica parado na carteira afasta a
 * liquidação sozinho, que é o "usar para diminuir o preço de liquidação" do
 * pedido. Liquidada, a conta vai a zero (na cruzada, a corretora leva o saldo
 * inteiro) e recomeça com o aporte seguinte.
 *
 * COMO UM TRADER DE VERDADE, como `lib/cicloBtc.ts`: só vela FECHADA decide; a
 * ordem decidida no fechamento sai na ABERTURA seguinte; ordem que já estava no
 * livro antes da vela (a compra parada do ciclo, a limitada da queda, o corte
 * do risco) executa DENTRO dela, no nível, e o que a vela não diz — a ordem
 * dos preços dentro dela — é resolvido contra a carteira: a mínima conta depois
 * de toda compra do dia.
 *
 * Unidades: `t` em SEGUNDOS (meia-noite UTC); preços, `caixa`, `patrimonio`,
 * `nocional` e `aporte` em DÓLARES; `qtd` em BTC (negativa vendida);
 * `financiamento` em fração do NOCIONAL por dia (positivo: o comprado paga);
 * `alavancagem` em NOCIONAL ÷ PATRIMÔNIO; custos em fração do VALOR negociado.
 */

import type { DiaBtc } from "./cicloBtc";
import { emaDiaria } from "./cicloBtc";
import type { Degrau } from "./robos";

const DIA = 86_400;

/** Um dia da conta: as velas em que ela opera e o que liquida. */
export interface DiaConta {
  t: number;
  abre: number;
  alta: number;
  baixa: number;
  fecha: number;
  /** A mínima que liquida o comprado: a da marcação quando há; senão, a do negociado. */
  baixaLiq: number;
  /** A máxima que liquida o vendido. */
  altaLiq: number;
  /** Fração do nocional no dia; positivo, o comprado paga. */
  financiamento: number;
  /** De onde vêm as velas e a taxa do dia. */
  fonte: "binance" | "bitstamp";
}

/** Uma linha de `data/btc-perpetuo-diario.json`. */
export type LinhaPerpetuo = [number, number, number, number, number, number | null, number | null, number | null];

/**
 * O financiamento dos dias sem cobrança lida: a média do cobrado pela Binance
 * nos dias cuja alta de 30 dias (fechamento da véspera ÷ o de 30 dias antes,
 * na Bitstamp) caiu no mesmo décimo. Em 2017, com o BTC dobrando em um mês,
 * isso cobra do comprado o que a Binance cobrou nos meses de 2020–2021 em que
 * ele dobrava. Medido em 07/12 sobre 2.645 dias: média de 0,031% ao dia, e de
 * 0,12% de 10/2020 a 04/2021.
 */
export function modeloDeFinanciamento(bitstamp: DiaBtc[], perpetuo: LinhaPerpetuo[]): { cortes: number[]; medias: number[]; estimar: (t: number) => number } {
  const fecho = new Map(bitstamp.map((d) => [d.t, d.fecho]));
  const alta30 = (t: number): number | null => {
    const a = fecho.get(t - DIA);
    const b = fecho.get(t - 31 * DIA);
    return a && b ? a / b - 1 : null;
  };
  const pares: [number, number][] = [];
  for (const l of perpetuo) {
    const x = alta30(l[0]);
    if (x !== null && l[7] !== null && Number.isFinite(l[7])) pares.push([x, l[7]]);
  }
  pares.sort((a, b) => a[0] - b[0]);
  const n = 10;
  const cortes: number[] = [];
  const medias: number[] = [];
  for (let k = 0; k < n; k++) {
    const fatia = pares.slice(Math.floor((k * pares.length) / n), Math.floor(((k + 1) * pares.length) / n));
    let s = 0;
    for (const p of fatia) s += p[1];
    medias.push(fatia.length ? s / fatia.length : 0);
    if (k < n - 1) cortes.push(pares[Math.floor(((k + 1) * pares.length) / n)]?.[0] ?? Infinity);
  }
  const estimar = (t: number) => {
    const x = alta30(t);
    if (x === null || medias.length === 0) return medias.length ? medias[Math.floor(n / 2)] : 0;
    let k = 0;
    while (k < cortes.length && x >= cortes[k]) k++;
    return medias[k];
  };
  return { cortes, medias, estimar };
}

/**
 * A série da conta: a Bitstamp até o primeiro dia do perpétuo, o perpétuo dali
 * em diante. Dia do perpétuo sem financiamento lido usa a estimativa.
 */
export function montarSerie(bitstamp: DiaBtc[], perpetuo: LinhaPerpetuo[], desde: number): { serie: DiaConta[]; modelo: ReturnType<typeof modeloDeFinanciamento> } {
  const modelo = modeloDeFinanciamento(bitstamp, perpetuo);
  const inicioPerp = perpetuo.length ? perpetuo[0][0] : Infinity;
  const serie: DiaConta[] = [];
  for (const d of bitstamp) {
    if (d.t < desde || d.t >= inicioPerp) continue;
    if (![d.alta, d.baixa, d.fecho].every((x) => Number.isFinite(x) && x > 0)) continue;
    const abre = d.abre && d.abre > 0 ? d.abre : serie.at(-1)?.fecha ?? d.fecho;
    serie.push({ t: d.t, abre, alta: d.alta, baixa: d.baixa, fecha: d.fecho, baixaLiq: d.baixa, altaLiq: d.alta, financiamento: modelo.estimar(d.t), fonte: "bitstamp" });
  }
  for (const l of perpetuo) {
    if (l[0] < desde) continue;
    const [t, abre, alta, baixa, fecha, bm, am, f] = l;
    serie.push({
      t,
      abre,
      alta,
      baixa,
      fecha,
      baixaLiq: bm !== null && bm > 0 ? Math.min(bm, alta) : baixa,
      altaLiq: am !== null && am > 0 ? Math.max(am, baixa) : alta,
      financiamento: f !== null && Number.isFinite(f) ? f : modelo.estimar(t),
      fonte: "binance",
    });
  }
  return { serie, modelo };
}

// ---------------------------------------------------------------- o regime

/**
 * O que o regime diz de um dia, decidido até a véspera: comprado na abertura,
 * e a compra parada que vira o regime DENTRO da vela (a do ciclo).
 */
export interface PassoRegime {
  alta: boolean;
  parada: number | null;
}

/**
 * O regime do ciclo, lido do que `simularAdaptativo` gravou (dias, marcas e o
 * estado do último fechamento), no índice da série da conta — com UM passo a
 * mais no fim: o da vela seguinte ao último fechamento, que é a de hoje.
 */
export function regimeDoCiclo(
  serie: DiaConta[],
  ciclo: {
    dias?: { t: number; comprado: boolean }[];
    marcas: { t: number; tipo: string; parada?: boolean; motivo?: { nivel: number } }[];
    estado: { comprado: boolean; pendente?: { tipo: string } | null; parada?: { nivel: number } | null };
  },
): PassoRegime[] {
  const comprado = new Map((ciclo.dias ?? []).map((d) => [d.t, d.comprado]));
  const paradas = new Map(ciclo.marcas.filter((m) => m.parada && m.tipo === "compra" && m.motivo).map((m) => [m.t, m.motivo!.nivel]));
  const saida: PassoRegime[] = [];
  let ultimo = false;
  for (const d of serie) {
    const c = comprado.get(d.t);
    const p = paradas.get(d.t) ?? null;
    const alta = c === undefined ? ultimo : p !== null ? false : c;
    saida.push({ alta, parada: p });
    if (c !== undefined) ultimo = c;
  }
  const pend = ciclo.estado.pendente;
  saida.push({ alta: pend ? pend.tipo === "compra" || pend.tipo === "topo falso" : ciclo.estado.comprado, parada: ciclo.estado.parada?.nivel ?? null });
  return saida;
}

/** O regime da média: comprado no dia seguinte a um fechamento acima da EMA de `n` dias, na Bitstamp. Com o passo de amanhã no fim. */
export function regimeDaMedia(serie: DiaConta[], bitstamp: DiaBtc[], n = 200): PassoRegime[] {
  const ema = emaDiaria(bitstamp, n);
  const acima = new Map<number, boolean>();
  for (let i = 0; i < bitstamp.length; i++) if (Number.isFinite(ema[i])) acima.set(bitstamp[i].t + DIA, bitstamp[i].fecho > ema[i]);
  let ultimo = false;
  const saida = serie.map((d) => {
    const a = acima.get(d.t);
    if (a !== undefined) ultimo = a;
    return { alta: ultimo, parada: null };
  });
  const fim = serie.at(-1);
  saida.push({ alta: fim ? acima.get(fim.t + DIA) ?? ultimo : false, parada: null });
  return saida;
}

/** Sempre comprado: a régua de quem não olha o ciclo. */
export function regimeSempre(serie: DiaConta[]): PassoRegime[] {
  return [...serie, null].map(() => ({ alta: true, parada: null }));
}

// ---------------------------------------------------------------- as regras

export type NomeRegime = "ciclo" | "media" | "sempre";

/**
 * Uma maneira de operar. O robô não escolhe uma por gosto: a medição roda a
 * grade inteira (`gradeDeRegras`) e, a cada 1º de janeiro, ele passa a usar a
 * que mais rendeu no que já tinha acontecido (`escolherPeloPassado`).
 */
export interface Regras3x {
  /** Quando ficar comprado: as datas do ciclo aprendidas com o passado, o fechamento acima da EMA 200, ou sempre. */
  regime: NomeRegime;
  /** Nocional ÷ patrimônio ao entrar na alta. */
  alavancagem: number;
  /**
   * "aporte": a posição só cresce com o aporte do mês (à `alavancagem`), e a
   * alavancagem cai sozinha quando o preço sobe; "alvo": todo dia 1º o
   * nocional volta a `alavancagem` × patrimônio — compra na alta, vende na
   * queda.
   */
  modo: "aporte" | "alvo";
  /**
   * Como o aporte entra no modo "aporte": a mercado no 1º dia do mês, ou numa
   * limitada a 5% ou 10% abaixo do último fechamento ("comprar no vermelho"),
   * refeita a cada fechamento até o fim do mês. O que não entra fica de margem
   * — afasta a liquidação.
   */
  entrada: "mercado" | "queda5" | "queda10";
  /**
   * O corte do risco: quando a queda leva a alavancagem a `corte` × a
   * `alavancagem`, uma ordem parada vende até 1x — daí a conta não liquida
   * mais, e volta à alavancagem no próximo aporte, dia 1º ou virada de regime.
   * Nulo: sem corte — segura e espera, que é o 3x de quem faz DCA.
   *
   * Cortar de volta à MESMA alavancagem foi a primeira versão, e é uma
   * espiral: em 12/03/2020, a 3x cortando em 4,5x, o BTC caiu 45% dentro do
   * dia e a conta cortou quatro vezes, perdendo 86% sem ser liquidada — cada
   * corte devolvia a posição ao tamanho que a fazia cortar de novo.
   */
  corte: number | null;
  /** Fora da alta: tudo em dólar, comprado 1x (como à vista) ou vendido 1x. */
  baixa: "caixa" | "comprado1x" | "vendido1x";
}

export interface Custos {
  /** Taxa da ordem a mercado e da parada (taker), fração do valor. */
  taxaMercado: number;
  /** Taxa da limitada (maker). */
  taxaLimitada: number;
  /** Escorregada da ordem a mercado na abertura. */
  escorregadaMercado: number;
  /** Escorregada da parada além do nível (ou da abertura, se a vela já abre além). */
  escorregadaParada: number;
  /** Impacto: fração × √(ordem em milhões de dólares), somado à escorregada. */
  impacto: number;
  /** Quanto a mínima precisa passar da limitada para ela executar. */
  toqueLimitada: number;
  /** Multiplica o financiamento (ataque). */
  financiamento: number;
}

/**
 * Suposições, não medições: a taxa é a da Binance para conta comum (0,05% e
 * 0,02%); a escorregada de 0,05% na abertura e 0,2% na parada é larga para o
 * BTC, que tem o livro mais fundo do mercado; o impacto dá 0,05% a mais por
 * US$ 1 milhão e 0,5% por US$ 100 milhões. A medição repete tudo com o dobro.
 */
export const CUSTOS: Custos = {
  taxaMercado: 0.0005,
  taxaLimitada: 0.0002,
  escorregadaMercado: 0.0005,
  escorregadaParada: 0.002,
  impacto: 0.0005,
  toqueLimitada: 0.002,
  financiamento: 1,
};

/** O dinheiro do pedido: US$ 10 mil no começo e US$ 1 mil todo mês. */
export const CAPITAL_3X = 10_000;
export const APORTE_3X = 1_000;

export function nomeDasRegras(r: Regras3x): string {
  const reg = r.regime === "ciclo" ? "ciclo" : r.regime === "media" ? "EMA 200" : "sempre";
  const modo = r.modo === "alvo" ? "rebalanceia" : r.entrada === "mercado" ? "aporte a mercado" : `aporte na queda de ${r.entrada === "queda5" ? 5 : 10}%`;
  const corte = r.corte === null ? "sem corte" : `corta para 1x em ${(r.alavancagem * r.corte).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`;
  const baixa = r.regime === "sempre" ? "" : `, na baixa ${r.baixa === "caixa" ? "em dólar" : r.baixa === "comprado1x" ? "comprado 1x" : "vendido 1x"}`;
  return `${reg}, ${r.alavancagem.toLocaleString("pt-BR")}x, ${modo}, ${corte}${baixa}`;
}

export function chaveDasRegras(r: Regras3x): string {
  return [r.regime, r.alavancagem, r.modo, r.entrada, r.corte ?? "-", r.baixa].join("|");
}

/** A grade que a medição roda e de que o robô escolhe. */
export function gradeDeRegras(): Regras3x[] {
  const saida: Regras3x[] = [];
  for (const regime of ["ciclo", "media", "sempre"] as const)
    for (const alavancagem of [1, 1.5, 2, 3])
      for (const [modo, entrada] of [
        ["aporte", "mercado"],
        ["aporte", "queda5"],
        ["aporte", "queda10"],
        ["alvo", "mercado"],
      ] as const)
        for (const corte of alavancagem > 1 ? [null, 1.5, 2] : [null])
          for (const baixa of regime === "sempre" ? (["caixa"] as const) : (["caixa", "comprado1x", "vendido1x"] as const))
            saida.push({ regime, alavancagem, modo, entrada, corte, baixa });
  return saida;
}

// ---------------------------------------------------------------- a corretora

function degrauPara(degraus: readonly Degrau[], nocional: number): Degrau {
  for (const d of degraus) if (nocional < d.ate) return d;
  return degraus[degraus.length - 1];
}

/**
 * O preço de liquidação da margem CRUZADA de uma posição só, pela fórmula da
 * Binance: o patrimônio (caixa + resultado aberto) igual à manutenção
 * (nocional × taxa do degrau − desconto do degrau).
 *
 *   comprado:  (Q × entrada − caixa − desconto) ÷ (Q × (1 − manutenção))
 *   vendido:   (caixa + Q × entrada + desconto) ÷ (Q × (1 + manutenção))
 *
 * O degrau é o do nocional NO preço de liquidação, e por isso cada degrau é
 * tentado até um caber. Comprado com caixa bastante dá zero ou menos: não
 * liquida (devolve 0). Sem posição, NaN.
 */
export function precoDeLiquidacao(qtd: number, entrada: number, caixa: number, degraus: readonly Degrau[]): number {
  if (qtd === 0 || !Number.isFinite(qtd)) return NaN;
  const q = Math.abs(qtd);
  let piso = 0;
  let ultimo = NaN;
  for (const d of degraus) {
    const p = qtd > 0 ? (q * entrada - caixa - d.desconto) / (q * (1 - d.manutencao)) : (caixa + q * entrada + d.desconto) / (q * (1 + d.manutencao));
    ultimo = p;
    const n = q * p;
    if (n >= piso && n < d.ate) return qtd > 0 ? Math.max(0, p) : p;
    piso = d.ate;
  }
  return qtd > 0 ? Math.max(0, ultimo) : ultimo;
}

/** A tabela de degraus do BTCUSDT na Binance, lida em 07/12/2026 (`/bapi/futures/v1/friendly/future/common/brackets`). */
export const DEGRAUS_BTCUSDT: Degrau[] = [
  { ate: 300_000, manutencao: 0.004, desconto: 0, alavancagemMaxima: 150 },
  { ate: 800_000, manutencao: 0.005, desconto: 300, alavancagemMaxima: 100 },
  { ate: 3_000_000, manutencao: 0.0065, desconto: 1_500, alavancagemMaxima: 75 },
  { ate: 12_000_000, manutencao: 0.01, desconto: 12_000, alavancagemMaxima: 50 },
  { ate: 70_000_000, manutencao: 0.02, desconto: 132_000, alavancagemMaxima: 25 },
  { ate: 100_000_000, manutencao: 0.025, desconto: 482_000, alavancagemMaxima: 20 },
  { ate: 230_000_000, manutencao: 0.05, desconto: 2_982_000, alavancagemMaxima: 10 },
  { ate: 480_000_000, manutencao: 0.1, desconto: 14_482_000, alavancagemMaxima: 5 },
  { ate: 600_000_000, manutencao: 0.125, desconto: 26_482_000, alavancagemMaxima: 4 },
  { ate: 800_000_000, manutencao: 0.15, desconto: 41_482_000, alavancagemMaxima: 3 },
  { ate: 1_200_000_000, manutencao: 0.25, desconto: 121_482_000, alavancagemMaxima: 2 },
  { ate: 1_800_000_000, manutencao: 0.5, desconto: 421_482_000, alavancagemMaxima: 1 },
];

/**
 * O preço em que a alavancagem da posição chega a `teto` (nocional ÷
 * patrimônio): é onde fica a ordem parada do corte. Comprado: o preço cai até
 * lá; vendido: sobe. NaN se a posição nunca chega lá (alavancagem abaixo de 1
 * no comprado, por exemplo).
 */
export function precoDoTeto(qtd: number, entrada: number, caixa: number, teto: number): number {
  if (qtd === 0 || !(teto > 1)) return NaN;
  // |Q|·p = teto · (caixa + Q·(p − entrada)), com Q com sinal: p = teto·(caixa − Q·entrada) ÷ (|Q| − teto·Q).
  const q = qtd;
  const a = Math.abs(q) - teto * q;
  const b = teto * (caixa - q * entrada);
  if (a === 0) return NaN;
  const p = b / a;
  return p > 0 && Number.isFinite(p) ? p : NaN;
}

// ---------------------------------------------------------------- a conta

/** A alavancagem em texto: "1,5x", não "1.5x". */
const vezes = (x: number) => `${x.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x`;

export type TipoOperacao = "abre" | "aumenta" | "reduz" | "fecha" | "corte" | "liquidada";

export interface Operacao {
  t: number;
  tipo: TipoOperacao;
  /** Positivo compra BTC, negativo vende. */
  qtd: number;
  preco: number;
  /** O nocional da posição depois. */
  nocional: number;
  patrimonio: number;
  /** O preço de liquidação depois (NaN sem posição; 0, não liquida). */
  liquidacao: number;
  /** Por que, em uma linha. */
  motivo: string;
  /** Onde a ordem saiu: na abertura (decidida no fechamento de ontem) ou dentro da vela (parada ou limitada). */
  onde: "abertura" | "vela";
}

export interface PontoConta {
  t: number;
  patrimonio: number;
  /** O que entrou de dinheiro novo no dia (aporte), antes da abertura. */
  aporte: number;
  nocional: number;
  /** Positivo comprado, negativo vendido. */
  lado: number;
  liquidacao: number;
  /** O preço de fechamento do dia, para a tela. */
  fecha: number;
  /**
   * A folga do dia até a liquidação: a mínima da marcação (comprado) ou a
   * máxima (vendido) contra a liquidação EM VIGOR quando ela veio — depois do
   * corte e da limitada do dia. Fração do PREÇO; zero ou menos, liquidou. Nulo
   * sem posição.
   */
  folga?: number | null;
}

/** As ordens que estão no livro para a vela seguinte ao último fechamento. */
export interface OrdensDeAmanha {
  /** O que sai na abertura de amanhã, decidido no fechamento de hoje. */
  naAbertura: string[];
  /** As que ficam no livro durante a vela. */
  noLivro: { tipo: "compra parada" | "limitada" | "corte" | "liquidação"; preco: number; texto: string }[];
}

export interface ResultadoConta {
  curva: PontoConta[];
  operacoes: Operacao[];
  liquidacoes: number;
  final: number;
  aportado: number;
  /** O que saiu da conta sem ser preço: o financiamento líquido (positivo, pago) e as taxas das ordens, em DÓLARES. A escorregada fica no preço. */
  pago: { financiamento: number; taxas: number };
  estado: {
    t: number;
    qtd: number;
    entrada: number;
    caixa: number;
    patrimonio: number;
    nocional: number;
    alavancagem: number;
    liquidacao: number;
    regras: Regras3x;
    alta: boolean;
  };
  amanha: OrdensDeAmanha;
}

/** As regras de cada dia: uma só (os candidatos) ou a escolhida no ano (o robô). */
export type RegrasDoDia = (i: number, t: number) => Regras3x;

export function simularConta(
  serie: DiaConta[],
  regimes: Record<NomeRegime, PassoRegime[]>,
  regrasDoDia: RegrasDoDia,
  opcoes: { inicio: number; capital?: number; aporte?: number; degraus?: readonly Degrau[]; custos?: Custos },
): ResultadoConta {
  const capital = opcoes.capital ?? CAPITAL_3X;
  const aporteMensal = opcoes.aporte ?? APORTE_3X;
  const degraus = opcoes.degraus ?? DEGRAUS_BTCUSDT;
  const c = opcoes.custos ?? CUSTOS;

  let caixa = 0;
  let qtd = 0;
  let entrada = 0;
  let orcamento = 0; // o aporte do mês ainda não aplicado (modo "aporte")
  let liquidacoes = 0;
  let aportado = 0;
  const pago = { financiamento: 0, taxas: 0 };
  const curva: PontoConta[] = [];
  const operacoes: Operacao[] = [];
  let regrasOntem: Regras3x | null = null;
  let altaOntem: boolean | null = null;
  let iUltimo = -1;

  const patrimonio = (p: number) => caixa + qtd * (p - entrada);
  const liq = () => precoDeLiquidacao(qtd, entrada, caixa, degraus);
  const escorregada = (base: number, valor: number) => base + c.impacto * Math.sqrt(Math.abs(valor) / 1e6);

  // Leva a posição a `alvoQtd` ao preço `p` (já com a escorregada), cobrando a taxa.
  const negociar = (alvoQtd: number, p: number, taxa: number) => {
    const dq = alvoQtd - qtd;
    if (Math.abs(dq) * p < 1) return 0;
    if (qtd !== 0 && Math.sign(alvoQtd) !== Math.sign(qtd)) {
      // Fecha a posição antes de abrir do outro lado.
      caixa += qtd * (p - entrada);
      qtd = 0;
      entrada = 0;
    }
    const resto = alvoQtd - qtd;
    if (resto !== 0) {
      if (qtd === 0 || Math.sign(resto) === Math.sign(qtd)) {
        entrada = (qtd * entrada + resto * p) / (qtd + resto);
        qtd += resto;
      } else {
        caixa += -resto * (p - entrada);
        qtd += resto;
        if (Math.abs(qtd) < 1e-12) {
          qtd = 0;
          entrada = 0;
        }
      }
    }
    caixa -= Math.abs(dq) * p * taxa;
    pago.taxas += Math.abs(dq) * p * taxa;
    return dq;
  };
  const registrar = (t: number, tipo: TipoOperacao, dq: number, preco: number, motivo: string, onde: Operacao["onde"]) => {
    operacoes.push({ t, tipo, qtd: dq, preco, nocional: Math.abs(qtd) * preco, patrimonio: patrimonio(preco), liquidacao: liq(), motivo, onde });
  };
  // O nocional que a corretora aceita para este patrimônio (o teto de alavancagem do degrau só morde com centenas de milhões).
  const aceito = (nocional: number, pl: number) => {
    let n = Math.abs(nocional);
    for (let k = 0; k < 4; k++) n = Math.min(n, pl * degrauPara(degraus, n).alavancagemMaxima);
    return Math.sign(nocional) * n;
  };

  // Uma ordem a mercado na abertura do dia `d` até o nocional `alvoNocional` (com sinal).
  const aMercado = (d: DiaConta, alvoNocional: number, motivo: string, tipo?: TipoOperacao) => {
    const pl = patrimonio(d.abre);
    if (!(pl > 0) && alvoNocional !== 0) return;
    const alvo = aceito(alvoNocional, Math.max(pl, 0));
    const valor = Math.abs(alvo - qtd * d.abre);
    if (valor < 10) return;
    const sobe = alvo / d.abre > qtd;
    const p = d.abre * (1 + (sobe ? 1 : -1) * escorregada(c.escorregadaMercado, valor));
    const antes = qtd;
    const dq = negociar(alvo / p, p, c.taxaMercado);
    if (dq === 0) return;
    registrar(d.t, tipo ?? (antes === 0 ? "abre" : qtd === 0 ? "fecha" : Math.abs(qtd) > Math.abs(antes) ? "aumenta" : "reduz"), dq, p, motivo, "abertura");
  };

  for (let i = 0; i < serie.length; i++) {
    const d = serie[i];
    if (d.t < opcoes.inicio) continue;
    const r = regrasDoDia(i, d.t);
    const reg = regimes[r.regime][i];
    const ontem = iUltimo >= 0 ? serie[iUltimo] : null;
    const viradaDoMes = !ontem || new Date(ontem.t * 1000).getUTCMonth() !== new Date(d.t * 1000).getUTCMonth();
    const mudouRegra = regrasOntem !== null && chaveDasRegras(regrasOntem) !== chaveDasRegras(r);
    const virou = altaOntem !== null && altaOntem !== reg.alta;
    let altaFim = reg.alta;

    // 1. O dinheiro do mês, antes da abertura.
    let aporte = 0;
    if (iUltimo < 0) aporte = capital;
    else if (viradaDoMes) aporte = aporteMensal;
    caixa += aporte;
    aportado += aporte;
    if (viradaDoMes) orcamento = 0; // o que não entrou no mês passado fica de margem

    // 2. Na abertura: o que o fechamento de ontem decidiu.
    const lado = Math.sign(qtd);
    if (reg.alta) {
      if (lado <= 0) {
        aMercado(d, r.alavancagem * patrimonio(d.abre), lado < 0 ? "o regime virou de alta: fecha a vendida e compra" : `o regime está de alta: compra ${vezes(r.alavancagem)} o patrimônio`);
      } else if (mudouRegra || virou || (r.modo === "alvo" && viradaDoMes)) {
        aMercado(d, r.alavancagem * patrimonio(d.abre), mudouRegra ? "a regra do ano mudou: volta à alavancagem dela" : virou ? `o regime virou de alta: vai a ${vezes(r.alavancagem)} o patrimônio` : `dia 1º: volta a ${vezes(r.alavancagem)} o patrimônio`);
      } else if (r.modo === "aporte" && aporte > 0 && iUltimo >= 0) {
        if (r.entrada === "mercado") aMercado(d, qtd * d.abre + r.alavancagem * aporte, `aporte do mês: compra ${vezes(r.alavancagem)} os US$ ${aporte.toLocaleString("pt-BR")}`, "aumenta");
        else orcamento = aporte;
      }
    } else {
      const alvo = r.baixa === "caixa" ? 0 : r.baixa === "comprado1x" ? patrimonio(d.abre) : -patrimonio(d.abre);
      const certo = r.baixa === "caixa" ? qtd === 0 : r.baixa === "comprado1x" ? qtd > 0 : qtd < 0;
      if (!certo || virou || mudouRegra || (viradaDoMes && r.baixa !== "caixa")) {
        const motivo =
          r.baixa === "caixa" ? "o regime virou de baixa: fecha tudo e fica em dólar" : r.baixa === "comprado1x" ? "regime de baixa: fica comprado 1x, como à vista" : "regime de baixa: vendido 1x o patrimônio";
        aMercado(d, alvo, certo && !virou && !mudouRegra ? "dia 1º: volta a 1x o patrimônio" : motivo);
      }
    }

    // 3. Dentro da vela. Primeiro o que sobe: a compra parada do regime, que
    // leva a conta à alavancagem da alta (de dólar, de vendido ou de 1x).
    if (!reg.alta && reg.parada !== null && d.alta >= reg.parada) {
      altaFim = true;
      const nivel = Math.max(d.abre, reg.parada);
      const valor = r.alavancagem * Math.max(patrimonio(nivel), 0);
      const p = Math.min(d.alta, nivel * (1 + escorregada(c.escorregadaParada, valor)));
      const alvo = aceito(r.alavancagem * patrimonio(p), Math.max(patrimonio(p), 0));
      if (alvo - qtd * p > 10) {
        const antes = qtd;
        const dq = negociar(alvo / p, p, c.taxaMercado);
        if (dq !== 0)
          registrar(d.t, antes > 0 ? "aumenta" : "abre", dq, p, `compra parada do ciclo a US$ ${Math.round(reg.parada).toLocaleString("pt-BR")} alcançada: fundo confirmado, vai a ${vezes(r.alavancagem)}`, "vela");
      }
    }

    // Depois o que desce, do nível mais alto ao mais baixo — e a mínima por último,
    // contra a carteira: toda compra do dia já estava feita quando ela veio.
    const k = r.entrada === "queda5" ? 0.05 : r.entrada === "queda10" ? 0.1 : 0;
    for (let passo = 0; passo < 40; passo++) {
      const nivelLimitada = qtd > 0 && orcamento > 0 && k > 0 && ontem ? ontem.fecha * (1 - k) : NaN;
      const nivelCorte = r.corte !== null && qtd !== 0 ? precoDoTeto(qtd, entrada, caixa, r.alavancagem * r.corte) : NaN;
      const corteComprado = qtd > 0 && Number.isFinite(nivelCorte) && d.baixa <= nivelCorte;
      const corteVendido = qtd < 0 && Number.isFinite(nivelCorte) && d.alta >= nivelCorte;
      const limitada = Number.isFinite(nivelLimitada) && d.baixa <= nivelLimitada * (1 - c.toqueLimitada);
      if (limitada && (!corteComprado || nivelLimitada >= nivelCorte)) {
        // A vela que já abre abaixo da limitada executa na abertura, mais barato.
        const p = Math.min(nivelLimitada, d.abre);
        const dq = negociar(qtd + (r.alavancagem * orcamento) / p, p, c.taxaLimitada);
        registrar(d.t, "aumenta", dq, p, `aporte na queda: limitada a ${k * 100}% abaixo do fechamento de ontem, ${vezes(r.alavancagem)} os US$ ${Math.round(orcamento).toLocaleString("pt-BR")}`, "vela");
        orcamento = 0;
        continue;
      }
      if (corteComprado || corteVendido) {
        const gatilho = corteComprado ? Math.min(d.abre, nivelCorte) : Math.max(d.abre, nivelCorte);
        const valor = Math.abs(qtd) * gatilho;
        const p = gatilho * (1 + (corteComprado ? -1 : 1) * escorregada(c.escorregadaParada, valor));
        if (p <= 0) break;
        const pl = patrimonio(p);
        if (!(pl > 0)) break;
        const alvo = Math.sign(qtd) * Math.min(1, r.alavancagem) * pl;
        const dq = negociar(alvo / p, p, c.taxaMercado);
        if (dq === 0) break;
        orcamento = 0;
        registrar(d.t, "corte", dq, p, `a alavancagem chegou a ${(r.alavancagem * r.corte!).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x: a parada vende até 1x`, "vela");
        continue;
      }
      break;
    }

    // 4. A liquidação, na mínima (ou máxima) da marcação.
    const pl = liq();
    const folga = qtd !== 0 && Number.isFinite(pl) && pl > 0 ? (qtd > 0 ? Math.min(d.baixaLiq, d.abre) / pl - 1 : pl / Math.max(d.altaLiq, d.abre) - 1) : null;
    if (qtd !== 0 && Number.isFinite(pl) && ((qtd > 0 && pl > 0 && Math.min(d.baixaLiq, d.abre) <= pl) || (qtd < 0 && Math.max(d.altaLiq, d.abre) >= pl))) {
      const dq = -qtd;
      liquidacoes++;
      qtd = 0;
      entrada = 0;
      caixa = 0;
      orcamento = 0;
      operacoes.push({ t: d.t, tipo: "liquidada", qtd: dq, preco: pl, nocional: 0, patrimonio: 0, liquidacao: NaN, motivo: `o preço de marcação chegou à liquidação, US$ ${Math.round(pl).toLocaleString("pt-BR")}: a corretora leva a conta inteira`, onde: "vela" });
    }

    // 5. O financiamento do dia, no fechamento. Na estimativa, a vendida não recebe.
    if (qtd !== 0) {
      const f = d.financiamento * c.financiamento;
      const taxa = d.fonte === "bitstamp" && qtd < 0 ? Math.min(f, 0) : f;
      caixa -= qtd * d.fecha * taxa;
      pago.financiamento += qtd * d.fecha * taxa;
    }

    const pfim = patrimonio(d.fecha);
    curva.push({ t: d.t, patrimonio: pfim, aporte, nocional: Math.abs(qtd) * d.fecha, lado: Math.sign(qtd), liquidacao: liq(), fecha: d.fecha, folga });
    regrasOntem = r;
    altaOntem = altaFim;
    iUltimo = i;
  }

  // As ordens para a vela seguinte ao último fechamento.
  const amanha: OrdensDeAmanha = { naAbertura: [], noLivro: [] };
  const ult = iUltimo >= 0 ? serie[iUltimo] : null;
  const rFim = regrasOntem ?? regrasDoDia(serie.length - 1, serie.at(-1)?.t ?? 0);
  // Cada regime tem um passo a mais no fim: o da vela seguinte ao último fechamento.
  const regAmanha = regimes[rFim.regime][iUltimo + 1] ?? null;
  if (ult) {
    const proximoMes = new Date((ult.t + DIA) * 1000).getUTCMonth() !== new Date(ult.t * 1000).getUTCMonth();
    if (proximoMes) amanha.naAbertura.push(`entra o aporte de US$ ${aporteMensal.toLocaleString("pt-BR")}`);
    const k = rFim.entrada === "queda5" ? 0.05 : rFim.entrada === "queda10" ? 0.1 : 0;
    if (qtd > 0 && orcamento > 0 && k > 0 && !proximoMes)
      amanha.noLivro.push({ tipo: "limitada", preco: ult.fecha * (1 - k), texto: `compra ${vezes(rFim.alavancagem)} os US$ ${Math.round(orcamento).toLocaleString("pt-BR")} do aporte se a mínima chegar a ${k * 100}% abaixo de hoje` });
    if (rFim.corte !== null && qtd !== 0) {
      const n = precoDoTeto(qtd, entrada, caixa, rFim.alavancagem * rFim.corte);
      if (Number.isFinite(n)) amanha.noLivro.push({ tipo: "corte", preco: n, texto: `${qtd > 0 ? "vende" : "recompra"} até 1x se a alavancagem chegar a ${(rFim.alavancagem * rFim.corte).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x` });
    }
    const l = liq();
    if (qtd !== 0 && Number.isFinite(l) && l > 0) amanha.noLivro.push({ tipo: "liquidação", preco: l, texto: "o preço de marcação que liquida a conta" });
    if (regAmanha?.parada) amanha.noLivro.push({ tipo: "compra parada", preco: regAmanha.parada, texto: `o ciclo confirma o fundo e compra ${vezes(rFim.alavancagem)}` });
  }

  const tFim = ult?.t ?? 0;
  const precoFim = ult?.fecha ?? NaN;
  const plFim = patrimonio(precoFim);
  return {
    curva,
    operacoes,
    liquidacoes,
    final: curva.at(-1)?.patrimonio ?? 0,
    aportado,
    pago,
    estado: {
      t: tFim,
      qtd,
      entrada,
      caixa,
      patrimonio: plFim,
      nocional: Math.abs(qtd) * precoFim,
      alavancagem: plFim > 0 ? (Math.abs(qtd) * precoFim) / plFim : NaN,
      liquidacao: liq(),
      regras: rFim,
      alta: regAmanha?.alta ?? false,
    },
    amanha,
  };
}

// ---------------------------------------------------------------- a régua

/**
 * O retorno ponderado pelo tempo: o aporte entra antes da abertura do dia e não
 * conta como ganho. Liquidada, a conta zera e a cota também — e daí em diante
 * o dinheiro novo não ressuscita o histórico. Devolve o índice da cota (1 no
 * primeiro dia) por dia.
 */
export function cota(curva: PontoConta[]): number[] {
  const saida: number[] = [];
  let indice = 1;
  for (let i = 0; i < curva.length; i++) {
    if (i > 0) {
      const antes = curva[i - 1].patrimonio;
      const r = antes > 0 ? (curva[i].patrimonio - curva[i].aporte) / antes : 0;
      indice *= Math.max(0, r);
    }
    saida.push(indice);
  }
  return saida;
}

export interface Ficha {
  final: number;
  aportado: number;
  /** Crescimento da cota ao ano (sem os aportes). */
  cagr: number;
  /** A maior queda da cota. */
  queda: number;
  liquidacoes: number;
  /** Quantas vezes o corte vendeu. */
  cortes: number;
  operacoes: number;
}

export function fichaDe(r: Pick<ResultadoConta, "curva" | "operacoes">, desde = -Infinity, ate = Infinity): Ficha {
  const curva = r.curva.filter((p) => p.t >= desde && p.t <= ate);
  const c = cota(curva);
  let pico = 0;
  let queda = 0;
  for (const x of c) {
    if (x > pico) pico = x;
    if (pico > 0) queda = Math.min(queda, x / pico - 1);
  }
  const anos = curva.length > 1 ? (curva.at(-1)!.t - curva[0].t) / (365.25 * DIA) : 0;
  const ops = r.operacoes.filter((o) => o.t >= desde && o.t <= ate);
  const aportado = curva.reduce((s, p) => s + p.aporte, 0);
  return {
    final: curva.at(-1)?.patrimonio ?? 0,
    aportado,
    cagr: anos > 0 && c.at(-1)! > 0 ? c.at(-1)! ** (1 / anos) - 1 : -1,
    queda,
    liquidacoes: ops.filter((o) => o.tipo === "liquidada").length,
    cortes: ops.filter((o) => o.tipo === "corte").length,
    operacoes: ops.length,
  };
}

// ---------------------------------------------------------------- o robô

export interface Escolha {
  /** O 1º de janeiro em que a escolha passa a valer. */
  desde: number;
  regras: Regras3x;
  /** O que a escolhida e as seguintes tinham rendido ao ano até a véspera. */
  ranking: { regras: Regras3x; cagr: number; queda: number }[];
}

/**
 * A ESCOLHA PELO PASSADO. Em cada 1º de janeiro a partir de `inicio`, o robô
 * olha a cota de cada candidata do começo dos dados (`desde`) até a véspera e
 * passa a usar a de maior crescimento — a que foi liquidada alguma vez tem
 * cota zero e nunca é escolhida. Nada do que vem depois do 1º de janeiro entra
 * na escolha dele: é o que trava `npm run testar-alavancado`.
 *
 * `janelaAnos`, se dado, olha só os últimos N anos em vez de tudo (a régua
 * alternativa da medição).
 */
export function escolherPeloPassado(
  candidatas: { regras: Regras3x; resultado: ResultadoConta }[],
  inicio: number,
  fim: number,
  opcoes: { desde: number; janelaAnos?: number; topo?: number; tetoQueda?: number } = { desde: -Infinity },
): Escolha[] {
  const escolhas: Escolha[] = [];
  const anoInicio = new Date(inicio * 1000).getUTCFullYear();
  const anoFim = new Date(fim * 1000).getUTCFullYear();
  for (let ano = anoInicio; ano <= anoFim; ano++) {
    const desde = Math.max(inicio, Date.UTC(ano, 0, 1) / 1000);
    const de = opcoes.janelaAnos ? Math.max(opcoes.desde, Date.UTC(ano - opcoes.janelaAnos, 0, 1) / 1000) : opcoes.desde;
    const todas = candidatas.map((c) => ({ regras: c.regras, f: fichaDe(c.resultado, de, desde - 1) })).filter((x) => Number.isFinite(x.f.cagr) && x.f.cagr > -1);
    const dentro = todas.filter((x) => opcoes.tetoQueda === undefined || x.f.queda >= -opcoes.tetoQueda);
    // Nenhuma dentro do teto de queda: as que caíram MENOS, e não as que renderam mais.
    const fichas = dentro.length > 0 ? dentro.sort((a, b) => b.f.cagr - a.f.cagr || b.f.queda - a.f.queda) : todas.sort((a, b) => b.f.queda - a.f.queda || b.f.cagr - a.f.cagr);
    if (fichas.length === 0) continue;
    escolhas.push({
      desde,
      regras: fichas[0].regras,
      ranking: fichas.slice(0, opcoes.topo ?? 5).map((x) => ({ regras: x.regras, cagr: x.f.cagr, queda: x.f.queda })),
    });
  }
  return escolhas;
}

/**
 * A CESTA: `k` subcontas, cada uma com 1/k do dinheiro e do aporte, seguindo as
 * `k` primeiras do ranking de cada ano — "não precisa ser uma lógica, pode ser
 * várias ao mesmo tempo" (07/12). A subconta cuja regra continua entre as `k`
 * fica com ela; as outras recebem as que entraram, na ordem do ranking. O
 * dinheiro não passa de uma subconta para outra: como subcontas da corretora,
 * a liquidação de uma não leva as outras. Devolve a regra de cada subconta em
 * cada ano.
 */
export function faixasDaCesta(escolhas: Escolha[], k: number): Escolha[][] {
  const faixas: Escolha[][] = Array.from({ length: k }, () => []);
  let atuais: (Regras3x | null)[] = Array.from({ length: k }, () => null);
  for (const e of escolhas) {
    const novas = e.ranking.slice(0, k).map((x) => x.regras);
    const chaves = new Set(novas.map(chaveDasRegras));
    const ficam = atuais.map((r) => (r && chaves.has(chaveDasRegras(r)) ? r : null));
    const usadas = new Set(ficam.filter((r): r is Regras3x => r !== null).map(chaveDasRegras));
    const entram = novas.filter((r) => !usadas.has(chaveDasRegras(r)));
    atuais = ficam.map((r) => r ?? entram.shift() ?? null);
    // Com menos candidatas que subcontas, a subconta vazia repete a primeira.
    atuais = atuais.map((r) => r ?? novas[0] ?? null);
    atuais.forEach((r, i) => {
      if (r) faixas[i].push({ desde: e.desde, regras: r, ranking: e.ranking });
    });
  }
  return faixas;
}

/** A cesta somada: a curva e as operações de todas as subcontas, dia a dia. */
export function somarCesta(partes: ResultadoConta[]): { curva: PontoConta[]; liquidacoes: number; operacoes: Operacao[]; pago: ResultadoConta["pago"] } {
  const porDia = new Map<number, { p: PontoConta; liquido: number }>();
  for (const r of partes)
    for (const p of r.curva) {
      const s = porDia.get(p.t);
      if (!s) porDia.set(p.t, { p: { ...p, liquidacao: NaN, folga: null }, liquido: p.nocional * p.lado });
      else {
        s.p.patrimonio += p.patrimonio;
        s.p.aporte += p.aporte;
        s.liquido += p.nocional * p.lado;
      }
    }
  const curva = [...porDia.values()]
    .sort((a, b) => a.p.t - b.p.t)
    .map(({ p, liquido }) => ({ ...p, nocional: Math.abs(liquido), lado: Math.sign(liquido) }));
  return {
    curva,
    liquidacoes: partes.reduce((s, r) => s + r.liquidacoes, 0),
    operacoes: partes.flatMap((r) => r.operacoes).sort((a, b) => a.t - b.t),
    pago: { financiamento: partes.reduce((s, r) => s + r.pago.financiamento, 0), taxas: partes.reduce((s, r) => s + r.pago.taxas, 0) },
  };
}

/**
 * O robô inteiro: uma subconta por faixa, cada uma com 1/k do dinheiro e do
 * aporte. A medição e a página chamam esta mesma função — a página com as
 * faixas que a medição gravou, sobre as velas de hoje.
 */
export function rodarCesta(
  serie: DiaConta[],
  regimes: Record<NomeRegime, PassoRegime[]>,
  faixas: Escolha[][],
  opcoes: { inicio: number; capital?: number; aporte?: number; custos?: Custos },
): { partes: ResultadoConta[]; soma: ReturnType<typeof somarCesta> } {
  const k = faixas.length;
  const capital = opcoes.capital ?? CAPITAL_3X;
  const aporte = opcoes.aporte ?? APORTE_3X;
  const partes = faixas.map((f) => simularConta(serie, regimes, regrasDasEscolhas(f), { inicio: opcoes.inicio, capital: capital / k, aporte: aporte / k, custos: opcoes.custos }));
  return { partes, soma: somarCesta(partes) };
}

/**
 * O mais perto que a conta chegou da liquidação: o dia de menor `folga` — a
 * mínima (comprado) ou a máxima (vendido) da marcação contra a liquidação em
 * vigor quando ela veio. Nulo se nunca teve posição que liquidasse.
 */
export function pertoDaLiquidacao(curva: PontoConta[]): PertoDaLiquidacao | null {
  let pior: PertoDaLiquidacao | null = null;
  for (const c of curva) {
    if (c.folga === null || c.folga === undefined || !Number.isFinite(c.folga)) continue;
    if (!pior || c.folga < pior.distancia) pior = { t: c.t, distancia: c.folga };
  }
  return pior;
}

/** As regras de cada dia a partir das escolhas de cada ano. */
export function regrasDasEscolhas(escolhas: Escolha[]): RegrasDoDia {
  return (_i, t) => {
    let r = escolhas[0].regras;
    for (const e of escolhas) if (e.desde <= t) r = e.regras;
    return r;
  };
}

/** Comprar à vista com cada aporte e segurar: a régua do "DCA". Taxa de 0,1% por compra. */
export function dcaAVista(serie: DiaConta[], inicio: number, capital = CAPITAL_3X, aporte = APORTE_3X): PontoConta[] {
  let btc = 0;
  let ultimoMes = -1;
  const curva: PontoConta[] = [];
  for (const d of serie) {
    if (d.t < inicio) continue;
    const mes = new Date(d.t * 1000).getUTCMonth();
    let entra = 0;
    if (curva.length === 0) entra = capital;
    else if (mes !== ultimoMes) entra = aporte;
    if (entra > 0) btc += (entra * (1 - 0.001)) / d.abre;
    ultimoMes = mes;
    curva.push({ t: d.t, patrimonio: btc * d.fecha, aporte: entra, nocional: btc * d.fecha, lado: 1, liquidacao: NaN, fecha: d.fecha });
  }
  return curva;
}

// ---------------------------------------------------------------- a medição gravada

/** A queda em dinheiro: o maior patrimônio e o pior depois dele (com os aportes dentro, que a amortecem). */
export interface QuedaEmDinheiro {
  de: { t: number; patrimonio: number };
  para: { t: number; patrimonio: number };
  queda: number;
}

export function quedaEmDinheiro(curva: PontoConta[]): QuedaEmDinheiro {
  let pico = curva[0];
  let pior = { de: curva[0], para: curva[0], queda: 0 };
  for (const p of curva) {
    if (p.patrimonio > pico.patrimonio) pico = p;
    const q = pico.patrimonio > 0 ? p.patrimonio / pico.patrimonio - 1 : 0;
    if (q < pior.queda) pior = { de: pico, para: p, queda: q };
  }
  return { de: { t: pior.de.t, patrimonio: pior.de.patrimonio }, para: { t: pior.para.t, patrimonio: pior.para.patrimonio }, queda: pior.queda };
}

export interface PertoDaLiquidacao {
  t: number;
  /** Fração do PREÇO entre a mínima (ou máxima) da marcação e a liquidação em vigor. */
  distancia: number;
}

export type FichaMedida = Ficha & { emDinheiro: QuedaEmDinheiro };
export type IdRobo = "pedido" | "freio";

/** `data/alavancado-medicao.json`, gravado por `npm run medir-alavancado`. */
export interface MedicaoAlavancada {
  geradoEm: string;
  /** O último dia fechado da medição (segundos). */
  ate: number;
  fontes: { bitstampAte: number; binanceDesde: number; marcacaoDesde: number | null; perpetuoGeradoEm: string };
  modelo: { cortes: number[]; medias: number[] };
  capital: number;
  aporte: number;
  custos: Custos;
  desde: number;
  k: number;
  teto: number;
  grade: { regras: number; liquidadas: number };
  ciclo: { pelosPassado: number; datasDeHoje: number };
  porInicio: {
    ano: number;
    inicio: number;
    aportado: number;
    robos: Record<IdRobo, FichaMedida & { pago: ResultadoConta["pago"]; perto: PertoDaLiquidacao | null }>;
    dca: FichaMedida;
    ingenuo: FichaMedida & { datas: number[]; pago: ResultadoConta["pago"] };
    melhorDepois: { nome: string; final: number; queda: number; liquidacoes: number };
    melhorDatasDeHoje: { nome: string; final: number; queda: number };
  }[];
  sempre3x: { nome: string; regras: Regras3x; final: number; liquidacoes: number; datas: number[]; cortes: number; financiamento: number }[];
  depoisDeCada: { de: number; ate: number; aportado: number; financiamento: number; liquidada: boolean; pico: number }[];
  ataques: { nome: string; pedido: Ficha; freio: Ficha }[];
  tetos: { teto: number; ficha: Ficha }[];
  publicados: {
    id: IdRobo;
    k: number;
    teto: number | null;
    faixas: { desde: number; regras: Regras3x }[][];
    perto: PertoDaLiquidacao | null;
    escolhas: { desde: number; ranking: { nome: string; regras: Regras3x; cagr: number; queda: number }[] }[];
  }[];
}
