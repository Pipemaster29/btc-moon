/**
 * A medição da carteira alavancada (`lib/alavancado.ts`) → data/alavancado-medicao.json.
 *
 * 1. As velas: a Bitstamp desde 2011 (o regime e o trecho antes do perpétuo) e
 *    o perpétuo BTCUSDT da Binance (`data/btc-perpetuo-diario.json`, refeito
 *    por `npm run baixar-perpetuo-btc`).
 * 2. O regime do ciclo com as datas APRENDIDAS com o passado
 *    (`RegrasCiclo.datasPeloPassado`), a EMA 200 e o "sempre".
 * 3. A grade inteira (`gradeDeRegras`), cada uma como conta própria desde
 *    01/01/2014, com US$ 10 mil e US$ 1 mil por mês.
 * 4. Os robôs: a cada 1º de janeiro, as 5 que mais renderam até a véspera,
 *    em 5 subcontas (`faixasDaCesta`). Dois, os dois decididos ANTES de medir:
 *    o do pedido (lucro máximo sem liquidar) e o com freio (só regras que
 *    nunca caíram mais de 50% no que já tinha acontecido).
 * 5. Seis datas de início (2017 a 2022), os ataques (custo e financiamento em
 *    dobro, janela de 4 anos, cesta de 3 e de 8), e as réguas: comprar à vista
 *    todo mês, o 3x de quem faz DCA, e as melhores escolhidas DEPOIS de ver.
 *
 * Uso: `npm run medir-alavancado`. Gravado à mão, fica no `main`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { getCandles } from "../lib/bitstamp";
import { DATAS_ANTES_DE_2013, diasDasVelas, REGRAS_CICLO, simularAdaptativo } from "../lib/cicloBtc";
import * as A from "../lib/alavancado";

const DIA = 86_400;
const T0 = Date.UTC(2014, 0, 1) / 1000;
const ANOS = [2017, 2018, 2019, 2020, 2021, 2022];
const K = 5;
const TETO = 0.5;

const bit = diasDasVelas(await getCandles("1d"));
const perpArq = JSON.parse(readFileSync("data/btc-perpetuo-diario.json", "utf8"));
const perp: A.LinhaPerpetuo[] = perpArq.dias;
const { serie, modelo } = A.montarSerie(bit, perp, T0);
const fim = serie.at(-1)!.t;
const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const usd = (x: number) => `US$ ${Math.round(x).toLocaleString("pt-BR")}`;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log(`série: ${serie.length} dias, ${iso(serie[0].t)} a ${iso(fim)}; Bitstamp até ${iso(serie.filter((d) => d.fonte === "bitstamp").at(-1)!.t)}, Binance desde ${iso(serie.find((d) => d.fonte === "binance")!.t)}`);

const cicloPassado = simularAdaptativo(bit, { ...REGRAS_CICLO, datasPeloPassado: DATAS_ANTES_DE_2013 });
const cicloHoje = simularAdaptativo(bit, REGRAS_CICLO);
console.log(`ciclo à vista desde 30/11/2013: datas pelo passado ${usd(cicloPassado.final)}, datas de hoje ${usd(cicloHoje.final)}`);
const regimes = { ciclo: A.regimeDoCiclo(serie, cicloPassado), media: A.regimeDaMedia(serie, bit), sempre: A.regimeSempre(serie) };
const regimesHoje = { ...regimes, ciclo: A.regimeDoCiclo(serie, cicloHoje) };

const grade = A.gradeDeRegras();
type Cand = { regras: A.Regras3x; resultado: A.ResultadoConta };
const rodarGrade = (custos = A.CUSTOS, reg = regimes): Cand[] => grade.map((regras) => ({ regras, resultado: A.simularConta(serie, reg, () => regras, { inicio: T0, custos }) }));
const cand = rodarGrade();
console.log(`grade: ${grade.length} regras; liquidadas alguma vez desde 2014: ${cand.filter((c) => c.resultado.liquidacoes > 0).length}`);

function ficha(r: Pick<A.ResultadoConta, "curva" | "operacoes">) {
  const f = A.fichaDe(r);
  return { ...f, emDinheiro: A.quedaEmDinheiro(r.curva) };
}

interface Robo {
  id: "pedido" | "freio";
  k: number;
  teto?: number;
}
const ROBOS: Robo[] = [
  { id: "pedido", k: K },
  { id: "freio", k: K, teto: TETO },
];

function rodarRobo(c: Cand[], robo: Robo, inicio: number, custos = A.CUSTOS, janelaAnos?: number) {
  const escolhas = A.escolherPeloPassado(c, inicio, fim, { desde: T0, topo: Math.max(robo.k, 5), tetoQueda: robo.teto, janelaAnos });
  const faixas = A.faixasDaCesta(escolhas, robo.k);
  return { escolhas, faixas, ...A.rodarCesta(serie, regimes, faixas, { inicio, custos }) };
}

/** O mais perto da liquidação entre as subcontas. */
function pertoDe(partes: A.ResultadoConta[]) {
  let pior: ReturnType<typeof A.pertoDaLiquidacao> = null;
  for (const p of partes) {
    const x = A.pertoDaLiquidacao(p.curva);
    if (x && (!pior || x.distancia < pior.distancia)) pior = x;
  }
  return pior;
}
const arred = (x: number) => Math.round(x);

