/**
 * "Compre BTC quando o VIX passar de 30, apare quando cair abaixo de 15."
 *
 * Pedido de 03/12: o algoritmo, a simulação sobre o passado e uma sobre o
 * futuro. O VIX é o medo do mercado de AÇÕES americano (opções do S&P 500), e
 * a regra aposta que o pânico de lá é o momento barato do BTC, e a calmaria,
 * o caro.
 *
 * A regra, tomada ao pé da letra e com uma interpretação escrita para cada
 * buraco que o enunciado deixa:
 *
 * - **Começa em caixa.** Nada no enunciado manda comprar antes do primeiro
 *   pânico. Desde 2014 o primeiro fechamento acima de 30 foi em 24/08/2015.
 * - **"Comprar" é ir a 100% do patrimônio em BTC** no primeiro dia de VIX acima
 *   do limiar — uma vez por pânico; os dias seguintes acima de 30 não fazem
 *   nada, porque já não há caixa.
 * - **"Aparar" é vender até sobrar `aparada` do patrimônio** (50% na
 *   publicada) no primeiro dia de VIX abaixo do limiar de baixo depois de uma
 *   compra. Aparar não é zerar: zerar está na grade, como `aparada = 0`.
 * - **Entre um sinal e outro a carteira não rebalanceia**: a fração em BTC
 *   anda com o preço.
 * - **O VIX lido é o da VÉSPERA.** O VIX fecha às 16h15 de Nova York, antes
 *   da virada do dia UTC em que o BTC "fecha", e daria para usar o do mesmo
 *   dia; o FRED publica no dia seguinte, e a regra do projeto é decidir com o
 *   que já estava publicado (a mesma de `regimeDoMercado`). Fim de semana e
 *   feriado americano repetem o último fechamento: o BTC negocia, o VIX não.
 * - **Custo de 0,1% por lado** sobre o que foi negociado, a régua do ciclo.
 *
 * O módulo é puro e sem `node:`: a medição e a página usam as mesmas funções.
 */

export interface DiaVix {
  /** Início do dia UTC, em segundos desde 1970. */
  t: number;
  /** Fechamento do BTC no dia (Bitstamp), em dólares. */
  fecho: number;
  /** O último VIX publicado ANTES deste dia (o da véspera útil). Nulo antes da série começar. */
  vix: number | null;
}

export interface RegrasVix {
  /** VIX acima disto: compra até `cheia`. Em pontos de VIX. */
  compraAcima: number;
  /** VIX abaixo disto, depois de uma compra: apara até `aparada`. Em pontos de VIX. */
  aparaAbaixo: number;
  /** A fração do PATRIMÔNIO em BTC depois de comprar. */
  cheia: number;
  /** A fração do PATRIMÔNIO em BTC depois de aparar. */
  aparada: number;
  /** Custo por lado, fração do valor NEGOCIADO. */
  custo: number;
}

export const REGRAS_VIX: RegrasVix = { compraAcima: 30, aparaAbaixo: 15, cheia: 1, aparada: 0.5, custo: 0.001 };

export const CAPITAL_VIX = 10_000;

/** 01/01/2014: o BTC já tem mercado de verdade na Bitstamp, e o VIX existe desde 1990. */
export const INICIO_VIX = Date.UTC(2014, 0, 1) / 1000;

export interface OrdemVix {
  t: number;
  tipo: "compra" | "apara";
  vix: number;
  preco: number;
  /** Fração do patrimônio em BTC depois da ordem. */
  exposicao: number;
  patrimonio: number;
}

export interface ResultadoVix {
  curva: { t: number; patrimonio: number; exposicao: number }[];
  ordens: OrdemVix[];
  final: number;
  /** O estado de agora: o que a regra faz no próximo sinal. */
  estado: "caixa" | "cheia" | "aparada";
}

/**
 * Casa os fechamentos do BTC com o VIX da véspera. `vix` é a série do FRED
 * (data AAAA-MM-DD → fechamento); a leitura de um dia é o último fechamento
 * de data ESTRITAMENTE anterior.
 */
