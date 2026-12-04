/**
 * O padrão dos 1.064 / 364 dias funciona? (`lib/cicloBtc.ts`)
 *
 * Roda a versão que se corrige pelo preço, o calendário literal do post e o
 * "comprar e segurar", todos com US$ 10.000 na semente (30/11/2013), sobre os
 * fechamentos diários da Bitstamp. Depois roda a GRADE das peças que a regra
 * tem — antecedência da busca e os dois gatilhos —, para se ver onde a
 * publicada cai entre as variações e se o resultado é de uma escolha ou de um
 * platô.
 *
 * Grava `data/ciclo-medicao.json`, que a aba Bitcoin lê. Fica no `main`,
 * gerado à mão.
 *
 * Rode com: npm run medir-ciclo
 */
import { readFileSync, writeFileSync } from "node:fs";
import { ajustesDePotencia, cvddDiario, lerCapitulacoes, multiploDeVolume, precoDoPercentil, serieParaPotencia, type LinhaCdd } from "../lib/sinaisDoFundo";
import { getCandles } from "../lib/bitstamp";
import { baixarMedo } from "./baixar-medo.mjs";
import {
  CAPITAL_INICIAL,
  REGRAS_CICLO,
  SEMENTE,
  diasDasVelas,
  pernas,
  quedaMaxima,
  simularAdaptativo,
  simularCalendario,
  simularMedia,
  simularComVendida,
  simularExposicao,
  agendaDasDatas,
  financiamentoDiario,
  REGRAS_VENDIDA,
  type RegrasVendida,
  simularSegurar,
  type RegrasCiclo,
  agendaDaPublicada,
  simularZona,
  ZONAS_DO_FUNDO,
  type FontesZona,
  type RegrasZona,
} from "../lib/cicloBtc";

const dias = diasDasVelas(await getCandles("1d"));
const data = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const usd = (v: number) => `US$ ${Math.round(v).toLocaleString("pt-BR")}`;
const pct = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

console.log(`\n${dias.length} dias da Bitstamp, ${data(dias[0].t)} a ${data(dias.at(-1)!.t)}; semente ${data(SEMENTE.t)}`);

const adapt = simularAdaptativo(dias);
const cal = simularCalendario(dias);
const segurar = simularSegurar(dias);
const finalSegurar = segurar.at(-1)!.patrimonio;

console.log("\nos extremos que a regra confirmou");
for (const e of adapt.extremos) {
  console.log(
    `  ${e.tipo.padEnd(5)} ${data(e.t)} ${usd(e.preco).padStart(12)}  ${String(e.dias).padStart(5)} d  (calendário: ${data(e.previsto)})  confirmado ${data(e.confirmadoEm)}`,
  );
}
console.log("\nas operações da versão que se corrige");
for (const m of adapt.marcas) console.log(`  ${data(m.t)} ${m.tipo.padEnd(11)} ${usd(m.preco).padStart(12)}  patrimônio ${usd(m.patrimonio)}`);
console.log("\nas operações do calendário");
for (const m of cal.marcas) console.log(`  ${data(m.t)} ${m.tipo.padEnd(11)} ${usd(m.preco).padStart(12)}  patrimônio ${usd(m.patrimonio)}`);

const linha = (nome: string, final: number, q: number) =>
  console.log(`  ${nome.padEnd(22)} ${usd(final).padStart(16)}  ${(final / CAPITAL_INICIAL).toFixed(1).padStart(6)}x  queda máx ${pct(q)}`);
console.log("\nUS$ 10.000 em 30/11/2013");
linha("se corrige pelo preço", adapt.final, quedaMaxima(adapt.curva));
linha("calendário do post", cal.final, quedaMaxima(cal.curva));
linha("comprar e segurar", finalSegurar, quedaMaxima(segurar));

// O estado agora.
const e = adapt.estado;
console.log(
  `\nhoje: procurando ${e.procurando}, ${e.comprado ? "comprado" : "em caixa"}; âncora ${e.ancora.tipo} ${data(e.ancora.t)} a ${usd(e.ancora.preco)}; ` +
    `busca abre ${data(e.abre)}; candidato ${e.candidato ? `${data(e.candidato.t)} a ${usd(e.candidato.preco)}` : "—"}; gatilho ${e.gatilho ? usd(e.gatilho) : "—"}; depois ${data(e.depois)}`,
);

// A grade: 4 antecedências × 4 subidas × 4 quedas = 64 variações, com a venda
// e a média da publicada (o −20% da grade é o da queda; a EMA vale junto).
const ANTECEDENCIAS = [0, 30, 60, 90];
const SUBIDAS = [0.1, 0.2, 0.3, 0.5];
const QUEDAS = [0.1, 0.2, 0.3, 0.5];
const grade: { antecedencia: number; subida: number; queda: number; final: number; queda_max: number; batesegurar: boolean; publicada: boolean }[] = [];
for (const antecedencia of ANTECEDENCIAS)
  for (const subida of SUBIDAS)
    for (const queda of QUEDAS) {
      const r: RegrasCiclo = { ...REGRAS_CICLO, antecedencia, subidaConfirma: subida, quedaConfirma: queda };
      const s = simularAdaptativo(dias, r);
      grade.push({
        antecedencia,
        subida,
        queda,
        final: s.final,
        queda_max: quedaMaxima(s.curva),
        batesegurar: s.final > finalSegurar,
        publicada: antecedencia === REGRAS_CICLO.antecedencia && subida === REGRAS_CICLO.subidaConfirma && queda === REGRAS_CICLO.quedaConfirma,
      });
    }
