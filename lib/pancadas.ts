/**
 * As PANCADAS de uma moeda (26/11/2026), a pedido, sobre a HBAR: "ela parece que
 * trabalha com pancadas, uma subida enorme do nada, depois mini correções e
 * pancadas pra cima. Diferente do BTC".
 *
 * A definição veio antes da medição: pancada é o fechamento 50% ou mais acima
 * do de 7 dias antes, e uma pancada nova só conta 7 dias depois da anterior
 * (sem sobreposição). O resto é descrição da forma — e o que a forma NÃO dá:
 * comprar depois da pancada não tem vantagem medida (ver `testarPancada`).
 *
 * Unidades: `t` em SEGUNDOS; retornos e quedas em fração do PREÇO; `volDia`,
 * desvio do retorno logarítmico DIÁRIO.
 */

export interface DiaMoeda {
  t: number;
  /** A abertura; sem ela, as ordens da abertura usam o fechamento da véspera. */
  abre?: number;
  alta: number;
  baixa: number;
  fecho: number;
}

export const PANCADA = { dias: 7, alta: 0.5 };

export interface Pancada {
  /** Índice do dia em que a pancada se confirmou (o fechamento ≥ +50% em 7 dias). */
  i: number;
  de: number;
  ate: number;
  precoDe: number;
  precoAte: number;
  depois30: number | null;
  depois90: number | null;
  /** A pior mínima nos 30 dias seguintes, contra o fechamento da pancada. */
  queda30: number | null;
}

export interface EstudoPancadas {
  dias: number;
  volDia: number;
  assimetria: number;
  curtose: number;
  segurar: number;
  semOs10Melhores: number;
  diasAcima20: number;
  pancadas: Pancada[];
  porAno: number;
  /** Fração das pancadas seguidas de OUTRA em até 60 dias. */
  outraEm60: number;
  /** A mesma chance a partir de um dia qualquer: a taxa-base. */
  base60: number;
  /** Fração das pancadas em que, 90 dias depois, o preço voltou abaixo do de antes dela. */
  devolveEm90: number;
  /** Soma dos retornos logarítmicos das semanas de pancada e da vida inteira. */
  logPancadas: number;
  logTotal: number;
}

const mediana = (a: number[]) => {
  const s = a.filter(Number.isFinite).sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

export function acharPancadas(v: DiaMoeda[]): Pancada[] {
  const c = v.map((x) => x.fecho);
  const saida: Pancada[] = [];
  for (let i = PANCADA.dias; i < c.length; i++) {
    if (!(c[i] > 0 && c[i - PANCADA.dias] > 0)) continue;
    if (c[i] / c[i - PANCADA.dias] < 1 + PANCADA.alta) continue;
    if (saida.length && i - saida.at(-1)!.i < PANCADA.dias) continue;
    let q: number | null = null;
    if (i + 30 < c.length) {
      let m = Infinity;
      for (let j = i + 1; j <= i + 30; j++) m = Math.min(m, v[j].baixa);
      q = m / c[i] - 1;
    }
    saida.push({
      i,
      de: v[i - PANCADA.dias].t,
      ate: v[i].t,
      precoDe: c[i - PANCADA.dias],
      precoAte: c[i],
      depois30: i + 30 < c.length ? c[i + 30] / c[i] - 1 : null,
      depois90: i + 90 < c.length ? c[i + 90] / c[i] - 1 : null,
      queda30: q,
    });
  }
  return saida;
}

export function estudarPancadas(v: DiaMoeda[]): EstudoPancadas {
  const c = v.map((x) => x.fecho);
  const r: number[] = [];
  for (let i = 1; i < c.length; i++) if (c[i] > 0 && c[i - 1] > 0) r.push(Math.log(c[i] / c[i - 1]));
  const n = r.length;
  const mu = r.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(r.reduce((a, b) => a + (b - mu) ** 2, 0) / n);
  const total = r.reduce((a, b) => a + b, 0);
  const top10 = [...r].sort((a, b) => b - a).slice(0, 10).reduce((a, b) => a + b, 0);
  const P = acharPancadas(v);
  const idx = P.map((p) => p.i);
  const seguidas = P.filter((p) => p.i + 60 < c.length).map((p) => (idx.some((j) => j > p.i && j <= p.i + 60) ? 1 : 0));
  let base = 0;
  let nBase = 0;
  for (let i = 0; i + 60 < c.length; i++) {
    nBase++;
    if (idx.some((j) => j > i && j <= i + 60)) base++;
  }
  const devolve = P.filter((p) => p.i + 90 < c.length).map((p) => (c[p.i + 90] < p.precoDe ? 1 : 0));
  const media = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  return {
    dias: c.length,
    volDia: sd,
    assimetria: r.reduce((a, b) => a + ((b - mu) / sd) ** 3, 0) / n,
    curtose: r.reduce((a, b) => a + ((b - mu) / sd) ** 4, 0) / n,
    segurar: Math.exp(total),
    semOs10Melhores: Math.exp(total - top10),
    diasAcima20: r.filter((x) => x >= Math.log(1.2)).length,
    pancadas: P,
    porAno: P.length / (n / 365),
    outraEm60: media(seguidas),
    base60: nBase ? base / nBase : NaN,
    devolveEm90: media(devolve),
    logPancadas: P.reduce((a, p) => a + Math.log(p.precoAte / p.precoDe), 0),
    logTotal: total,
  };
}

/**
 * Comprar no fechamento da pancada e vender `k` dias depois, com `custo` por
 * lado, em várias moedas. Devolve cada evento, para o ataque: as metades, sem
 * os melhores e agrupado por mês — os eventos não são independentes, e um mês
 * de alta do mercado inteiro gera dezenas deles.
 */
export function testarPancada(moedas: { moeda: string; v: DiaMoeda[] }[], k: number, custo = 0.001): { moeda: string; t: number; x: number }[] {
  const ev: { moeda: string; t: number; x: number }[] = [];
  for (const { moeda, v } of moedas)
    for (const p of acharPancadas(v)) if (p.i + k < v.length) ev.push({ moeda, t: p.ate, x: (v[p.i + k].fecho / p.precoAte) * (1 - custo) ** 2 - 1 });
  return ev;
}

export function resumoDosEventos(ev: { t: number; x: number }[]): { n: number; media: number; mediana: number; positivas: number; t: number } {
  const n = ev.length;
  const xs = ev.map((e) => e.x);
  const m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / n);
  return { n, media: m, mediana: mediana(xs), positivas: xs.filter((x) => x > 0).length / n, t: m / (sd / Math.sqrt(n)) };
}

