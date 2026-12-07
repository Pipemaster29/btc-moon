/**
 * Os casos-limite da carteira alavancada (`lib/alavancado.ts`), sem rede. Sai
 * com erro se algum falha: é portão, como os outros `testar-*`.
 */
import * as A from "../lib/alavancado";
import type { DiaConta, PassoRegime, Regras3x } from "../lib/alavancado";

let falhas = 0;
function caso(nome: string, ok: boolean, detalhe = "") {
  if (!ok) falhas++;
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}${detalhe ? `  (${detalhe})` : ""}`);
}
const perto = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const DIA = 86_400;
const T0 = Date.UTC(2020, 0, 1) / 1000;

console.log("\na fórmula da liquidação (Binance, margem cruzada)");
{
  const p = A.precoDeLiquidacao(1, 50_000, 16_667, A.DEGRAUS_BTCUSDT);
  caso("comprado 3x: (Q·entrada − caixa) ÷ (Q·(1 − 0,4%))", perto(p, (50_000 - 16_667) / 0.996), p.toFixed(2));
  const p2 = A.precoDeLiquidacao(10, 50_000, 166_667, A.DEGRAUS_BTCUSDT);
  caso("o degrau é o do nocional NA liquidação (US$ 335 mil: 0,5% e desconto de 300)", perto(p2, (500_000 - 166_667 - 300) / (10 * 0.995)), p2.toFixed(2));
  const p3 = A.precoDeLiquidacao(-1, 50_000, 50_000, A.DEGRAUS_BTCUSDT);
  caso("vendido 1x: (caixa + Q·entrada) ÷ (Q·(1 + 0,4%))", perto(p3, 100_000 / 1.004), p3.toFixed(2));
  caso("comprado com caixa de sobra não liquida (0)", A.precoDeLiquidacao(1, 50_000, 60_000, A.DEGRAUS_BTCUSDT) === 0);
  caso("sem posição, NaN", Number.isNaN(A.precoDeLiquidacao(0, 50_000, 10_000, A.DEGRAUS_BTCUSDT)));
  const teto = A.precoDoTeto(1, 50_000, 16_667, 4.5);
  caso("o corte: o preço em que a alavancagem chega a 4,5x", perto(teto / (16_667 + teto - 50_000), 4.5), teto.toFixed(2));
  const tetoV = A.precoDoTeto(-1, 50_000, 50_000, 2);
  caso("o corte do vendido fica ACIMA da entrada", tetoV > 50_000 && perto(tetoV / (50_000 + 50_000 - tetoV), 2), tetoV.toFixed(2));
}

// Uma série sintética: preço `preco(i)`, vela com 1% para cada lado.
function serie(n: number, preco: (i: number) => number, f = 0): DiaConta[] {
  return Array.from({ length: n }, (_, i) => {
    const p = preco(i);
    const a = i > 0 ? preco(i - 1) : p;
    return { t: T0 + i * DIA, abre: a, alta: Math.max(a, p) * 1.01, baixa: Math.min(a, p) * 0.99, fecha: p, baixaLiq: Math.min(a, p) * 0.99, altaLiq: Math.max(a, p) * 1.01, financiamento: f, fonte: "binance" as const };
  });
}
const sempre = (s: DiaConta[]) => ({ ciclo: A.regimeSempre(s), media: A.regimeSempre(s), sempre: A.regimeSempre(s) });
const R = (x: Partial<Regras3x>): Regras3x => ({ regime: "sempre", alavancagem: 3, modo: "aporte", entrada: "mercado", corte: null, baixa: "caixa", ...x });
const semCusto = { ...A.CUSTOS, taxaMercado: 0, taxaLimitada: 0, escorregadaMercado: 0, escorregadaParada: 0, impacto: 0, toqueLimitada: 0 };

console.log("\na conta");
{
  // Cai 2% ao dia por 40 dias: −55%.
  const s = serie(40, (i) => 50_000 * 0.98 ** i);
  const r = A.simularConta(s, sempre(s), () => R({}), { inicio: T0, custos: semCusto });
  const liq = r.operacoes.find((o) => o.tipo === "liquidada");
  caso("3x sem corte, queda de 55%: liquidada", r.liquidacoes === 1 && liq !== undefined);
  caso("liquidada, a conta vai a zero", r.curva.find((p) => p.t === liq!.t)!.patrimonio === 0);
  const r2 = A.simularConta(s, sempre(s), () => R({ corte: 1.5 }), { inicio: T0, custos: semCusto });
  caso("3x cortando em 4,5x: não liquida", r2.liquidacoes === 0 && r2.operacoes.some((o) => o.tipo === "corte"));
  const corte = r2.operacoes.find((o) => o.tipo === "corte")!;
  caso("o corte vende até 1x", Math.abs(corte.nocional / corte.patrimonio - 1) < 0.01, (corte.nocional / corte.patrimonio).toFixed(3));
  const r3 = A.simularConta(s, sempre(s), () => R({ alavancagem: 1 }), { inicio: T0, custos: semCusto });
  caso("1x não liquida em queda de 55%", r3.liquidacoes === 0 && r3.final > 0);
  // A folga: zero ou menos no dia que liquidou; com o corte, a liquidação em vigor é a de DEPOIS dele.
  const pl = A.pertoDaLiquidacao(r.curva);
  caso("a folga do dia liquidado é zero ou menos", pl !== null && pl.t === liq!.t && pl.distancia <= 0, pl ? `${pl.distancia.toFixed(4)}` : "nula");
  const p2 = A.pertoDaLiquidacao(r2.curva);
  caso("cortando, a folga fica positiva (a mínima contra a liquidação depois do corte)", p2 !== null && p2.distancia > 0, p2 ? `${p2.distancia.toFixed(4)}` : "nula");
  caso("1x comprado: a liquidação fica perto de zero, a folga enorme", (A.pertoDaLiquidacao(r3.curva)?.distancia ?? Infinity) > 10);
}
{
  // O que a conta pagou: financiamento e taxas, em dólares.
  const s = serie(10, () => 50_000, 0.001);
  const custo = { ...semCusto, taxaMercado: 0.0005 };
  const c = A.simularConta(s, sempre(s), () => R({ alavancagem: 2 }), { inicio: T0, custos: custo });
  caso("pago.taxas é a taxa sobre o nocional da compra", perto(c.pago.taxas, 2 * A.CAPITAL_3X * 0.0005, 1e-2), c.pago.taxas.toFixed(2));
  caso("pago.financiamento é o cobrado dia a dia", perto(c.pago.financiamento, 10 * 0.001 * 2 * A.CAPITAL_3X, 1e-2), c.pago.financiamento.toFixed(2));
}
{
  // 400 dias de lado: 14 aportes (o capital no 1º dia e um a cada virada de mês).
  const s = serie(400, () => 50_000);
  const r = A.simularConta(s, sempre(s), () => R({ alavancagem: 1 }), { inicio: T0, custos: semCusto });
  const meses = new Set(s.map((d) => new Date(d.t * 1000).toISOString().slice(0, 7))).size;
  caso("um aporte por mês, mais o capital", r.aportado === A.CAPITAL_3X + (meses - 1) * A.APORTE_3X, `${r.aportado}`);
  caso("preço parado e sem custo: o patrimônio é o aportado", perto(r.final, r.aportado, 1e-9));
}
{
  // Financiamento de 0,1% ao dia, preço parado: o comprado paga, o vendido recebe.
  const s = serie(10, () => 50_000, 0.001);
  const c = A.simularConta(s, sempre(s), () => R({ alavancagem: 2 }), { inicio: T0, custos: semCusto });
  caso("o comprado paga o financiamento positivo", c.final < A.CAPITAL_3X && perto(A.CAPITAL_3X - c.final, 10 * 0.001 * 2 * A.CAPITAL_3X, 1e-3), c.final.toFixed(2));
  const regV = { ciclo: s.map(() => ({ alta: false, parada: null })).concat([{ alta: false, parada: null }]), media: A.regimeSempre(s), sempre: A.regimeSempre(s) };
  const v = A.simularConta(s, regV, () => R({ regime: "ciclo", baixa: "vendido1x" }), { inicio: T0, custos: semCusto });
  caso("o vendido recebe o financiamento lido da Binance", v.final > A.CAPITAL_3X);
  const sb = s.map((d) => ({ ...d, fonte: "bitstamp" as const }));
  const vb = A.simularConta(sb, regV, () => R({ regime: "ciclo", baixa: "vendido1x" }), { inicio: T0, custos: semCusto });
  caso("na estimativa (antes de 2019), o vendido não recebe", perto(vb.final, A.CAPITAL_3X));
}
{
  // A liquidação é testada na mínima da MARCAÇÃO, não na do negociado.
  const s = serie(3, () => 50_000);
  s[2] = { ...s[2], baixa: 30_000, baixaLiq: 45_000 };
  const r = A.simularConta(s, sempre(s), () => R({}), { inicio: T0, custos: semCusto });
  caso("pavio de −40% no negociado, marcação a −10%: 3x não liquida", r.liquidacoes === 0);
  s[2] = { ...s[2], baixa: 45_000, baixaLiq: 30_000 };
  const r2 = A.simularConta(s, sempre(s), () => R({}), { inicio: T0, custos: semCusto });
  caso("marcação a −40%: liquida", r2.liquidacoes === 1);
}
{
  // A limitada do aporte: 5% abaixo do fechamento de ontem; a vela que abre abaixo executa na abertura.
  const s = serie(40, () => 50_000);
  const i = s.findIndex((d) => new Date(d.t * 1000).getUTCDate() === 1 && d.t > T0) + 3;
  s[i] = { ...s[i], baixa: 47_000, baixaLiq: 47_000 };
  const r = A.simularConta(s, sempre(s), () => R({ alavancagem: 1, entrada: "queda5" }), { inicio: T0, custos: semCusto });
  const op = r.operacoes.find((o) => o.tipo === "aumenta");
  caso("a limitada do aporte executa a 5% abaixo do fechamento de ontem", op !== undefined && perto(op.preco, 47_500) && op.t === s[i].t, op ? `${op.preco} em ${new Date(op.t * 1000).toISOString().slice(0, 10)}` : "não executou");
  const s2 = serie(40, () => 50_000);
  s2[i] = { ...s2[i], abre: 46_000, baixa: 45_000, baixaLiq: 45_000 };
  const r2 = A.simularConta(s2, sempre(s2), () => R({ alavancagem: 1, entrada: "queda5" }), { inicio: T0, custos: semCusto });
  const op2 = r2.operacoes.find((o) => o.tipo === "aumenta");
  caso("vela que abre abaixo da limitada executa na abertura", op2 !== undefined && perto(op2.preco, 46_000), op2 ? `${op2.preco}` : "não executou");
}

console.log("\nnão olha o futuro");
{
  // Um passeio determinístico; mexer depois do dia k não muda nada até k.
  let x = 50_000;
  const precos = Array.from({ length: 900 }, (_, i) => (x *= 1 + 0.04 * Math.sin(i * 1.7) + 0.01 * Math.cos(i * 0.31)));
  const s = serie(900, (i) => precos[i]);
  const k = 600;
  const s2 = s.map((d, i) => (i > k ? { ...d, abre: d.abre * 0.3, alta: d.alta * 0.3, baixa: d.baixa * 0.3, fecha: d.fecha * 0.3, baixaLiq: d.baixaLiq * 0.3, altaLiq: d.altaLiq * 0.3 } : d));
  const media = (ss: DiaConta[]) => {
    const r: PassoRegime[] = ss.map((_, i) => ({ alta: i > 0 && ss[i - 1].fecha > ss[Math.max(0, i - 30)].fecha, parada: null }));
    r.push({ alta: false, parada: null });
    return { ciclo: r, media: r, sempre: A.regimeSempre(ss) };
  };
  for (const regras of [R({ regime: "media", corte: 1.5, entrada: "queda5" }), R({ regime: "media", modo: "alvo", baixa: "vendido1x", alavancagem: 2 })]) {
    const a = A.simularConta(s, media(s), () => regras, { inicio: T0 });
    const b = A.simularConta(s2, media(s2), () => regras, { inicio: T0 });
    const iguais = a.curva.slice(0, k + 1).every((p, i) => p.patrimonio === b.curva[i].patrimonio);
    caso(`a curva até o dia k é a mesma com o futuro trocado (${A.nomeDasRegras(regras)})`, iguais);
  }
  // A escolha do ano: candidatas com o futuro trocado escolhem igual no 1º de janeiro.
  const grade = [R({ alavancagem: 1 }), R({ alavancagem: 2, corte: 1.5 }), R({ alavancagem: 3, modo: "alvo" }), R({ regime: "media", alavancagem: 2 })];
  const cand = (ss: DiaConta[]) => grade.map((regras) => ({ regras, resultado: A.simularConta(ss, media(ss), () => regras, { inicio: T0 }) }));
  const ano = new Date(s[k].t * 1000).getUTCFullYear();
  const inicioAno = Date.UTC(ano, 0, 1) / 1000;
  const e1 = A.escolherPeloPassado(cand(s), inicioAno, inicioAno, { desde: T0 });
  const e2 = A.escolherPeloPassado(cand(s2), inicioAno, inicioAno, { desde: T0 });
  caso(`a escolha de 1º/01/${ano} não muda com o futuro trocado`, A.chaveDasRegras(e1[0].regras) === A.chaveDasRegras(e2[0].regras) && e1[0].ranking[0].cagr === e2[0].ranking[0].cagr);
}

console.log("\na cesta");
{
  const r = (a: number): Regras3x => R({ alavancagem: a });
  const e = (desde: number, rs: Regras3x[]): A.Escolha => ({ desde, regras: rs[0], ranking: rs.map((x) => ({ regras: x, cagr: 0, queda: 0 })) });
  const faixas = A.faixasDaCesta([e(1, [r(1), r(2), r(3)]), e(2, [r(3), r(1.5), r(1)])], 3);
  caso("a subconta cuja regra continua fica com ela", A.chaveDasRegras(faixas[0][1].regras) === A.chaveDasRegras(r(1)) && A.chaveDasRegras(faixas[2][1].regras) === A.chaveDasRegras(r(3)));
  caso("a que saiu dá lugar à que entrou", A.chaveDasRegras(faixas[1][1].regras) === A.chaveDasRegras(r(1.5)));
}

console.log(falhas === 0 ? "\ntodos os casos passaram" : `\n${falhas} caso(s) falharam`);
if (falhas > 0) process.exit(1);