const ordenada = [...grade].sort((a, b) => b.final - a.final);
const posicao = ordenada.findIndex((g) => g.publicada) + 1;
const finais = grade.map((g) => g.final).sort((a, b) => a - b);
const mediana = finais[Math.floor(finais.length / 2)];
const bate = grade.filter((g) => g.batesegurar).length;
console.log(
  `\na grade: ${grade.length} variações; a publicada é a ${posicao}ª; mediana ${usd(mediana)}; pior ${usd(finais[0])}; melhor ${usd(finais.at(-1)!)}; ${bate} batem o segurar`,
);
console.log("  antecedência × (subida, queda) — o patrimônio final em milhares");
for (const a of ANTECEDENCIAS) {
  const cel = grade.filter((g) => g.antecedencia === a).map((g) => `${(g.final / 1000).toFixed(0)}${g.publicada ? "*" : ""}`.padStart(7));
  console.log(`  ${String(a).padStart(3)} d  ${cel.join("")}`);
}

// As médias (pedido de 24/11, tarde: "pega a EMA de 200, candle, variação %").
// Cada linha com as duas metades, cortadas em 01/01/2020, contra o segurar.
const CORTE = Date.UTC(2020, 0, 1) / 1000;
function metades(curva: { t: number; patrimonio: number }[]): [number, number] {
  const i = curva.findIndex((p) => p.t >= CORTE);
  return [curva[i].patrimonio / curva[0].patrimonio, curva.at(-1)!.patrimonio / curva[i].patrimonio];
}
const medias: { nome: string; final: number; queda: number; operacoes: number; antes2020: number; desde2020: number; publicada: boolean }[] = [];
const linhaMedia = (nome: string, curva: { t: number; patrimonio: number }[], operacoes: number, publicada = false) => {
  const [a, b] = metades(curva);
  medias.push({ nome, final: curva.at(-1)!.patrimonio, queda: quedaMaxima(curva), operacoes, antes2020: a, desde2020: b, publicada });
};
linhaMedia("comprar e segurar", segurar, 1);
for (const n of [50, 100, 200]) {
  const c = simularMedia(dias, n);
  linhaMedia(`EMA ${n} sozinha, sem calendário`, c, c.operacoes ?? 0);
}
const COMBOS: [RegrasCiclo["compra"], RegrasCiclo["venda"], string][] = [
  ["subida", "queda", "compra +20%, venda −20%"],
  ["subida", "media", "compra +20%, venda abaixo da EMA 200"],
  ["subida", "primeiro", "compra +20%, venda −20% ou abaixo da EMA 200"],
  ["media", "media", "compra e venda pela EMA 200"],
  ["media", "primeiro", "compra pela EMA 200, venda −20% ou EMA"],
  ["ambos", "primeiro", "compra +20% e acima da EMA, venda −20% ou EMA"],
];
for (const [compra, venda, nome] of COMBOS) {
  const r = simularAdaptativo(dias, { ...REGRAS_CICLO, compra, venda });
  linhaMedia(`calendário: ${nome}`, r.curva, r.marcas.length, compra === REGRAS_CICLO.compra && venda === REGRAS_CICLO.venda);
}
for (const n of [50, 100, 150, 250, 300]) {
  const r = simularAdaptativo(dias, { ...REGRAS_CICLO, emaDias: n });
  linhaMedia(`calendário: a publicada com EMA ${n}`, r.curva, r.marcas.length);
}
// A capitulação (03/12, "uma queda muito brusca"): a publicada comprando
// também na queda brusca dentro da busca do fundo. Desligada: reprovou.
const capitulacao: { queda: number; janela: number; final: number; antes2020: number; desde2020: number; fundosFalsos: number }[] = [];
for (const janela of [1, 3, 7, 14])
  for (const queda of [0.1, 0.15, 0.2, 0.25]) {
    const r = simularAdaptativo(dias, { ...REGRAS_CICLO, capitulacao: { queda, janela } });
    const [a, b] = metades(r.curva);
    capitulacao.push({ queda, janela, final: r.final, antes2020: a, desde2020: b, fundosFalsos: r.marcas.filter((m) => m.tipo === "fundo falso").length });
  }
{
  const [a, b] = metades(adapt.curva);
  console.log(`\na capitulação (a publicada: ${usd(adapt.final)}, ${a.toFixed(0)}x e ${b.toFixed(1)}x)`);
  for (const c of capitulacao)
    console.log(`  queda ${(c.queda * 100).toFixed(0).padStart(2)}% em ${String(c.janela).padStart(2)} d  ${usd(c.final).padStart(16)}  ${c.antes2020.toFixed(0).padStart(4)}x  ${c.desde2020.toFixed(1).padStart(5)}x  fundos falsos ${c.fundosFalsos}`);
}

console.log("\nas médias (US$ 10 mil em 30/11/2013; metades cortadas em 01/01/2020)");
for (const m of medias)
  console.log(
    `  ${(m.publicada ? "* " : "  ") + m.nome.padEnd(58)} ${usd(m.final).padStart(16)}  ${pct(m.queda).padStart(7)}  ${String(m.operacoes).padStart(4)} ops  ${m.antes2020.toFixed(1).padStart(6)}x  ${m.desde2020.toFixed(1).padStart(5)}x`,
  );

// A VENDIDA (25/11): ganhar na queda, e não só ficar fora dela. O financiamento
// real do BTCUSDT vem da Binance (sem chave), desde 10/09/2019; antes disso não
// havia perpétuo, e o vendido PAGA 0,01% a cada 8 h — o pior caso.
const cobrancas: { t: number; r: number }[] = [];
for (let inicio = Date.UTC(2019, 8, 1), i = 0; i < 30; i++) {
  const res = await fetch(`https://www.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000&startTime=${inicio}`);
  if (!res.ok) throw new Error(`financiamento: a Binance respondeu ${res.status} — sem ele a vendida não é medida`);
  const lote = (await res.json()) as { fundingTime: number; fundingRate: string }[];
  for (const c of lote) cobrancas.push({ t: c.fundingTime, r: Number(c.fundingRate) });
  if (lote.length < 1000) break;
  inicio = lote.at(-1)!.fundingTime + 1;
}
const ANTES_DO_PERPETUO = -0.0003;
const taxa = financiamentoDiario(cobrancas, ANTES_DO_PERPETUO);
const porDia = new Map<number, number>();
for (const c of cobrancas) {
  const dia = Math.floor(c.t / 1000 / 86_400) * 86_400;
  porDia.set(dia, (porDia.get(dia) ?? 0) + c.r);
}
writeFileSync("data/btc-financiamento-diario.json", JSON.stringify({ fonte: "Binance BTCUSDT /fapi/v1/fundingRate", antes: ANTES_DO_PERPETUO, dias: [...porDia].map(([t, r]) => [t, Number(r.toFixed(7))]) }));

