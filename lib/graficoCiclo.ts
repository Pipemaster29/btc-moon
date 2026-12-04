/**
 * O que os gráficos do ciclo desenham (`components/GraficoCiclo.tsx`), montado
 * a partir da MESMA simulação que decide (`simularComVendida`): o preço desde a
 * semente, as faixas em que a carteira esteve comprada ou vendida, cada
 * operação numerada com o motivo que a regra gravou, e um quadro de zoom por
 * grupo de operações — com a menor mínima (ou a maior máxima) que a regra
 * acompanhava e o nível que a disparava, dia a dia.
 *
 * A tela não refaz a regra: tudo que ela mostra como "por quê" veio do motor
 * (`Marca.motivo`, `Resultado.dias[].ref` e `.nivel`). Se um dia a regra mudar,
 * o desenho muda junto. Pedido de 04/12: "sou uma pessoa mais visual [...]
 * quando ele comprou, quando ele vendeu, quando comprou de novo com o porquê".
 *
 * Puro e sem `node:`. Unidades: `t`, `de`, `ate`, SEGUNDOS; preços em DÓLARES.
 */
import { emaDiaria, REGRAS_CICLO, type DiaBtc, type EntradaZona, type GatilhoZona, type Marca, type MotivoMarca, type PernaVendida, type Resultado, type TipoMarca } from "./cicloBtc";

const DIA = 86_400;
/** Seis algarismos bastam para desenhar e para o texto (US$ 108.307, US$ 183,52): o quadro viaja até o navegador. */
const arred = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(6)) : v);
const arredOuNulo = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? null : arred(v));

/** Um ponto do gráfico geral: o fechamento e a EMA 200. */
export interface PontoGeral {
  t: number;
  c: number;
  e: number | null;
}

/** Um trecho em que a carteira esteve comprada (1) ou vendida 1x (−1). */
export interface Faixa {
  de: number;
  /** O último dia DENTRO da faixa. */
  ate: number;
  pos: 1 | -1;
}

export interface OperacaoGrafico {
  /** O número que a operação tem nos dois gráficos e no texto, a partir de 1. */
  n: number;
  t: number;
  decidida: number;
  tipo: TipoMarca;
  preco: number;
  parada: boolean;
  patrimonio: number;
  motivo: MotivoMarca | null;
  /**
   * Onde abriu a busca que achou o extremo desta operação, e de que extremo
   * confirmado se contaram os dias (`desde`, nulo quando a busca recomeçou num
   * extremo falso, que não espera data). Nula nos falsos.
   */
  abertura: { t: number; procura: "fundo" | "topo"; desde: number | null } | null;
  /** A operação seguinte, a que desfaz esta (nula na última). */
  seguinte: { n: number; t: number; preco: number } | null;
  /** A vendida que esta operação abriu (venda) ou fechou (compra), com o resultado dela. */
  vendida: { de: number; ate: number | null; entrada: number; saida: number; retorno: number; liquidada: boolean } | null;
}

/** Um dia dentro de um quadro de zoom, com o que a regra acompanhava nele. */
export interface DiaZoom {
  t: number;
  a: number;
  h: number;
  l: number;
  c: number;
  e: number | null;
  /** A menor mínima (busca do fundo) ou maior máxima (busca do topo) desde a abertura. */
  ref: number | null;
  /** O nível que disparava a regra no dia. */
  nivel: number | null;
  procura: "fundo" | "topo" | null;
  /** O CVDD no fechamento do dia (`lib/sinaisDoFundo.ts`), nulo sem leitura. */
  cv: number | null;
  /** 1 comprado, −1 vendido, 0 em caixa — o que a carteira segurou no dia. */
  pos: 1 | 0 | -1;
}

/** As entradas da zona dos 364 dias que caíram no mesmo dia, juntas: cada gatilho com o preço em que ele comprou. */
export interface MarcaZona {
  t: number;
  entradas: { gatilho: GatilhoZona; preco: number }[];
}

export interface Quadro {
  /** `op-3` ou `agora`, para as âncoras. */
  id: string;
  /** Os números das operações do quadro (vazio no de agora). */
  ops: number[];
  de: number;
  ate: number;
  dias: DiaZoom[];
  /** As aberturas da busca dentro do quadro (`OperacaoGrafico.abertura`). */
  aberturas: NonNullable<OperacaoGrafico["abertura"]>[];
  zona: MarcaZona[];
}