// As réguas de cada início.
const INGENUO: A.Regras3x = { regime: "sempre", alavancagem: 3, modo: "aporte", entrada: "mercado", corte: null, baixa: "caixa" };
const porInicio = ANOS.map((ano) => {
  const inicio = Date.UTC(ano, 0, 1) / 1000;
  const robos = Object.fromEntries(
    ROBOS.map((r) => {
      const x = rodarRobo(cand, r, inicio);
      return [r.id, { ...ficha(x.soma), pago: { financiamento: arred(x.soma.pago.financiamento), taxas: arred(x.soma.pago.taxas) }, perto: pertoDe(x.partes) }];
    }),
  );
  const dca = ficha({ curva: A.dcaAVista(serie, inicio), operacoes: [] });
  const ing = A.simularConta(serie, regimes, () => INGENUO, { inicio });
  const depois = grade.map((regras) => ({ regras, f: A.fichaDe(A.simularConta(serie, regimes, () => regras, { inicio })) })).sort((a, b) => b.f.final - a.f.final)[0];
  const hoje = grade
    .filter((r) => r.regime === "ciclo")
    .map((regras) => ({ regras, f: A.fichaDe(A.simularConta(serie, regimesHoje, () => regras, { inicio })) }))
    .sort((a, b) => b.f.final - a.f.final)[0];
  console.log(
    `\n${ano}: pedido ${usd(robos.pedido.final)} (cota ${pct(robos.pedido.cagr)}/ano, queda ${pct(robos.pedido.queda)}), freio ${usd(robos.freio.final)} (${pct(robos.freio.cagr)}, ${pct(robos.freio.queda)}), à vista ${usd(dca.final)} (${pct(dca.cagr)}, ${pct(dca.queda)})`,
  );
  console.log(`      3x de DCA ${usd(ing.final)}, liquidado ${ing.liquidacoes}x; a melhor escolhida depois de ver ${usd(depois.f.final)} (${A.nomeDasRegras(depois.regras)}); com as datas de hoje ${usd(hoje.f.final)}`);
  return {
    ano,
    inicio,
    aportado: dca.aportado,
    robos,
    dca,
    ingenuo: { ...ficha(ing), datas: ing.operacoes.filter((o) => o.tipo === "liquidada").map((o) => o.t), pago: { financiamento: arred(ing.pago.financiamento), taxas: arred(ing.pago.taxas) } },
    melhorDepois: { nome: A.nomeDasRegras(depois.regras), final: depois.f.final, queda: depois.f.queda, liquidacoes: depois.f.liquidacoes },
    melhorDatasDeHoje: { nome: A.nomeDasRegras(hoje.regras), final: hoje.f.final, queda: hoje.f.queda },
  };
});