const D17 = Date.UTC(2017, 0, 1) / 1000;
const vendidas: { nome: string; final: number; queda17: number; antes2020: number; desde2020: number; pernas: number; positivas: number; piorContra: number; publicada: boolean }[] = [];
const linhaVendida = (nome: string, v: Partial<RegrasVendida>, regras: RegrasCiclo = REGRAS_CICLO) => {
  const r = simularComVendida(dias, regras, { ...REGRAS_VENDIDA, ...v }, taxa);
  const [a, b] = metades(r.curva);
  const publicada = regras === REGRAS_CICLO && Object.entries(v).every(([k, x]) => (REGRAS_VENDIDA as unknown as Record<string, unknown>)[k] === x);
  vendidas.push({
    nome,
    final: r.final,
    queda17: quedaMaxima(r.curva.filter((p) => p.t >= D17)),
    antes2020: a,
    desde2020: b,
    pernas: r.pernas.length,
    positivas: r.pernas.filter((p) => p.retorno > 0).length,
    piorContra: Math.max(0, ...r.pernas.map((p) => p.piorContra)),
    publicada,
  });
  return r;
};
linhaVendida("sem vendida", { alavancagem: 0 });
const publicada = linhaVendida("vendido 1x no urso inteiro", { modo: "urso", alavancagem: 1 });
linhaVendida("vendido 1x, só abaixo da EMA 200", { alavancagem: 1, soAbaixoDaEma: true });
linhaVendida("vendido 2x no urso inteiro", { alavancagem: 2 });
linhaVendida("vendido 3x no urso inteiro", { alavancagem: 3 });
for (const i of [200, 250, 300, 340]) linhaVendida(`vendido 1x só do dia ${i} do urso em diante`, { modo: "capitulacao", inicioDias: i, alavancagem: 1 });
linhaVendida("vendido 1x, com a venda antiga (só −20%)", { alavancagem: 1 }, { ...REGRAS_CICLO, venda: "queda" });
console.log("\na vendida (financiamento real desde 09/2019; antes, o vendido paga 0,01%/8 h)");
for (const v of vendidas)
  console.log(
    `  ${(v.publicada ? "* " : "  ") + v.nome.padEnd(44)} ${usd(v.final).padStart(18)}  queda desde 2017 ${pct(v.queda17).padStart(7)}  ${v.antes2020.toFixed(0).padStart(4)}x ${v.desde2020.toFixed(1).padStart(6)}x  pernas ${v.positivas}/${v.pernas}  pior contra +${(v.piorContra * 100).toFixed(0)}%`,
  );
console.log("  as pernas da publicada:");
for (const p of publicada.pernas)
  console.log(`    ${data(p.de)} → ${p.ate ? data(p.ate) : "aberta"}  ${usd(p.entrada)} → ${usd(p.saida)}  ${pct(p.retorno)}  pior contra +${(p.piorContra * 100).toFixed(0)}%  financiamento ${pct(p.financiamento)}`);

// A vendida na grade: ela melhora QUALQUER variação, ou só a escolhida?
let melhora = 0;
let pernasPos = 0;
let pernasTot = 0;
let piorContraGrade = 0;
const razoes: number[] = [];
for (const antecedencia of ANTECEDENCIAS)
  for (const subida of SUBIDAS)
    for (const queda of QUEDAS) {
      const r: RegrasCiclo = { ...REGRAS_CICLO, antecedencia, subidaConfirma: subida, quedaConfirma: queda };
      const sem = simularAdaptativo(dias, r).final;
      const com = simularComVendida(dias, r, REGRAS_VENDIDA, taxa);
      if (com.final > sem) melhora++;
      razoes.push(com.final / sem);
      for (const p of com.pernas) {
        pernasTot++;
        if (p.retorno > 0) pernasPos++;
        piorContraGrade = Math.max(piorContraGrade, p.piorContra);
      }
    }
razoes.sort((a, b) => a - b);
const vendidaGrade = { melhora, variacoes: razoes.length, pior: razoes[0], mediana: razoes[Math.floor(razoes.length / 2)], melhor: razoes.at(-1)!, pernasPos, pernasTot, piorContra: piorContraGrade };
console.log(
  `  na grade: a vendida 1x melhora ${melhora} de ${razoes.length}; multiplica o final por ${vendidaGrade.pior.toFixed(2)} a ${vendidaGrade.melhor.toFixed(2)} (mediana ${vendidaGrade.mediana.toFixed(2)}); pernas positivas ${pernasPos}/${pernasTot}; pior contra +${(piorContraGrade * 100).toFixed(0)}%`,
);

