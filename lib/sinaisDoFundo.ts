/**
 * Os três sinais de fundo de um post de 04/12/2026 que o usuário pediu para pôr
 * no "algoritmo das datas" (a zona dos 364 dias, `simularZona`):
 *
 * 1. **CVDD** (Cumulative Value Days Destroyed, de Willy Woo): a soma, desde a
 *    gênese, de cada moeda movida × os dias que ela ficou parada × o preço do
 *    dia, dividida pela idade do mercado em dias × 6 milhões. Sobe devagar e
 *    nunca zera. O post: o BTC nunca fechou uma hora abaixo dele, e os fundos
 *    pararam 36,6%, 11,8%, 7,5%, 2,0% e 3,5% acima; em 03/12/2026, 4,5%. O
 *    próprio artigo do autor diz que os 6 milhões "calibram" o gráfico — foram
 *    escolhidos olhando os fundos que já existiam. Um piso que foi desenhado
 *    para passar embaixo dos fundos passa embaixo dos fundos; o que testa é o
 *    fundo que veio depois.
 * 2. **Volume de capitulação**: o volume do dia ÷ a média dos 30 dias antes. O
 *    post soma cinco corretoras de hora em hora (8,3x em 2018, 11,3x em 2020,
 *    2,7x em 2022, 7,8x em 03/12/2026); aqui é a Bitstamp, uma das cinco e a
 *    única com o dia inteiro desde 2011, no dia UTC.
 * 3. **Percentil numa lei de potência**: o post usa um modelo próprio, em altura
 *    de bloco, com a âncora ajustada pelos fundos de cada ciclo. Este é a versão
 *    simples e sem olhar o futuro: log do preço contra log dos dias desde a
 *    gênese, por mínimos quadrados, com o que existia até a VÉSPERA, e o posto
 *    do fechamento entre os resíduos de até lá. Não é o modelo do post e não
 *    vai dar os mesmos números — é o que se reproduz sem ele.
 *
 * Puro e sem `node:`. Unidades: `t` em SEGUNDOS UTC (início do dia); CDD em
 * BTC × DIAS; VDD em DÓLARES × DIAS; preços em DÓLARES; percentis e
 * distâncias em FRAÇÃO.
 */

const DIA = 86_400;
/** 03/01/2009, o bloco gênese. A idade do mercado conta daqui, como no artigo do autor. */
export const GENESE = Date.UTC(2009, 0, 3) / 1000;
/** O divisor do autor: idade em dias × 6 milhões. Arbitrário, nas palavras dele, e escolhido para o gráfico encostar nos fundos. */
export const ESCALA_CVDD = 6_000_000;

/** Uma linha de `data/btc-cdd-diario.json`: [t, cdd, vdd, preço da Blockchair]. */
export type LinhaCdd = [number, number, number, number];

/**
 * O CVDD no FECHAMENTO de cada dia: o que se sabe às 00h UTC do dia seguinte.
 * A ordem do dia D usa o de D−1.
 */
export function cvddDiario(linhas: LinhaCdd[]): Map<number, number> {
  const saida = new Map<number, number>();
  let acumulado = 0;
  for (const [t, , vdd] of linhas) {
    if (!Number.isFinite(vdd)) break; // um dia ilegível deixa o resto errado: para aqui, e o resto fica sem leitura
    acumulado += vdd;
    const idade = (t - GENESE) / DIA + 1;
    saida.set(t, acumulado / (idade * ESCALA_CVDD));
  }
  return saida;
}

/**
 * O volume de cada dia como múltiplo da média dos `janela` dias anteriores (o
 * próprio dia fora da média). Nulo sem a janela inteira ou com volume zero no
 * meio dela, que é dia sem dado e não dia calmo.
 */
export function multiploDeVolume(dias: { t: number; volume?: number }[], janela = 30): Map<number, number> {
  const saida = new Map<number, number>();
  let soma = 0;
  let validos = 0;
  for (let i = 0; i < dias.length; i++) {
    if (i >= janela) {
      const v = dias[i].volume;
      if (validos === janela && soma > 0 && v !== undefined && Number.isFinite(v)) saida.set(dias[i].t, v / (soma / janela));
      const sai = dias[i - janela].volume;
      if (sai !== undefined && sai > 0) {
        soma -= sai;
        validos--;
      }
    }
    const entra = dias[i].volume;
    if (entra !== undefined && entra > 0) {
      soma += entra;
      validos++;
    }
  }
  return saida;
}

/** Um ajuste da lei de potência, feito no fechamento de `ate`, e os resíduos dele em ordem. */
export interface AjustePotencia {
  ate: number;
  /** log10(preço) = a + b · log10(dias desde a gênese). */
  a: number;
  b: number;
  /** Os resíduos (log10) de todos os dias até `ate`, em ordem crescente. */
  residuos: Float64Array;
}