// O 3x de quem faz DCA, em todas as variações do "sempre 3x", desde 2017.
const I17 = Date.UTC(2017, 0, 1) / 1000;
const sempre3x = grade
  .filter((r) => r.regime === "sempre" && r.alavancagem === 3)
  .map((regras) => {
    const r = A.simularConta(serie, regimes, () => regras, { inicio: I17 });
    return {
      nome: A.nomeDasRegras(regras),
      regras,
      final: r.final,
      liquidacoes: r.liquidacoes,
      datas: r.operacoes.filter((o) => o.tipo === "liquidada").map((o) => o.t),
      cortes: r.operacoes.filter((o) => o.tipo === "corte").length,
      financiamento: arred(r.pago.financiamento),
    };
  });
console.log("\no 3x sempre comprado, desde 2017:");
for (const s of sempre3x) console.log(`  ${s.nome.padEnd(58)} ${usd(s.final).padStart(16)}  financiamento ${usd(s.financiamento).padStart(12)}  liquidado ${s.liquidacoes}x ${s.datas.map(iso).join(" ")}`);

// O 3x de DCA entre uma liquidação e a seguinte, na MESMA conta: o que entrou e o que o financiamento levou.
const ING = A.simularConta(serie, regimes, () => INGENUO, { inicio: I17 });
const taxaDoDia = new Map(serie.map((d) => [d.t, d.financiamento]));
const cortesDoIngenuo = [I17 - DIA, ...ING.operacoes.filter((o) => o.tipo === "liquidada").map((o) => o.t), fim];
const depoisDeCada = cortesDoIngenuo.slice(1).map((ate, i) => {
  const de = cortesDoIngenuo[i] + DIA;
  const trecho = ING.curva.filter((p) => p.t >= de && p.t <= ate);
  let fin = 0;
  // O nocional com sinal do fechamento de cada dia vezes a taxa dele: é o que `simularConta` cobra.
  for (const p of trecho) fin += p.nocional * p.lado * (taxaDoDia.get(p.t) ?? 0);
  const liquidada = ate !== fim || ING.operacoes.some((o) => o.tipo === "liquidada" && o.t === ate);
  return { de, ate, aportado: trecho.reduce((s, p) => s + p.aporte, 0), financiamento: arred(fin), liquidada, pico: arred(trecho.reduce((m, p) => Math.max(m, p.patrimonio), 0)) };
}).filter((x) => x.liquidada || x.pico > 0);
for (const x of depoisDeCada) console.log(`  ${iso(x.de)} a ${iso(x.ate)}: entraram ${usd(x.aportado)}, financiamento pago ${usd(x.financiamento)}, o patrimônio chegou a ${usd(x.pico)}${x.liquidada ? ", e liquidou" : ""}`);

// Os ataques, no início de 2017.
const dobro: A.Custos = { ...A.CUSTOS, taxaMercado: A.CUSTOS.taxaMercado * 2, taxaLimitada: A.CUSTOS.taxaLimitada * 2, escorregadaMercado: A.CUSTOS.escorregadaMercado * 2, escorregadaParada: A.CUSTOS.escorregadaParada * 2, impacto: A.CUSTOS.impacto * 2, toqueLimitada: A.CUSTOS.toqueLimitada * 2 };
const financiamentoDobro: A.Custos = { ...A.CUSTOS, financiamento: 2 };
const candDobro = rodarGrade(dobro);
const candFin = rodarGrade(financiamentoDobro);
const ataques = [
  { nome: "publicado", f: (r: Robo) => rodarRobo(cand, r, I17).soma },
  { nome: "custo de ordem em dobro", f: (r: Robo) => rodarRobo(candDobro, r, I17, dobro).soma },
  { nome: "financiamento em dobro", f: (r: Robo) => rodarRobo(candFin, r, I17, financiamentoDobro).soma },
  { nome: "escolhe pelos últimos 4 anos", f: (r: Robo) => rodarRobo(cand, r, I17, A.CUSTOS, 4).soma },
  { nome: "cesta de 3", f: (r: Robo) => rodarRobo(cand, { ...r, k: 3 }, I17).soma },
  { nome: "cesta de 8", f: (r: Robo) => rodarRobo(cand, { ...r, k: 8 }, I17).soma },
  { nome: "uma regra só (cesta de 1)", f: (r: Robo) => rodarRobo(cand, { ...r, k: 1 }, I17).soma },
].map((a) => {
  const linha = { nome: a.nome, pedido: A.fichaDe(a.f(ROBOS[0])), freio: A.fichaDe(a.f(ROBOS[1])) };
  console.log(`  ataque ${a.nome.padEnd(30)} pedido ${usd(linha.pedido.final).padStart(14)} (liq ${linha.pedido.liquidacoes}, queda ${pct(linha.pedido.queda)})  freio ${usd(linha.freio.final).padStart(14)} (queda ${pct(linha.freio.queda)})`);
  return linha;
});
const tetos = [0.4, 0.6, 0.75].map((teto) => {
  const f = A.fichaDe(rodarRobo(cand, { id: "freio", k: K, teto }, I17).soma);
  console.log(`  teto de queda ${pct(teto)}: ${usd(f.final)} (queda ${pct(f.queda)})`);
  return { teto, ficha: f };
});