// AS DATAS FIXAS (25/11): comprar e vender NA DATA, pela média dos ciclos, sem
// esperar o preço confirmar. As médias saem dos extremos reais da Bitstamp, e
// por isso são dentro da amostra: o "deixa-um-fora" prevê cada ciclo com a
// média dos OUTROS, que é o número honesto.
const DESCE = [410, 363, 376]; // topo→fundo: 2013–15, 2017–18, 2021–22 (o de agora, 411+, não fechou)
const SOBE = [1068, 1061, 1050]; // fundo→topo: 2015–17, 2018–21, 2022–25
const media = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const deixaUmFora = (a: number[]) => (i: number) => (i < a.length ? media(a.filter((_, j) => j !== i)) : media(a));
const MEDIA_FUNDO = Math.round(media(DESCE));
const MEDIA_TOPO = Math.round(media(SOBE));
const adaptPub = simularAdaptativo(dias);
// A data conta do último extremo CONFIRMADO pelo preço: é o que dá para saber no dia.
const confirmados = [{ tipo: "topo" as const, t: SEMENTE.t, conhecidoEm: SEMENTE.t }, ...adaptPub.extremos.map((e) => ({ tipo: e.tipo, t: e.t, conhecidoEm: e.confirmadoEm }))];
// A cadeia pura: cada data prevista é a âncora da seguinte, sem olhar preço nunca.
const cadeia = (fundo: number, topo: number) => {
  const a: { tipo: "fundo" | "topo"; t: number; conhecidoEm: number }[] = [{ tipo: "topo", t: SEMENTE.t, conhecidoEm: SEMENTE.t }];
  for (let t = SEMENTE.t, tipo: "fundo" | "topo" = "topo"; t < Date.UTC(2031, 0, 1) / 1000; ) {
    t += (tipo === "topo" ? fundo : topo) * 86_400;
    tipo = tipo === "topo" ? "fundo" : "topo";
    a.push({ tipo, t, conhecidoEm: t });
  }
  return a;
};
const REAIS = [
  ["fundo", "2015-01-14"], ["topo", "2017-12-17"], ["fundo", "2018-12-15"], ["topo", "2021-11-10"], ["fundo", "2022-11-21"], ["topo", "2025-10-06"],
].map(([tipo, d]) => ({ tipo: tipo as "fundo" | "topo", t: Date.parse(d) / 1000 }));
const datas: { nome: string; grupo: string; final: number; queda: number; antes2020: number; desde2020: number; publicada: boolean; liquidada: boolean }[] = [];
const linhaData = (grupo: string, nome: string, r: { curva: { t: number; patrimonio: number }[]; final: number }, publicada = false) => {
  const zerou = r.curva.some((p) => p.patrimonio === 0);
  const [a, b] = zerou ? [0, 0] : metades(r.curva);
  datas.push({ grupo, nome, final: r.final, queda: quedaMaxima(r.curva), antes2020: a, desde2020: b, publicada, liquidada: zerou });
};
for (const vendida of [false, true]) {
  const v = vendida ? ", vendida 1x" : "";
  linhaData("calendário puro desde 2013", `post 1.064/364${v}`, simularExposicao(dias, agendaDasDatas(cadeia(364, 1064), { ateFundo: 364, ateTopo: 1064, faixa: 0, parcelas: 1, vendida }), taxa));
  linhaData("calendário puro desde 2013", `média ${MEDIA_TOPO}/${MEDIA_FUNDO}${v}`, simularExposicao(dias, agendaDasDatas(cadeia(MEDIA_FUNDO, MEDIA_TOPO), { ateFundo: MEDIA_FUNDO, ateTopo: MEDIA_TOPO, faixa: 0, parcelas: 1, vendida }), taxa));
  linhaData("calendário puro desde 2013", `média, 3 parcelas ±40 d${v}`, simularExposicao(dias, agendaDasDatas(cadeia(MEDIA_FUNDO, MEDIA_TOPO), { ateFundo: MEDIA_FUNDO, ateTopo: MEDIA_TOPO, faixa: 40, parcelas: 3, vendida }), taxa));
}
for (const vendida of [false, true]) {
  const v = vendida ? ", vendida 1x" : "";
  for (const [n, f, tp] of [["post 1.064/364", 364, 1064], [`média ${MEDIA_TOPO}/${MEDIA_FUNDO}`, MEDIA_FUNDO, MEDIA_TOPO]] as const) {
    linhaData("contando do extremo confirmado", `${n}${v}`, simularExposicao(dias, agendaDasDatas(confirmados, { ateFundo: f, ateTopo: tp, faixa: 0, parcelas: 1, vendida }), taxa));
    for (const fx of [20, 40]) linhaData("contando do extremo confirmado", `${n}, 3 parcelas ±${fx} d${v}`, simularExposicao(dias, agendaDasDatas(confirmados, { ateFundo: f, ateTopo: tp, faixa: fx, parcelas: 3, vendida }), taxa));
  }
  linhaData("contando do extremo confirmado", `média sem o próprio ciclo (deixa-um-fora)${v}`, simularExposicao(dias, agendaDasDatas(confirmados, { ateFundo: deixaUmFora(DESCE), ateTopo: deixaUmFora(SOBE), faixa: 0, parcelas: 1, vendida }), taxa));
}
linhaData("referência", "a do painel: espera o preço, vendida 1x", publicada, true);
linhaData("referência", "o teto: o dia exato de cada extremo real, sem vendida", simularExposicao(dias, REAIS.map((e) => ({ t: e.t, alvo: e.tipo === "fundo" ? 1 : 0 })), taxa));
linhaData("referência", "o teto: o dia exato de cada extremo real, vendida 1x", simularExposicao(dias, REAIS.map((e) => ({ t: e.t, alvo: e.tipo === "fundo" ? 1 : -1 })), taxa));
// O estado de hoje da melhor variação de datas, para a tela dizer onde ela está.
const datasHoje = simularExposicao(dias, agendaDasDatas(confirmados, { ateFundo: MEDIA_FUNDO, ateTopo: MEDIA_TOPO, faixa: 0, parcelas: 1, vendida: true }), taxa);
console.log(`\nas datas fixas (médias ${MEDIA_TOPO} e ${MEDIA_FUNDO} dias)`);
for (const x of datas)
  console.log(
    `  ${(x.publicada ? "* " : "  ") + (x.grupo + ": " + x.nome).padEnd(84)} ${x.liquidada ? "LIQUIDADA".padStart(18) : usd(x.final).padStart(18)}  ${x.antes2020.toFixed(0).padStart(4)}x ${x.desde2020.toFixed(1).padStart(6)}x`,
  );