/** A média por mês-calendário da pancada, e o t disso: a régua honesta para eventos colados no tempo. */
export function porMes(ev: { t: number; x: number }[]): { meses: number; media: number; t: number; positivos: number } {
  const g = new Map<string, number[]>();
  for (const e of ev) {
    const k = new Date(e.t * 1000).toISOString().slice(0, 7);
    g.set(k, [...(g.get(k) ?? []), e.x]);
  }
  const mm = [...g.values()].map((a) => a.reduce((x, y) => x + y, 0) / a.length);
  const m = mm.reduce((a, b) => a + b, 0) / mm.length;
  const sd = Math.sqrt(mm.reduce((a, b) => a + (b - m) ** 2, 0) / mm.length);
  return { meses: mm.length, media: m, t: m / (sd / Math.sqrt(mm.length)), positivos: mm.filter((x) => x > 0).length / mm.length };
}

// ---------------------------------------------------------------- acumular à vista e vender a pancada

/**
 * ACUMULAR À VISTA E VENDER DEPOIS DA PANCADA (07/12), a pedido: "Hbar não é uma
 * moeda que sobe constantemente, ela daria para acumular uma parte em spot e
 * vender depois de uma subida absurda (vender em spot e comprar em spot)".
 *
 * As regras foram fixadas ANTES de medir:
 * - o aporte entra todo dia 1º, na abertura, e compra a moeda à vista;
 * - "subida absurda" é a pancada de sempre (`PANCADA`, de 26/11: fechamento 50%
 *   acima do de 7 dias antes): decidida no fechamento, a venda de `fracao` do
 *   saldo sai na abertura seguinte;
 * - a recompra: "volta" põe o dinheiro numa limitada no preço de antes da
 *   pancada (o fechamento de 7 dias antes dela), que espera o tempo que for;
 *   "queda30", numa limitada 30% abaixo do preço da venda; "12meses" o divide
 *   entre os aportes dos 12 meses seguintes; "nunca" o deixa em dólar;
 * - o custo: 0,2% por ordem a mercado (taxa de 0,1% e escorregada de 0,1%) e
 *   0,1% na limitada. O dólar parado não rende.
 *
 * Unidades: `fracao`, do SALDO da moeda; `aporte`, `valor` e `caixa`, DÓLARES.
 */
export type Recompra = "volta" | "queda30" | "12meses" | "nunca";

export interface RegrasVendaNaPancada {
  fracao: number;
  recompra: Recompra;
}

/** A regra de referência: vende tudo na pancada e recompra quando o preço volta ao de antes dela. */
export const VENDA_NA_PANCADA: RegrasVendaNaPancada = { fracao: 1, recompra: "volta" };
export const CUSTO_A_MERCADO = 0.002;
export const CUSTO_LIMITADA = 0.001;
/** O aporte da parte à vista: "500 spot". */
export const APORTE_A_VISTA = 500;

export interface OperacaoAVista {
  t: number;
  tipo: "aporte" | "venda" | "recompra";
  preco: number;
  qtd: number;
  valor: number;
  motivo: string;
}

export interface ResultadoAVista {
  final: number;
  aportado: number;
  /** A moeda guardada no fim. */
  qtd: number;
  /** Os dólares fora da moeda no fim: caixa, limitadas e parcelas que não entraram. */
  emDolar: number;
  vendas: number;
  curva: { t: number; valor: number; aportado: number }[];
  operacoes: OperacaoAVista[];
}

/**
 * `regras` nulo: segura tudo — a régua. `eventos`, para o placebo: os dias que
 * fazem as vezes de pancada, cada um com o preço de recompra da "volta" (sem
 * ele, o fechamento de 7 dias antes, como numa pancada de verdade).
 */
