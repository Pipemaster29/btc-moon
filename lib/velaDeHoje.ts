/**
 * A busca do fundo AO VIVO: o mesmo motor do ciclo (`simularComVendida`), rodado
 * no navegador sobre os dias fechados MAIS a vela de hoje, que se forma a cada
 * negócio da Bitstamp. Pedido de 04/12: "esse gráfico de busca de fundo poderia
 * ser ao vivo? E o algoritmo fazendo ao vivo?"
 *
 * O motor é causal — cada dia só lê os anteriores e ele mesmo —, então rodá-lo
 * com a vela ainda aberta como último dia dá exatamente o que um trader vê na
 * tela, separado em duas coisas que a página não pode misturar:
 *
 *   - o que VALE: a ordem parada que estava no livro desde o último fechamento
 *     executa dentro da vela quando a máxima chega nela (`Marca.parada`). Se a
 *     máxima de hoje passou do nível, a compra aconteceu, ao preço do nível, e
 *     nenhum fechamento depois a desfaz — é a mesma conta que o servidor fará
 *     quando a vela fechar;
 *   - o que é PROVISÓRIO: tudo que depende do fechamento. A mínima nova anda o
 *     fundo candidato, e a ordem de amanhã (mínima × 1,2) só fica valendo às
 *     00h UTC. Até lá é "se a vela fechasse agora".
 *
 * A fonte é a mesma das velas da regra, a Bitstamp: a vela de hoje sai das
 * velas de hora (`diasDasHoras`) e é atualizada por cima pelos negócios
 * (`comNegocio`). Conferido em 04/12 nos três dias anteriores: a vela diária
 * da Bitstamp é a soma exata das 24 de hora — abertura, máxima, mínima,
 * fechamento e volume, ao centavo. Um negócio da KuCoin (o preço do topo da
 * página) não serve: o par é em USDT, e 0,05% de base basta para a tela dizer
 * que a ordem executou numa vela em que a Bitstamp não chegou lá.
 *
 * Puro e sem `node:`: roda no navegador e nos testes (`npm run testar-ciclo`).
 * Unidades: `t`, `ate` e os tempos em SEGUNDOS UTC; preços em DÓLARES.
 */

import { REGRAS_CICLO, simularComVendida, type DiaBtc, type EntradaZona, type TipoMarca } from "./cicloBtc";
import { montarGraficoCiclo, type GraficoCiclo } from "./graficoCiclo";

const DIA = 86_400;
const HORA = 3_600;