console.log("  a média em 1 parcela com vendida, operação a operação:");
for (const o of datasHoje.operacoes) console.log(`    ${data(o.t)}  ${o.alvo > 0 ? "compra" : "vende e vende a descoberto"}  ${usd(o.preco)}`);

// NA VELA (04/12): a compra que confirma o fundo como ordem parada no livro,
// contra a mesma compra decidida no fechamento e feita na abertura seguinte.
// A escorregada é suposição; a tabela mostra o quanto ela pesa.
const execucao = (r: RegrasCiclo) => {
  const v = simularComVendida(dias, r, REGRAS_VENDIDA, taxa);
  return { aVista: v.base.final, comVendida: v.final, compras: v.base.marcas.filter((m) => m.tipo === "compra").map((m) => ({ t: m.t, preco: m.preco, parada: m.parada === true })) };
};
const naVela = {
  fechamento: execucao({ ...REGRAS_CICLO, naVela: false }),
  publicada: execucao(REGRAS_CICLO),
  escorregadas: [0, 0.0025, 0.005, 0.01, 0.02, 0.04].map((e) => ({ escorregada: e, ...execucao({ ...REGRAS_CICLO, escorregada: e }) })),
  grade: [0, 0.005, 0.02].map((e) => {
    const razoes: number[] = [];
    for (const antecedencia of ANTECEDENCIAS)
      for (const subida of SUBIDAS)
        for (const queda of QUEDAS) {
          const r: RegrasCiclo = { ...REGRAS_CICLO, antecedencia, subidaConfirma: subida, quedaConfirma: queda };
          razoes.push(simularAdaptativo(dias, { ...r, escorregada: e }).final / simularAdaptativo(dias, { ...r, naVela: false }).final);
        }
    razoes.sort((a, b) => a - b);
    return { escorregada: e, ganha: razoes.filter((x) => x > 1).length, variacoes: razoes.length, pior: razoes[0], mediana: razoes[Math.floor(razoes.length / 2)], melhor: razoes.at(-1)! };
  }),
  // O espelho, a venda parada, que reprovou: 0,5% de escorregada, contra a venda no fechamento.
  vendaParada: (() => {
    const razoes: { antecedencia: number; subida: number; queda: number; razao: number }[] = [];
    for (const antecedencia of ANTECEDENCIAS)
      for (const subida of SUBIDAS)
        for (const queda of QUEDAS) {
          const r: RegrasCiclo = { ...REGRAS_CICLO, antecedencia, subidaConfirma: subida, quedaConfirma: queda };
          razoes.push({ antecedencia, subida, queda, razao: simularAdaptativo(dias, { ...r, vendaParada: true }).final / simularAdaptativo(dias, r).final });
        }
    const ord = [...razoes].sort((a, b) => a.razao - b.razao);
    const publicada = simularAdaptativo(dias, { ...REGRAS_CICLO, vendaParada: true }).final / simularAdaptativo(dias, REGRAS_CICLO).final;
    return { ganha: razoes.filter((x) => x.razao > 1).length, perde: razoes.filter((x) => x.razao < 1).length, variacoes: razoes.length, pior: ord[0], mediana: ord[Math.floor(ord.length / 2)].razao, publicada };
  })(),
};
console.log("\na compra parada na vela, contra a compra no fechamento (à vista / com a vendida)");
console.log(`  fechamento + abertura seguinte  ${usd(naVela.fechamento.aVista).padStart(16)} ${usd(naVela.fechamento.comVendida).padStart(18)}   compras ${naVela.fechamento.compras.map((c) => `${data(c.t)} ${usd(c.preco)}`).join(", ")}`);
console.log(`* parada na vela (0,5%)           ${usd(naVela.publicada.aVista).padStart(16)} ${usd(naVela.publicada.comVendida).padStart(18)}   compras ${naVela.publicada.compras.map((c) => `${data(c.t)} ${usd(c.preco)}`).join(", ")}`);
for (const x of naVela.escorregadas) console.log(`    escorregada ${(x.escorregada * 100).toFixed(2)}%   ${usd(x.aVista).padStart(16)} ${usd(x.comVendida).padStart(18)}`);
for (const g of naVela.grade) console.log(`  na grade, escorregada ${(g.escorregada * 100).toFixed(1)}%: ganha em ${g.ganha} de ${g.variacoes}; ${g.pior.toFixed(3)} a ${g.melhor.toFixed(3)}, mediana ${g.mediana.toFixed(3)}`);
console.log(`  a venda parada (reprovada): ganha em ${naVela.vendaParada.ganha}, perde em ${naVela.vendaParada.perde} de ${naVela.vendaParada.variacoes}; a pior ${naVela.vendaParada.pior.razao.toFixed(2)} (antecedência ${naVela.vendaParada.pior.antecedencia}, queda ${naVela.vendaParada.pior.queda}); mediana ${naVela.vendaParada.mediana.toFixed(2)}; na publicada ${naVela.vendaParada.publicada.toFixed(2)}`);