// Os robôs publicados, de 2017 em diante: as escolhas de cada ano e o estado de agora.
const publicados = ROBOS.map((robo) => {
  const r = rodarRobo(cand, robo, I17);
  const alavancagens = r.escolhas.map((e) => ({ desde: e.desde, media: e.ranking.slice(0, robo.k).reduce((s, x) => s + x.regras.alavancagem, 0) / Math.min(robo.k, e.ranking.length) }));
  console.log(`\n${robo.id}: ${usd(r.soma.curva.at(-1)!.patrimonio)} hoje; alavancagem média escolhida por ano: ${alavancagens.map((a) => `${iso(a.desde).slice(0, 4)} ${a.media.toFixed(2)}x`).join(", ")}`);
  for (const p of r.partes) console.log(`  subconta: ${A.nomeDasRegras(p.estado.regras)} — ${usd(p.estado.patrimonio)}, ${p.estado.nocional > 0 ? `${p.estado.alavancagem.toFixed(2)}x` : "sem posição"}; amanhã: ${p.amanha.noLivro.map((o) => `${o.tipo} ${usd(o.preco)}`).join(", ") || "nada no livro"}`);
  return {
    id: robo.id,
    k: robo.k,
    teto: robo.teto ?? null,
    faixas: r.faixas.map((f) => f.map((e) => ({ desde: e.desde, regras: e.regras }))),
    perto: pertoDe(r.partes),
    escolhas: r.escolhas.map((e) => ({ desde: e.desde, ranking: e.ranking.slice(0, Math.max(robo.k, 5)).map((x) => ({ nome: A.nomeDasRegras(x.regras), regras: x.regras, cagr: x.cagr, queda: x.queda })) })),
  };
});

writeFileSync(
  "data/alavancado-medicao.json",
  JSON.stringify({
    geradoEm: new Date().toISOString(),
    ate: fim,
    fontes: {
      bitstampAte: serie.filter((d) => d.fonte === "bitstamp").at(-1)!.t,
      binanceDesde: serie.find((d) => d.fonte === "binance")!.t,
      marcacaoDesde: perp.find((l) => l[5] !== null)?.[0] ?? null,
      perpetuoGeradoEm: perpArq.geradoEm,
    },
    modelo: { cortes: modelo.cortes, medias: modelo.medias },
    capital: A.CAPITAL_3X,
    aporte: A.APORTE_3X,
    custos: A.CUSTOS,
    desde: T0,
    k: K,
    teto: TETO,
    grade: { regras: grade.length, liquidadas: cand.filter((c) => c.resultado.liquidacoes > 0).length },
    ciclo: { pelosPassado: cicloPassado.final, datasDeHoje: cicloHoje.final },
    porInicio,
    sempre3x,
    depoisDeCada,
    ataques,
    tetos,
    publicados,
  }),
);
console.log("\ngravado data/alavancado-medicao.json");