export function casarVix(dias: { t: number; fecho: number }[], vix: [string, number][]): DiaVix[] {
  const serie = [...vix].filter(([, v]) => Number.isFinite(v) && v > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const out: DiaVix[] = [];
  let i = 0;
  let ultimo: number | null = null;
  for (const d of dias) {
    if (!(Number.isFinite(d.fecho) && d.fecho > 0)) continue;
    const hoje = new Date(d.t * 1000).toISOString().slice(0, 10);
    while (i < serie.length && serie[i][0] < hoje) ultimo = serie[i++][1];
    out.push({ t: d.t, fecho: d.fecho, vix: ultimo });
  }
  return out;
}

/** A regra, dia a dia. `estadoInicial` existe para a simulação do futuro começar de onde a regra está hoje. */
export function simularVix(
  dias: DiaVix[],
  regras: RegrasVix = REGRAS_VIX,
  capital = CAPITAL_VIX,
  estadoInicial: { estado: ResultadoVix["estado"]; exposicao: number } = { estado: "caixa", exposicao: 0 },
): ResultadoVix {
  const curva: ResultadoVix["curva"] = [];
  const ordens: OrdemVix[] = [];
  let estado = estadoInicial.estado;
  let btc = 0;
  let caixa = capital;
  let comecou = false;

  const ajustar = (alvo: number, preco: number) => {
    const patrimonio = caixa + btc * preco;
    const delta = alvo * patrimonio - btc * preco; // dólares a comprar (+) ou vender (−)
    const taxa = Math.abs(delta) * regras.custo;
    btc += delta / preco;
    caixa -= delta + taxa;
  };

  for (const d of dias) {
    if (!comecou) {
      comecou = true;
      if (estadoInicial.exposicao > 0) ajustar(estadoInicial.exposicao, d.fecho);
    }
    // NaN e nulo não disparam nada: comparação com NaN é falsa nas duas pontas,
    // e é exatamente o que se quer — sem leitura, a carteira fica como está.
    if (d.vix !== null && Number.isFinite(d.vix)) {
      if (estado !== "cheia" && d.vix > regras.compraAcima) {
        ajustar(regras.cheia, d.fecho);
        estado = "cheia";
        ordens.push({ t: d.t, tipo: "compra", vix: d.vix, preco: d.fecho, exposicao: regras.cheia, patrimonio: caixa + btc * d.fecho });
      } else if (estado === "cheia" && d.vix < regras.aparaAbaixo) {
        ajustar(regras.aparada, d.fecho);
        estado = "aparada";
        ordens.push({ t: d.t, tipo: "apara", vix: d.vix, preco: d.fecho, exposicao: regras.aparada, patrimonio: caixa + btc * d.fecho });
      }
    }
    const patrimonio = caixa + btc * d.fecho;
    curva.push({ t: d.t, patrimonio, exposicao: patrimonio > 0 ? (btc * d.fecho) / patrimonio : 0 });
  }
  return { curva, ordens, final: curva.at(-1)?.patrimonio ?? capital, estado };
}

/** Comprar no primeiro dia e segurar: a régua. */
export function segurarVix(dias: DiaVix[], custo = REGRAS_VIX.custo, capital = CAPITAL_VIX): { t: number; patrimonio: number }[] {
  if (dias.length === 0) return [];
  const btc = (capital * (1 - custo)) / dias[0].fecho;
  return dias.map((d) => ({ t: d.t, patrimonio: btc * d.fecho }));
}

/**
 * A mistura fixa com a MESMA exposição média da regra, rebalanceada no dia 1º
 * de cada mês. É a régua justa: a regra passa parte do tempo em caixa, e
 * ganhar menos que o segurar por ter menos BTC não diz nada sobre o VIX.
 */
export function misturaFixa(dias: DiaVix[], fracao: number, custo = REGRAS_VIX.custo, capital = CAPITAL_VIX): { t: number; patrimonio: number }[] {
  let btc = 0;
  let caixa = capital;
  let mes = -1;
  return dias.map((d) => {
    const m = new Date(d.t * 1000).getUTCMonth();
    if (m !== mes) {
      mes = m;
      const p = caixa + btc * d.fecho;
      const delta = fracao * p - btc * d.fecho;
      btc += delta / d.fecho;
      caixa -= delta + Math.abs(delta) * custo;
    }
    return { t: d.t, patrimonio: caixa + btc * d.fecho };
  });
}

export function quedaMaximaVix(curva: { patrimonio: number }[]): number {
  let pico = -Infinity;
  let pior = 0;
  for (const p of curva) {
    if (p.patrimonio > pico) pico = p.patrimonio;
    const q = p.patrimonio / pico - 1;
    if (q < pior) pior = q;
  }
  return pior;
}

/** Retorno anual composto, em fração, de uma curva diária (dias corridos: o BTC negocia todo dia). */
export function anualizado(curva: { t: number; patrimonio: number }[]): number {
  if (curva.length < 2) return NaN;
  const anos = (curva.at(-1)!.t - curva[0].t) / (365.25 * 86_400);
  return (curva.at(-1)!.patrimonio / curva[0].patrimonio) ** (1 / anos) - 1;
}

/** Sharpe ANUAL (×√365) dos retornos diários, sem taxa livre de risco. */
export function sharpeAnual(curva: { patrimonio: number }[]): number {
  const r: number[] = [];
  for (let i = 1; i < curva.length; i++) r.push(curva[i].patrimonio / curva[i - 1].patrimonio - 1);
  if (r.length < 2) return NaN;
  let m = 0;
  for (const x of r) m += x;
  m /= r.length;
  let v = 0;
  for (const x of r) v += (x - m) ** 2;
  const dp = Math.sqrt(v / (r.length - 1));
  return dp > 0 ? (m / dp) * Math.sqrt(365) : NaN;
}

/**
 * O placebo: o VIX deslocado no tempo, em círculo, por `desloc` dias. Mantém
 * tudo do VIX — quantos pânicos, quanto duram, quantas calmarias — e só
 * quebra o CASAMENTO com o BTC. Se a regra de verdade não sai do meio dos
 * deslocados, o lucro dela é da exposição ao BTC, não do VIX.
 */
export function deslocarVix(dias: DiaVix[], desloc: number): DiaVix[] {
  const n = dias.length;
  return dias.map((d, i) => ({ ...d, vix: dias[(((i + desloc) % n) + n) % n].vix }));
}

/** Gerador pseudoaleatório com semente (mulberry32): a simulação do futuro sai igual a cada rodada. */
export function aleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface OpcoesFuturo {
  /** Dias à frente. */
  horizonte: number;
  /** Quantos caminhos. */
  caminhos: number;
  /** Tamanho MÉDIO do bloco do bootstrap estacionário, em dias. */
  bloco: number;
  /** Tira a média do retorno diário do BTC antes de sortear: o futuro sem a tendência do passado. */
  semTendencia: boolean;
  semente: number;
}

/**
 * Caminhos futuros por bootstrap estacionário em BLOCOS dos pares (retorno do
 * BTC, VIX) do mesmo dia histórico. Bloco porque o VIX tem memória — um
 * pânico dura semanas — e sortear dia a dia faria o VIX pular de 12 a 40 a 14
 * e a regra comprar e aparar o tempo todo. O par vai junto porque é a relação
 * entre os dois que a regra aposta; sortear cada um por si mataria a tese por
 * construção.
 *
 * O que o bootstrap NÃO faz: inventar um mundo que não aconteceu. O pior dia,
 * o pior pânico e a relação BTC–VIX do futuro são os de 2014–2026.
 */
export function caminhosFuturos(
  dias: DiaVix[],
  op: OpcoesFuturo,
  inicio: { preco: number; t: number },
): DiaVix[][] {
  const pares: { r: number; vix: number }[] = [];
  for (let i = 1; i < dias.length; i++) {
    const v = dias[i].vix;
    if (v === null) continue;
    pares.push({ r: Math.log(dias[i].fecho / dias[i - 1].fecho), vix: v });
  }
  let media = 0;
  if (op.semTendencia) {
    for (const p of pares) media += p.r;
    media /= pares.length;
  }
  const rnd = aleatorio(op.semente);
  const pTroca = 1 / op.bloco;
  const out: DiaVix[][] = [];
  for (let c = 0; c < op.caminhos; c++) {
    const caminho: DiaVix[] = [];
    let j = Math.floor(rnd() * pares.length);
    let preco = inicio.preco;
    for (let k = 1; k <= op.horizonte; k++) {
      if (rnd() < pTroca) j = Math.floor(rnd() * pares.length);
      else j = (j + 1) % pares.length;
      preco *= Math.exp(pares[j].r - media);
      caminho.push({ t: inicio.t + k * 86_400, fecho: preco, vix: pares[j].vix });
    }
    out.push(caminho);
  }
  return out;
}

/** O percentil `q` (0–1) de uma lista, por interpolação linear. */
export function percentil(xs: number[], q: number): number {
  const s = [...xs].filter(Number.isFinite).sort((a, b) => a - b);
  if (s.length === 0) return NaN;
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