/** Uma vela de hora da Bitstamp, no formato de `lib/bitstamp.ts`. */
export interface VelaHora {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** A vela de hoje, ainda aberta: um dia como os outros e até quando ele foi lido. */
export interface VelaViva extends DiaBtc {
  /** O instante do último preço que entrou nela (o fim da última hora lida, ou o último negócio). */
  ate: number;
}

/**
 * As velas de hora em dias UTC. Um dia só sai se as horas dele estiverem
 * inteiras e em sequência desde as 00h: dia sem a primeira hora teria a
 * abertura e a mínima de parte do dia, e "li metade" não é "a mínima foi esta".
 * O dia que já acabou precisa das 24; o de hoje, das horas até a última lida.
 */
export function diasDasHoras(horas: VelaHora[], agora: number): { fechados: DiaBtc[]; hoje: VelaViva | null } {
  const porDia = new Map<number, VelaHora[]>();
  for (const h of horas) {
    if (![h.time, h.open, h.high, h.low, h.close].every((x) => Number.isFinite(x)) || !(h.low > 0)) continue;
    const d = Math.floor(h.time / DIA) * DIA;
    const lista = porDia.get(d) ?? [];
    lista.push(h);
    porDia.set(d, lista);
  }
  const fechados: DiaBtc[] = [];
  let hoje: VelaViva | null = null;
  const diaDeAgora = Math.floor(agora / DIA) * DIA;
  for (const [d, lista] of [...porDia.entries()].sort((a, b) => a[0] - b[0])) {
    lista.sort((a, b) => a.time - b.time);
    // Em sequência desde as 00h, sem buraco nem hora repetida.
    if (!lista.every((h, k) => h.time === d + k * HORA)) continue;
    const fechado = d + DIA <= agora;
    if (fechado && lista.length !== 24) continue;
    if (!fechado && d !== diaDeAgora) continue;
    let alta = -Infinity;
    let baixa = Infinity;
    let volume = 0;
    for (const h of lista) {
      if (h.high > alta) alta = h.high;
      if (h.low < baixa) baixa = h.low;
      volume += Number.isFinite(h.volume) ? h.volume : 0;
    }
    const dia: DiaBtc = { t: d, abre: lista[0].open, alta, baixa, fecho: lista.at(-1)!.close, volume };
    if (fechado) fechados.push(dia);
    else hoje = { ...dia, ate: Math.min(agora, lista.at(-1)!.time + HORA) };
  }
  return { fechados, hoje };
}

/**
 * A série diária inteira (`/api/candles`, que a Bitstamp entrega com a vela do
 * dia da leitura ainda aberta, e que fica guardada no cache por uma hora ou
 * mais) com os dias recentes lidos pelas horas por cima.
 *
 * A ÚLTIMA vela da série é sempre a do dia em que ela foi lida, e por isso nunca
 * conta como fechada: lida às 23h e servida do cache depois da meia-noite, ela
 * parece o dia inteiro e é só parte dele. O que falta dali até ontem tem de vir
 * das horas, dia por dia. Nulo quando não vem: rodar a regra com um dia
 * faltando, ou com meio dia no lugar de um, é rodar outra regra.
 */
export function juntarDias(serie: DiaBtc[], recentes: DiaBtc[], agora: number): DiaBtc[] | null {
  const ontem = Math.floor(agora / DIA) * DIA - DIA;
  const base = serie.slice(0, -1).filter((d) => d.t + DIA <= agora);
  const ultimo = base.at(-1)?.t;
  if (ultimo === undefined) return null;
  const porT = new Map(base.map((d) => [d.t, d]));
  const lidos = new Set<number>();
  for (const d of recentes) {
    if (d.t + DIA > agora) continue;
    porT.set(d.t, d);
    lidos.add(d.t);
  }
  for (let t = ultimo + DIA; t <= ontem; t += DIA) if (!lidos.has(t)) return null;
  return [...porT.values()].sort((a, b) => a.t - b.t);
}

/**
 * Um negócio entra na vela de hoje: máxima, mínima e, se for o mais novo, o
 * fechamento. Negócio de outro dia, ou preço que não é preço, fica fora — o
 * da meia-noite pertence à vela seguinte, que nasce em `comecarDia`.
 */
export function comNegocio(v: VelaViva, preco: number, t: number): VelaViva {
  if (!Number.isFinite(preco) || !(preco > 0) || !Number.isFinite(t) || t < v.t || t >= v.t + DIA) return v;
  return {
    ...v,
    alta: Math.max(v.alta, preco),
    baixa: Math.min(v.baixa, preco),
    fecho: t >= v.ate ? preco : v.fecho,
    ate: Math.max(v.ate, t),
  };
}

/**
 * A vela de hoje lida pelas horas (`a`, a consulta) com a que os negócios
 * vinham formando (`b`): as duas são negócios de verdade do mesmo dia, então a
 * máxima é a maior e a mínima a menor das duas; a abertura é a das horas, que
 * viu as 00h; o fechamento, o mais recente.
 */
export function fundirVelas(a: VelaViva, b: VelaViva | null): VelaViva {
  if (!b || b.t !== a.t) return a;
  const maisNova = b.ate > a.ate ? b : a;
  return { ...a, alta: Math.max(a.alta, b.alta), baixa: Math.min(a.baixa, b.baixa), fecho: maisNova.fecho, ate: maisNova.ate };
}

/** O financiamento diário gravado (`data/btc-financiamento-diario.json`) como a função que o motor pede — a mesma conta da página. */
export function taxaDoArquivo(f: { antes: number; dias: [number, number][] } | null): (t: number) => number {
  if (!f) return () => 0;
  const mapa = new Map(f.dias);
  const inicio = (f.dias[0]?.[0] ?? Infinity) + DIA;
  return (t) => (t < inicio ? f.antes : mapa.get(Math.floor(t / DIA) * DIA) ?? 0);
}

/** O que a regra está fazendo na vela de hoje, separado entre o que vale e o que é provisório. */
export interface LeituraAoVivo {
  vela: VelaViva;
  /** O que a regra procurava ao abrir o dia. */
  procura: "fundo" | "topo";
  /** A ordem parada que estava no livro para hoje, armada no último fechamento; nula sem ela. */
  ordemDeHoje: { tipo: "compra" | "venda"; nivel: number } | null;
  /** A ordem que EXECUTOU dentro da vela de hoje — vale, e o fechamento não a desfaz. */
  executou: { tipo: TipoMarca; preco: number; nivel: number } | null;
  /** O extremo candidato antes de hoje e depois do que a vela já fez. */
  candidatoOntem: { t: number; preco: number } | null;
  candidatoAgora: { t: number; preco: number } | null;
  /** PROVISÓRIO: o que o fechamento decidiria se a vela fechasse agora (sai na abertura de amanhã). */
  seFecharAgora: { tipo: TipoMarca; fecho: number } | null;
  /** PROVISÓRIO: a ordem parada que ficaria no livro para amanhã se a vela fechasse agora. */
  ordemDeAmanha: number | null;
  /** A vendida aberta (depois do que a vela de hoje fez). */
  vendida: { de: number; entrada: number } | null;
}

/**
 * O motor com a vela de hoje. Devolve o gráfico inteiro, igual ao que o
 * servidor monta, e a leitura de hoje. `fechados` termina ontem; `hoje` é a
 * vela aberta. Sem `hoje`, nulo: não há o que ler ao vivo.
 */
export function cicloAoVivo(
  fechados: DiaBtc[],
  hoje: VelaViva | null,
  taxa: (t: number) => number,
  zona: EntradaZona[][] = [],
  cvdd?: Map<number, number>,
  regras = REGRAS_CICLO,
  /** O topo de onde a regra parte; só os testes mudam (o padrão é o de `simularAdaptativo`). */
  semente?: { t: number; preco: number },
): { grafico: GraficoCiclo; leitura: LeituraAoVivo } | null {
  if (!hoje || fechados.at(-1)?.t !== hoje.t - DIA) return null;
  const dias: DiaBtc[] = [...fechados, { t: hoje.t, abre: hoje.abre, alta: hoje.alta, baixa: hoje.baixa, fecho: hoje.fecho, volume: hoje.volume }];
  const r = simularComVendida(dias, regras, undefined, taxa, semente);
  const linha = r.base.dias ?? [];
  const lHoje = linha.at(-1);
  const lOntem = linha.at(-2);
  if (!lHoje || lHoje.t !== hoje.t) return null;
  const e = r.base.estado;
  const marcaHoje = r.base.marcas.find((m) => m.t === hoje.t && m.parada);
  const procura = lHoje.procura ?? e.procurando;
  // O nível de hoje é ordem no livro só na compra parada (`naVela`); a venda espera o fechamento.
  const ordemDeHoje =
    procura === "fundo" && regras.naVela && lHoje.nivel != null && Number.isFinite(lHoje.nivel) ? { tipo: "compra" as const, nivel: lHoje.nivel } : null;
  const aberta = r.pernas.find((p) => p.ate === null);
  const leitura: LeituraAoVivo = {
    vela: hoje,
    procura,
    ordemDeHoje,
    executou: marcaHoje ? { tipo: marcaHoje.tipo, preco: marcaHoje.preco, nivel: marcaHoje.motivo?.nivel ?? NaN } : null,
    candidatoOntem: lOntem?.ref != null && lOntem.procura === procura ? candidatoDe(linha, linha.length - 2, procura) : null,
    candidatoAgora: marcaHoje ? null : e.candidato,
    seFecharAgora: e.pendente && e.pendente.decidida === hoje.t ? { tipo: e.pendente.tipo, fecho: e.pendente.precoDecisao } : null,
    ordemDeAmanha: e.parada?.nivel ?? null,
    vendida: aberta ? { de: aberta.de, entrada: aberta.entrada } : null,
  };
  const grafico = montarGraficoCiclo(dias, r, zona, regras, cvdd, { t: hoje.t, ate: hoje.ate });
  return { grafico, leitura };
}

/** O candidato que valia no fim do dia `i`: o `ref` dele e o dia em que esse extremo aconteceu (o último dia com aquele preço na busca). */
function candidatoDe(linha: NonNullable<ReturnType<typeof simularComVendida>["base"]["dias"]>, i: number, procura: "fundo" | "topo"): { t: number; preco: number } | null {
  const ref = linha[i]?.ref;
  if (ref == null) return null;
  // O extremo é o primeiro dia da sequência em que o `ref` passou a valer este preço.
  let k = i;
  while (k > 0 && linha[k - 1].ref === ref && linha[k - 1].procura === procura) k--;
  return { t: linha[k].t, preco: ref };
}