export function acumularAVista(
  v: DiaMoeda[],
  regras: RegrasVendaNaPancada | null,
  opcoes: { inicio: number; aporte?: number; eventos?: { i: number; precoDe?: number }[] },
): ResultadoAVista {
  const aporte = opcoes.aporte ?? APORTE_A_VISTA;
  const lista: Pancada[] = opcoes.eventos
    ? opcoes.eventos
        .filter((e) => e.i >= PANCADA.dias && e.i < v.length)
        .map((e) => ({ i: e.i, de: v[e.i - PANCADA.dias].t, ate: v[e.i].t, precoDe: e.precoDe ?? v[e.i - PANCADA.dias].fecho, precoAte: v[e.i].fecho, depois30: null, depois90: null, queda30: null }))
    : acharPancadas(v);
  const pancadas = new Map(lista.map((p) => [p.i, p]));
  let qtd = 0;
  let caixa = 0;
  let aportado = 0;
  let vendas = 0;
  let ultimoMes = -1;
  let vender: Pancada | null = null;
  const limitadas: { nivel: number; valor: number }[] = [];
  const parcelas: number[] = [];
  const curva: ResultadoAVista["curva"] = [];
  const operacoes: OperacaoAVista[] = [];
  const usd = (x: number) => `US$ ${x.toLocaleString("pt-BR", { maximumSignificantDigits: 4 })}`;

  for (let i = 0; i < v.length; i++) {
    const d = v[i];
    if (d.t < opcoes.inicio) continue;
    const abre = d.abre ?? (i > 0 ? v[i - 1].fecho : d.fecho);

    // 1. A venda que o fechamento de ontem decidiu, na abertura.
    if (vender && regras && qtd > 0 && regras.fracao > 0) {
      const q = qtd * regras.fracao;
      const valor = q * abre * (1 - CUSTO_A_MERCADO);
      qtd -= q;
      vendas++;
      const x = vender.precoAte / vender.precoDe - 1;
      const subida = `${x >= 0 ? "+" : "−"}${Math.round(Math.abs(x) * 100)}% em 7 dias`;
      if (regras.recompra === "volta") limitadas.push({ nivel: vender.precoDe, valor });
      else if (regras.recompra === "queda30") limitadas.push({ nivel: abre * 0.7, valor });
      else if (regras.recompra === "12meses") for (let k = 0; k < 12; k++) parcelas[k] = (parcelas[k] ?? 0) + valor / 12;
      else caixa += valor;
      const destino =
        regras.recompra === "volta"
          ? `limitada de recompra a ${usd(vender.precoDe)}, o preço de antes da subida`
          : regras.recompra === "queda30"
            ? `limitada de recompra a ${usd(abre * 0.7)}, 30% abaixo`
            : regras.recompra === "12meses"
              ? "o dinheiro volta com os aportes dos 12 meses seguintes"
              : "o dinheiro fica em dólar";
      operacoes.push({ t: d.t, tipo: "venda", preco: abre, qtd: -q, valor, motivo: `pancada (${subida}): vende ${Math.round(regras.fracao * 100)}% do saldo; ${destino}` });
    }
    vender = null;

    // 2. O aporte do mês na abertura, com a parcela da recompra em 12 meses.
    const mes = new Date(d.t * 1000).getUTCMonth();
    if (mes !== ultimoMes) {
      ultimoMes = mes;
      const parcela = parcelas.shift() ?? 0;
      const valor = aporte + parcela;
      aportado += aporte;
      const q = (valor * (1 - CUSTO_A_MERCADO)) / abre;
      qtd += q;
      operacoes.push({ t: d.t, tipo: "aporte", preco: abre, qtd: q, valor, motivo: parcela > 0 ? `aporte do mês e ${usd(parcela)} da venda` : "aporte do mês" });
    }

    // 3. As limitadas de recompra que a vela alcança.
    for (let k = limitadas.length - 1; k >= 0; k--) {
      const o = limitadas[k];
      if (d.baixa > o.nivel) continue;
      const p = Math.min(o.nivel, abre);
      const q = (o.valor * (1 - CUSTO_LIMITADA)) / p;
      qtd += q;
      limitadas.splice(k, 1);
      operacoes.push({ t: d.t, tipo: "recompra", preco: p, qtd: q, valor: o.valor, motivo: `a limitada de ${usd(o.nivel)} executou` });
    }

    // 4. O fechamento: a pancada decide a venda de amanhã.
    const p = pancadas.get(i);
    if (p) vender = p;

    const emDolar = caixa + limitadas.reduce((a, o) => a + o.valor, 0) + parcelas.reduce((a, x) => a + (x ?? 0), 0);
    curva.push({ t: d.t, valor: qtd * d.fecho + emDolar, aportado });
  }
  const emDolar = caixa + limitadas.reduce((a, o) => a + o.valor, 0) + parcelas.reduce((a, x) => a + (x ?? 0), 0);
  return { final: curva.at(-1)?.valor ?? 0, aportado, qtd, emDolar, vendas, curva, operacoes };
}