/** A busca em andamento: o que a regra espera agora, para o quadro do fim. */
export interface AgoraGrafico {
  procura: "fundo" | "topo";
  abre: number;
  candidato: { t: number; preco: number } | null;
  /** A ordem parada no livro para a vela seguinte, se houver. */
  parada: number | null;
  /** O fechamento que confirma, quando a confirmação é por fechamento. */
  gatilho: number | null;
  /** A vendida aberta, se houver. */
  vendida: { de: number; entrada: number } | null;
  ultimoDia: number;
  ultimoFecho: number;
  /**
   * Quando o último dia é a vela de hoje AINDA ABERTA (`lib/velaDeHoje.ts`): o
   * dia dela e até quando ela foi lida. Nulo no gráfico do servidor, que só lê
   * dias fechados. Com ela, `parada` e `gatilho` são os de AMANHÃ se a vela
   * fechasse agora — provisórios.
   */
  aoVivo: { t: number; ate: number } | null;
}

export interface GraficoCiclo {
  geral: PontoGeral[];
  faixas: Faixa[];
  operacoes: OperacaoGrafico[];
  quadros: Quadro[];
  agora: AgoraGrafico;
  diasAteFundo: number;
  diasAteTopo: number;
  subida: number;
  queda: number;
  escorregada: number;
  /** A compra é ordem parada dentro da vela (`RegrasCiclo.naVela`), e não fechamento. */
  naVela: boolean;
}

/** Dias antes e depois das operações que cada quadro mostra. */
const MARGEM_DIAS = 30;
/** Operações a menos que isto uma da outra dividem o quadro: as três de 10/2025 cabem em oito dias. */
const JUNTAR_DIAS = 45;