// A ZONA DOS 364 DIAS (04/12, a pedido): gatilhos dentro da vela perto da data,
// por cima da publicada. O índice de medo começa em 02/2018: o ciclo de 2015
// não tem medo, e os gatilhos de medo nunca disparam nele.
const serieMedo = await baixarMedo();
if (!serieMedo) throw new Error("medo e ganância: sem a série, a zona não é medida");
const medoDe = (t: number) => serieMedo[data(t)];
// Os sinais de fundo da Emenda 6: o CVDD dos arquivos da Blockchair (`scripts/baixar-cdd.mts`), o volume da
// Bitstamp e a lei de potência ajustada só com o passado.
const linhasCdd: LinhaCdd[] = JSON.parse(readFileSync("data/btc-cdd-diario.json", "utf8")).dias;
const cvdd = cvddDiario(linhasCdd);
const volMult = multiploDeVolume(dias);
const ajustesPot = ajustesDePotencia(serieParaPotencia(linhasCdd, dias));
const fontesZona: FontesZona = {
  medo: medoDe,
  cvdd: (t) => cvdd.get(t),
  volume: (t) => volMult.get(t),
  percentil: (t, p) => precoDoPercentil(ajustesPot, t, p),
};
const pubVendida = simularComVendida(dias, REGRAS_CICLO, REGRAS_VENDIDA, taxa);
const pubAVista = simularExposicao(dias, agendaDaPublicada(pubVendida, true), taxa);
const pubComVendida = simularExposicao(dias, agendaDaPublicada(pubVendida), taxa);
// Os períodos em que a publicada procura o fundo depois de um topo: a zona age só dentro deles.
const periodosZona: { de: number; ate: number | null; topo: number }[] = [];
{
  const l = pubVendida.base.dias ?? [];
  for (let k = 1; k < l.length; k++) {
    const dentro = l[k - 1].busca !== null && !l[k].comprado;
    const atual = periodosZona.at(-1);
    if (dentro && (!atual || atual.ate !== null || atual.topo !== l[k - 1].busca)) {
      if (atual && atual.ate === null) atual.ate = l[k].t;
      periodosZona.push({ de: l[k].t, ate: null, topo: l[k - 1].busca! });
    } else if (!dentro && atual && atual.ate === null) atual.ate = l[k].t;
  }
}
// A razão entre a variante e a publicada, período a período (o fim do período é a compra da publicada).
const mapaDoDia = (c: { t: number; patrimonio: number }[]) => new Map(c.map((x) => [x.t, x.patrimonio]));
const PV = mapaDoDia(pubAVista.curva);
const PD = mapaDoDia(pubComVendida.curva);
const ultimoT = dias.at(-1)!.t;
const anteriorA = (m: Map<number, number>, t: number) => m.get(t - 86_400) ?? m.get(t);
const zonaPorCiclo = (z: RegrasZona) => {
  const r = simularZona(dias, pubVendida, fontesZona, z);
  const av = mapaDoDia(simularExposicao(dias, r.agenda(true), taxa).curva);
  const cv = mapaDoDia(simularExposicao(dias, r.agenda(), taxa).curva);
  const ciclos = periodosZona
    .filter((p) => p.topo + (REGRAS_CICLO.diasAteFundo - z.antecedencia) * 86_400 < (p.ate ?? ultimoT + 86_400))
    .map((p) => {
      const fim = p.ate ?? ultimoT;
      const razao = (m: Map<number, number>, pub: Map<number, number>) => (m.get(fim)! / pub.get(fim)!) / (anteriorA(m, p.de)! / anteriorA(pub, p.de)!);
      const entrada = r.entradas.find((e) => e.t >= p.de && e.t < (p.ate ?? Infinity)) ?? null;
      let fundo = { t: 0, preco: Infinity };
      for (const d of dias) if (d.t >= p.de && d.t < (p.ate ?? Infinity) && d.baixa < fundo.preco) fundo = { t: d.t, preco: d.baixa };
      let pior = Infinity;
      if (entrada) for (const d of dias) if (d.t >= entrada.t && d.t < (p.ate ?? Infinity)) pior = Math.min(pior, d.baixa);
      const compraPub = p.ate !== null ? pubVendida.base.marcas.find((m) => m.t === p.ate) ?? null : null;
      return {
        fundoDoAno: new Date(fundo.t * 1000).getUTCFullYear(),
        aberto: p.ate === null,
        zonaAbre: p.topo + (REGRAS_CICLO.diasAteFundo - z.antecedencia) * 86_400,
        entrada,
        fundo,
        piorDepois: entrada ? pior / entrada.preco - 1 : null,
        compraPublicada: compraPub ? { t: compraPub.t, preco: compraPub.preco } : null,
        aVista: razao(av, PV),
        comVendida: razao(cv, PD),
      };
    });
  return { ciclos, agora: r.agora };
};
const zonaNomeadas = ZONAS_DO_FUNDO.map((x) => ({ nome: x.nome, zona: x.zona, ...zonaPorCiclo(x.zona) }));
console.log("\na zona dos 364 dias: por ciclo, o patrimônio contra a publicada no fim do período (à vista / com vendida)");
for (const z of zonaNomeadas) {
  console.log(`  ${z.nome}`);
  for (const c of z.ciclos)
    console.log(
      `    fundo ${c.fundoDoAno}${c.aberto ? " (aberto)" : ""}  zona ${data(c.zonaAbre)}  ${c.entrada ? `comprou ${data(c.entrada.t)} a ${usd(c.entrada.preco)} (${c.entrada.gatilho}), pior depois ${pct(c.piorDepois!)}` : "não comprou".padEnd(46)}  fundo ${usd(c.fundo.preco)} ${data(c.fundo.t)}  publicada ${c.compraPublicada ? usd(c.compraPublicada.preco) : "—"}  ${pct(c.aVista - 1)} / ${pct(c.comVendida - 1)}`,
    );
}
// A grade: os gatilhos sozinhos e juntos, em três aberturas da zona.
const gradeZona: { zona: RegrasZona; ciclos: { fundoDoAno: number; aberto: boolean; aVista: number; comVendida: number }[] }[] = [];
for (const antecedencia of [0, 15, 30]) {
  const variantes: RegrasZona[] = [];
  for (const medo of [10, 15, 20, 24]) variantes.push({ antecedencia, medo, modo: "qualquer", janela: 0 });
  for (const queda of [0.1, 0.15, 0.2]) variantes.push({ antecedencia, queda, modo: "qualquer", janela: 0 });
  for (const longe of [0.2, 0.3, 0.4, 0.5]) variantes.push({ antecedencia, longe, modo: "qualquer", janela: 0 });
  variantes.push({ antecedencia, rompe: true, modo: "qualquer", janela: 0 });
  for (const medo of [15, 20, 24])
    for (const queda of [0.1, 0.15])
      for (const longe of [0.2, 0.3, 0.4]) {
        variantes.push({ antecedencia, medo, queda, longe, rompe: true, modo: "qualquer", janela: 0 });
        for (const janela of [14, 30]) variantes.push({ antecedencia, medo, queda, longe, modo: "todos", janela });
      }
  for (const medo of [15, 20, 24])
    for (const longe of [0.2, 0.3, 0.4]) for (const janela of [14, 30]) variantes.push({ antecedencia, medo, longe, modo: "todos", janela });
  for (const medo of [15, 20, 24]) for (const queda of [0.1, 0.15]) for (const janela of [14, 30]) variantes.push({ antecedencia, medo, queda, modo: "todos", janela });
  for (const z of variantes) gradeZona.push({ zona: z, ciclos: zonaPorCiclo(z).ciclos.map((c) => ({ fundoDoAno: c.fundoDoAno, aberto: c.aberto, aVista: c.aVista, comVendida: c.comVendida })) });
}
const resumoZona = [...new Set(gradeZona.flatMap((g) => g.ciclos.map((c) => c.fundoDoAno)))].sort().map((ano) => {
  const xs = gradeZona.map((g) => g.ciclos.find((c) => c.fundoDoAno === ano)).filter((c): c is NonNullable<typeof c> => c !== undefined);
  const ord = xs.map((c) => c.aVista).sort((a, b) => a - b);
  return { fundoDoAno: ano, aberto: xs.some((c) => c.aberto), variantes: xs.length, ganham: xs.filter((c) => c.aVista > 1.0001).length, perdem: xs.filter((c) => c.aVista < 0.9999).length, mediana: ord[Math.floor(ord.length / 2)], pior: ord[0], melhor: ord.at(-1)! };
});
const semPerder = gradeZona.filter((g) => g.ciclos.filter((c) => !c.aberto).every((c) => c.aVista >= 0.9999) && g.ciclos.some((c) => !c.aberto && c.aVista > 1.0001));
const semPerderNem2026 = semPerder.filter((g) => g.ciclos.every((c) => c.aVista >= 0.9999));