/** Dias de série antes do primeiro ajuste: com menos que isso a reta é de um único ciclo. */
export const MINIMO_DIAS_POTENCIA = 730;
/** De quantos em quantos dias o ajuste é refeito. Um mês: a reta de 15 anos não anda num mês, e a página roda isto a cada montagem. */
export const REFAZER_POTENCIA_DIAS = 30;

const idadeLog = (t: number) => Math.log10((t - GENESE) / DIA + 1);

/**
 * Os ajustes da lei de potência sobre `serie` (fechamentos diários em ordem),
 * cada um só com os dias até ele. O dia D lê o último ajuste com `ate` < D.
 */
export function ajustesDePotencia(serie: { t: number; fecho: number }[]): AjustePotencia[] {
  const ajustes: AjustePotencia[] = [];
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  let n = 0;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < serie.length; i++) {
    const p = serie[i];
    if (!(p.fecho > 0)) continue;
    const x = idadeLog(p.t);
    const y = Math.log10(p.fecho);
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
    n++;
    xs.push(x);
    ys.push(y);
    if (n < MINIMO_DIAS_POTENCIA || (n - MINIMO_DIAS_POTENCIA) % REFAZER_POTENCIA_DIAS !== 0) continue;
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    const a = (sy - b * sx) / n;
    const residuos = new Float64Array(n);
    for (let k = 0; k < n; k++) residuos[k] = ys[k] - (a + b * xs[k]);
    residuos.sort();
    ajustes.push({ ate: p.t, a, b, residuos });
  }
  return ajustes;
}

/** O ajuste que vale para o dia `t`: o último feito num fechamento ANTERIOR a ele. */
export function ajusteDoDia(ajustes: AjustePotencia[], t: number): AjustePotencia | null {
  let lo = 0;
  let hi = ajustes.length - 1;
  let melhor: AjustePotencia | null = null;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (ajustes[m].ate < t) {
      melhor = ajustes[m];
      lo = m + 1;
    } else hi = m - 1;
  }
  return melhor;
}

/** O resíduo no quantil `p` (0 a 1), por interpolação entre vizinhos. */
function quantil(ordenados: Float64Array, p: number): number {
  const pos = Math.min(Math.max(p, 0), 1) * (ordenados.length - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < ordenados.length ? ordenados[i] * (1 - f) + ordenados[i + 1] * f : ordenados[i];
}

/** O preço da linha do percentil `p` no dia `t`, pelo ajuste da véspera. Nulo antes do primeiro ajuste. */
export function precoDoPercentil(ajustes: AjustePotencia[], t: number, p: number): number | null {
  const aj = ajusteDoDia(ajustes, t);
  if (!aj) return null;
  return 10 ** (aj.a + aj.b * idadeLog(t) + quantil(aj.residuos, p));
}

/** O percentil (0 a 1) do preço `preco` no dia `t` entre os resíduos até a véspera. Nulo antes do primeiro ajuste. */
export function percentilDoPreco(ajustes: AjustePotencia[], t: number, preco: number): number | null {
  const aj = ajusteDoDia(ajustes, t);
  if (!aj || !(preco > 0)) return null;
  const r = Math.log10(preco) - (aj.a + aj.b * idadeLog(t));
  // Quantos resíduos passados ficam abaixo: busca binária no ordenado.
  let lo = 0;
  let hi = aj.residuos.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (aj.residuos[m] < r) lo = m + 1;
    else hi = m;
  }
  return lo / aj.residuos.length;
}

/**
 * A série para o ajuste: a Blockchair antes da primeira vela da Bitstamp
 * (08/2011), a Bitstamp daí em diante — a reta de 2010 em diante, como a do post
 * começa, e o preço de execução sempre o da corretora.
 */
export function serieParaPotencia(cdd: LinhaCdd[], dias: { t: number; fecho: number }[]): { t: number; fecho: number }[] {
  const inicio = dias[0]?.t ?? Infinity;
  const antes = cdd.filter(([t, , , preco]) => t < inicio && preco > 0).map(([t, , , preco]) => ({ t, fecho: preco }));
  return [...antes, ...dias];
}

/** Um dia lido de um arquivo diário de blocos da Blockchair. */
export interface ResumoDia {
  t: number;
  blocos: number;
  cdd: number;
  vdd: number;
  preco: number;
}

/**
 * Resume o TSV de um dia da Blockchair (já descompactado): soma o `cdd_total`
 * dos blocos e o CDD × preço de cada bloco (`output_total_usd` ÷
 * `output_total`). Lança erro em coluna que falta ou número ilegível — "não
 * consegui" não vira zero.
 */