export function montarGraficoCiclo(
  dias: DiaBtc[],
  r: { base: Resultado; pernas: PernaVendida[] },
  zona: EntradaZona[][] = [],
  regras = REGRAS_CICLO,
  cvdd?: Map<number, number>,
  aoVivo: { t: number; ate: number } | null = null,
): GraficoCiclo {
  const base = r.base;
  const linha = base.dias ?? [];
  const ema = emaDiaria(dias, regras.emaDias);
  const indice = new Map(dias.map((d, i) => [d.t, i]));
  const inicio = linha[0]?.t ?? dias[0]?.t ?? 0;

  // A posição de cada dia: comprado pelo motor; vendido pelas pernas (da abertura de `de` até a de `ate`, exclusive).
  const pos = new Map<number, 1 | 0 | -1>();
  for (const l of linha) pos.set(l.t, l.comprado ? 1 : 0);
  for (const p of r.pernas)
    for (const l of linha) if (l.t >= p.de && (p.ate === null || l.t < p.ate) && !l.comprado) pos.set(l.t, -1);

  const faixas: Faixa[] = [];
  for (const l of linha) {
    const v = pos.get(l.t) ?? 0;
    const ultima = faixas.at(-1);
    if (v === 0) continue;
    if (ultima && ultima.pos === v && l.t - ultima.ate <= DIA * 1.5) ultima.ate = l.t;
    else faixas.push({ de: l.t, ate: l.t, pos: v });
  }

  const marcas: Marca[] = base.marcas;
  const operacoes: OperacaoGrafico[] = marcas.map((m, k) => {
    const seg = marcas[k + 1];
    const compra = m.tipo === "compra" || m.tipo === "topo falso";
    const perna = compra ? r.pernas.find((p) => p.ate === m.t) : r.pernas.find((p) => p.de === m.t);
    return {
      n: k + 1,
      t: m.t,
      decidida: m.decidida,
      tipo: m.tipo,
      preco: m.preco,
      parada: m.parada === true,
      patrimonio: m.patrimonio,
      motivo: m.motivo ?? null,
      abertura: null,
      seguinte: seg ? { n: k + 2, t: seg.t, preco: seg.preco } : null,
      vendida: perna ? { de: perna.de, ate: perna.ate, entrada: perna.entrada, saida: perna.saida, retorno: perna.retorno, liquidada: perna.liquidada } : null,
    };
  });

  // O gráfico geral: uma semana por ponto, mais os dias de operação e o último.
  const diasDeOperacao = new Set(marcas.map((m) => m.t));
  const geral: PontoGeral[] = [];
  let k = 0;
  for (let i = 0; i < dias.length; i++) {
    const d = dias[i];
    if (d.t < inicio || !(d.fecho > 0)) continue;
    if (k++ % 7 === 0 || i === dias.length - 1 || diasDeOperacao.has(d.t)) geral.push({ t: d.t, c: arred(d.fecho), e: arredOuNulo(ema[i]) });
  }

  // As entradas da zona, juntas por dia; "qualquer um dos quatro" repete a do gatilho sozinho, e a repetição sai.
  const porDia = new Map<number, MarcaZona>();
  for (const lista of zona)
    for (const e of lista) {
      const m = porDia.get(e.t) ?? { t: e.t, entradas: [] };
      const preco = arred(e.preco);
      if (!m.entradas.some((x) => x.gatilho === e.gatilho && x.preco === preco)) m.entradas.push({ gatilho: e.gatilho, preco });
      porDia.set(e.t, m);
    }
  const zonaTodas = [...porDia.values()].sort((a, b) => a.t - b.t);

  const linhaPorT = new Map(linha.map((l) => [l.t, l]));
  const quadroDe = (id: string, ops: number[], de: number, ate: number, aberturas: Quadro["aberturas"]): Quadro => {
    const out: DiaZoom[] = [];
    for (const d of dias) {
      if (d.t < de || d.t > ate) continue;
      const i = indice.get(d.t)!;
      const l = linhaPorT.get(d.t);
      out.push({
        t: d.t,
        a: arred(d.abre !== undefined && d.abre > 0 ? d.abre : i > 0 ? dias[i - 1].fecho : d.fecho),
        h: arred(d.alta),
        l: arred(d.baixa),
        c: arred(d.fecho),
        e: arredOuNulo(ema[i]),
        ref: arredOuNulo(l?.ref),
        nivel: arredOuNulo(l?.nivel),
        procura: l?.procura ?? null,
        cv: arredOuNulo(cvdd?.get(d.t)),
        pos: pos.get(d.t) ?? 0,
      });
    }
    return { id, ops, de, ate, dias: out, aberturas: aberturas.filter((a) => a.t >= de && a.t <= ate), zona: zonaTodas.filter((z) => z.t >= de && z.t <= ate) };
  };
  // A abertura da busca que achou cada extremo: a data (extremo anterior + 364 ou 1.064), ou o dia do falso que a recomeçou.
  for (const o of operacoes) {
    const t = o.motivo?.abriu;
    if (t === null || t === undefined) continue;
    const procura = o.tipo === "compra" || o.tipo === "topo falso" ? "fundo" : "topo";
    const falso = operacoes.some((x) => (x.tipo === "topo falso" || x.tipo === "fundo falso") && x.decidida === t);
    o.abertura = { t, procura, desde: falso ? null : t - (procura === "fundo" ? regras.diasAteFundo : regras.diasAteTopo) * DIA + regras.antecedencia * DIA };
  }

  // Os grupos: operações a menos de `JUNTAR_DIAS` uma da outra ficam no mesmo quadro.
  const grupos: OperacaoGrafico[][] = [];
  for (const o of operacoes) {
    const g = grupos.at(-1);
    if (g && o.t - g.at(-1)!.t <= JUNTAR_DIAS * DIA) g.push(o);
    else grupos.push([o]);
  }
  const ultimo = dias.at(-1)!;
  const quadros: Quadro[] = grupos.map((g) => {
    let de = Infinity;
    for (const o of g) {
      const cands = [o.t, o.decidida, o.motivo?.extremo.t ?? o.t, o.motivo?.abriu ?? o.t];
      for (const c of cands) if (c < de) de = c;
    }
    const aberturas = g.flatMap((o) => (o.abertura ? [o.abertura] : []));
    return quadroDe(`op-${g[0].n}`, g.map((o) => o.n), de - MARGEM_DIAS * DIA, Math.min(ultimo.t, g.at(-1)!.t + MARGEM_DIAS * DIA), aberturas);
  });

  const e = base.estado;
  const vendidaAberta = r.pernas.find((p) => p.ate === null);
  const agora: AgoraGrafico = {
    procura: e.procurando,
    abre: e.abre,
    candidato: e.candidato,
    parada: e.parada?.nivel ?? null,
    gatilho: e.gatilho,
    vendida: vendidaAberta ? { de: vendidaAberta.de, entrada: vendidaAberta.entrada } : null,
    ultimoDia: ultimo.t,
    ultimoFecho: ultimo.fecho,
    aoVivo: aoVivo && aoVivo.t === ultimo.t ? aoVivo : null,
  };
  // O quadro de agora: da abertura da busca (ou de 60 dias atrás, se ela ainda não abriu) até o último fechamento.
  const deAgora = Math.min(e.abre, ultimo.t - 60 * DIA) - MARGEM_DIAS * DIA;
  const ultimaOp = operacoes.at(-1);
  if (!ultimaOp || ultimaOp.t < deAgora) quadros.push(quadroDe("agora", [], deAgora, ultimo.t, [{ t: e.abre, procura: e.procurando, desde: e.ancora.t }]));

  return {
    geral,
    faixas,
    operacoes,
    quadros,
    agora,
    diasAteFundo: regras.diasAteFundo,
    diasAteTopo: regras.diasAteTopo,
    subida: regras.subidaConfirma,
    queda: regras.quedaConfirma,
    escorregada: regras.escorregada ?? 0,
    naVela: regras.naVela === true,
  };
}