// O QUE O POST AFIRMA, refeito com estes dados (Emenda 6), pela mesma função que a página usa.
const postRefeito = lerCapitulacoes(dias, cvdd, volMult, ajustesPot);
// "Nunca fechou abaixo": os dias inteiros da Bitstamp em que o fechamento (e a mínima) ficou abaixo do CVDD.
const abaixoDoCvdd = { fechos: 0, minimas: 0, dias: 0 };
for (const d of dias) {
  const cv = cvdd.get(d.t);
  if (cv === undefined) continue;
  abaixoDoCvdd.dias++;
  if (d.fecho < cv) abaixoDoCvdd.fechos++;
  if (d.baixa < cv) abaixoDoCvdd.minimas++;
}
console.log("\no post refeito: em cada capitulação, a menor distância do CVDD, o maior volume e o menor percentil (de 45 dias antes a 15 depois)");
for (const x of postRefeito)
  console.log(
    `  ${x.nome.padEnd(9)} fechamento ${x.fecho ? `${pct(x.fecho.dist)} em ${data(x.fecho.t)}` : "—"}  mínima ${x.minima ? `${pct(x.minima.dist)} em ${data(x.minima.t)}` : "—"}  volume ${x.volume ? `${x.volume.multiplo.toFixed(1)}x em ${data(x.volume.t)}` : "—"}  percentil ${x.percentil ? `${(x.percentil.p * 100).toFixed(1)} em ${data(x.percentil.t)}` : "—"}`,
  );
console.log(`  fechamentos abaixo do CVDD: ${abaixoDoCvdd.fechos} de ${abaixoDoCvdd.dias} dias; mínimas abaixo: ${abaixoDoCvdd.minimas}`);

// A grade dos três (Emenda 6), com o mesmo juiz da zona.
const XS = [0.03, 0.05, 0.1, 0.15, 0.2];
const KS = [3, 4, 5, 6, 8];
const PS = [0.005, 0.01, 0.02, 0.05, 0.1];
const gradeSinais: { zona: RegrasZona; familia: string; ciclos: { fundoDoAno: number; aberto: boolean; aVista: number; comVendida: number; entrada: { t: number; preco: number } | null }[] }[] = [];
for (const antecedencia of [0, 15, 30]) {
  const variantes: { zona: RegrasZona; familia: string }[] = [];
  for (const cvdd of XS) variantes.push({ familia: "cvdd", zona: { antecedencia, cvdd, modo: "qualquer", janela: 0 } });
  for (const volume of KS) variantes.push({ familia: "volume", zona: { antecedencia, volume, modo: "qualquer", janela: 0 } });
  for (const percentil of PS) variantes.push({ familia: "percentil", zona: { antecedencia, percentil, modo: "qualquer", janela: 0 } });
  for (const cvdd of [0.05, 0.1, 0.15])
    for (const volume of [4, 5, 6])
      for (const percentil of [0.01, 0.02, 0.05])
        for (const janela of [3, 7, 14]) variantes.push({ familia: "os três juntos", zona: { antecedencia, cvdd, volume, percentil, modo: "todos", janela } });
  for (const janela of [3, 7, 14]) variantes.push({ familia: "os três e o medo", zona: { antecedencia, medo: 24, cvdd: 0.1, volume: 5, percentil: 0.02, modo: "todos", janela } });
  for (const v of variantes)
    gradeSinais.push({
      ...v,
      ciclos: zonaPorCiclo(v.zona).ciclos.map((c) => ({ fundoDoAno: c.fundoDoAno, aberto: c.aberto, aVista: c.aVista, comVendida: c.comVendida, entrada: c.entrada ? { t: c.entrada.t, preco: c.entrada.preco } : null })),
    });
}
const passaSinal = (g: (typeof gradeSinais)[number]) => g.ciclos.filter((c) => !c.aberto).every((c) => c.aVista >= 0.9999) && g.ciclos.some((c) => !c.aberto && c.aVista > 1.0001);
// O platô: os vizinhos de um passo em cada número (mesma família, mesma antecedência) também passam.
const vizinhos = (g: (typeof gradeSinais)[number]) =>
  gradeSinais.filter((h) => {
    if (h === g || h.familia !== g.familia || h.zona.antecedencia !== g.zona.antecedencia || h.zona.janela !== g.zona.janela) return false;
    const passos = (["cvdd", "volume", "percentil"] as const).map((k) => {
      const lista = k === "cvdd" ? XS : k === "volume" ? KS : PS;
      const a = g.zona[k];
      const b = h.zona[k];
      return a === undefined || b === undefined ? (a === b ? 0 : 99) : Math.abs(lista.indexOf(a) - lista.indexOf(b));
    });
    return passos.reduce((s, x) => s + x, 0) === 1;
  });