export function resumirTsvDeBlocos(texto: string, t: number): ResumoDia {
  const linhas = texto.trim().split("\n");
  const cab = linhas[0].split("\t");
  const iCdd = cab.indexOf("cdd_total");
  const iOut = cab.indexOf("output_total");
  const iUsd = cab.indexOf("output_total_usd");
  if (iCdd < 0 || iOut < 0 || iUsd < 0) throw new Error("cabeçalho sem cdd_total/output_total/output_total_usd");
  let cdd = 0;
  let vdd = 0;
  let somaPreco = 0;
  let nPreco = 0;
  for (const l of linhas.slice(1)) {
    const c = l.split("\t");
    const x = Number(c[iCdd]);
    const sat = Number(c[iOut]);
    const usd = Number(c[iUsd]);
    if (!Number.isFinite(x)) throw new Error("cdd ilegível");
    const preco = sat > 0 && Number.isFinite(usd) ? usd / (sat / 1e8) : 0;
    cdd += x;
    vdd += x * preco;
    if (preco > 0) {
      somaPreco += preco;
      nPreco++;
    }
  }
  return { t, blocos: linhas.length - 1, cdd, vdd, preco: nPreco ? somaPreco / nPreco : 0 };
}

/** O endereço do arquivo diário de blocos da Blockchair do dia `t`. */
export function urlDoDia(t: number): string {
  return `https://gz.blockchair.com/bitcoin/blocks/blockchair_bitcoin_blocks_${new Date(t * 1000).toISOString().slice(0, 10).replaceAll("-", "")}.tsv.gz`;
}

/** As capitulações do post, com o centro de cada uma (o dia do fundo). */
export const CAPITULACOES = [
  { nome: "nov/2011", centro: Date.UTC(2011, 10, 18) / 1000, fundoDoCiclo: true },
  { nome: "jan/2015", centro: Date.UTC(2015, 0, 14) / 1000, fundoDoCiclo: true },
  { nome: "dez/2018", centro: Date.UTC(2018, 11, 15) / 1000, fundoDoCiclo: true },
  { nome: "mar/2020", centro: Date.UTC(2020, 2, 13) / 1000, fundoDoCiclo: false },
  { nome: "nov/2022", centro: Date.UTC(2022, 10, 21) / 1000, fundoDoCiclo: true },
  { nome: "dez/2026", centro: Date.UTC(2026, 11, 3) / 1000, fundoDoCiclo: true },
];

export interface LeituraDaCapitulacao {
  nome: string;
  centro: number;
  fundoDoCiclo: boolean;
  /** O fechamento diário mais perto do CVDD na janela, e a distância (fração acima). */
  fecho: { t: number; preco: number; cvdd: number; dist: number } | null;
  /** A mínima diária mais perto do CVDD (negativa: furou). */
  minima: { t: number; preco: number; cvdd: number; dist: number } | null;
  /** O maior volume da Bitstamp como múltiplo dos 30 dias antes. */
  volume: { t: number; multiplo: number; btc: number } | null;
  /** O menor percentil do fechamento na lei de potência ajustada até a véspera. */
  percentil: { t: number; p: number } | null;
}

/**
 * O que o post afirma, refeito com estes dados: em cada capitulação, de 45 dias
 * antes a 15 depois do centro (a janela dos quadros do post), a menor
 * distância do CVDD, o maior volume e o menor percentil.
 */
export function lerCapitulacoes(
  dias: { t: number; baixa: number; fecho: number; volume?: number }[],
  cvdd: Map<number, number>,
  volume: Map<number, number>,
  ajustes: AjustePotencia[] | null,
  capitulacoes = CAPITULACOES,
): LeituraDaCapitulacao[] {
  return capitulacoes.map((c) => {
    const saida: LeituraDaCapitulacao = { ...c, fecho: null, minima: null, volume: null, percentil: null };
    for (const d of dias) {
      if (d.t < c.centro - 45 * DIA || d.t > c.centro + 15 * DIA) continue;
      const cv = cvdd.get(d.t);
      if (cv !== undefined) {
        if (!saida.fecho || d.fecho / cv - 1 < saida.fecho.dist) saida.fecho = { t: d.t, preco: d.fecho, cvdd: cv, dist: d.fecho / cv - 1 };
        if (!saida.minima || d.baixa / cv - 1 < saida.minima.dist) saida.minima = { t: d.t, preco: d.baixa, cvdd: cv, dist: d.baixa / cv - 1 };
      }
      const m = volume.get(d.t);
      if (m !== undefined && (!saida.volume || m > saida.volume.multiplo)) saida.volume = { t: d.t, multiplo: m, btc: d.volume ?? NaN };
      const p = ajustes ? percentilDoPreco(ajustes, d.t, d.fecho) : null;
      if (p !== null && (!saida.percentil || p < saida.percentil.p)) saida.percentil = { t: d.t, p };
    }
    return saida;
  });
}