const passamSinais = gradeSinais.filter(passaSinal);
const comPlato = passamSinais.filter((g) => vizinhos(g).length > 0 && vizinhos(g).every(passaSinal));
const resumoSinais = [...new Set(gradeSinais.flatMap((g) => g.ciclos.map((c) => c.fundoDoAno)))].sort().map((ano) => {
  const xs = gradeSinais.map((g) => g.ciclos.find((c) => c.fundoDoAno === ano)).filter((c): c is NonNullable<typeof c> => c !== undefined);
  const ord = xs.map((c) => c.aVista).sort((a, b) => a - b);
  return { fundoDoAno: ano, aberto: xs.some((c) => c.aberto), variantes: xs.length, ganham: xs.filter((c) => c.aVista > 1.0001).length, perdem: xs.filter((c) => c.aVista < 0.9999).length, semCompra: xs.filter((c) => c.entrada === null).length, mediana: ord[Math.floor(ord.length / 2)], pior: ord[0], melhor: ord.at(-1)! };
});
const porFamilia = [...new Set(gradeSinais.map((g) => g.familia))].map((familia) => {
  const gs = gradeSinais.filter((g) => g.familia === familia);
  return { familia, variacoes: gs.length, passam: gs.filter(passaSinal).length, comPlato: comPlato.filter((g) => g.familia === familia).length };
});
console.log(`\n  a grade dos sinais de fundo: ${gradeSinais.length} variações (à vista, contra a publicada)`);
for (const x of resumoSinais) console.log(`    fundo ${x.fundoDoAno}${x.aberto ? " (aberto)" : ""}: ${x.ganham} ganham, ${x.perdem} perdem, ${x.semCompra} não compram; mediana ${pct(x.mediana - 1)}, de ${pct(x.pior - 1)} a ${pct(x.melhor - 1)}`);
for (const f of porFamilia) console.log(`    ${f.familia.padEnd(18)} ${f.passam} de ${f.variacoes} passam; com platô ${f.comPlato}`);
for (const g of comPlato.slice(0, 12)) console.log(`      com platô: ${JSON.stringify(g.zona)}  ${g.ciclos.map((c) => `${c.fundoDoAno}${c.aberto ? "*" : ""} ${pct(c.aVista - 1)}`).join("  ")}`);
console.log(`\n  a grade da zona: ${gradeZona.length} variações (à vista, contra a publicada)`);
for (const x of resumoZona) console.log(`    fundo ${x.fundoDoAno}${x.aberto ? " (aberto)" : ""}: ${x.ganham} ganham, ${x.perdem} perdem; mediana ${pct(x.mediana - 1)}, de ${pct(x.pior - 1)} a ${pct(x.melhor - 1)}`);
console.log(`    não perdem em nenhum fundo fechado e ganham em algum: ${semPerder.length}; e também não perdem no de 2026: ${semPerderNem2026.length}`);

writeFileSync(
  "data/ciclo-medicao.json",
  JSON.stringify(
    {
      geradoEm: new Date().toISOString(),
      fonte: "Bitstamp, fechamentos diários",
      ate: dias.at(-1)!.t,
      regras: REGRAS_CICLO,
      semente: SEMENTE,
      capital: CAPITAL_INICIAL,
      adaptativo: { final: adapt.final, quedaMaxima: quedaMaxima(adapt.curva), marcas: adapt.marcas, extremos: adapt.extremos, pernas: pernas(adapt.marcas).map((p) => ({ de: p.de.t, ate: p.ate?.t ?? null, retorno: p.retorno })) },
      calendario: { final: cal.final, quedaMaxima: quedaMaxima(cal.curva), marcas: cal.marcas },
      segurar: { final: finalSegurar, quedaMaxima: quedaMaxima(segurar) },
      medias,
      capitulacao,
      datas: { mediaFundo: MEDIA_FUNDO, mediaTopo: MEDIA_TOPO, desce: DESCE, sobe: SOBE, linhas: datas, operacoes: datasHoje.operacoes, final: datasHoje.final },
      vendida: { regras: REGRAS_VENDIDA, linhas: vendidas, pernas: publicada.pernas, grade: vendidaGrade, final: publicada.final },
      grade: { variacoes: grade.length, posicao, mediana, pior: finais[0], melhor: finais.at(-1), batemSegurar: bate, celulas: grade },
      naVela,
      zona: {
        nomeadas: zonaNomeadas,
        grade: { variacoes: gradeZona.length, resumo: resumoZona, semPerder: semPerder.length, semPerderNem2026: semPerderNem2026.length },
        sinais: {
          post: postRefeito,
          abaixoDoCvdd,
          grade: { variacoes: gradeSinais.length, resumo: resumoSinais, porFamilia, passam: passamSinais.length, comPlato: comPlato.map((g) => ({ zona: g.zona, ciclos: g.ciclos })) },
        },
      },
    },
    null,
    1,
  ),
);
console.log("\ngravado data/ciclo-medicao.json");
