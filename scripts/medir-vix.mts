/**
 * "Compre BTC com o VIX acima de 30, apare abaixo de 15" funciona? (`lib/vixBtc.ts`)
 *
 * 1. O passado: a regra publicada desde 01/01/2014 sobre os fechamentos da
 *    Bitstamp e o VIX do FRED (VIXCLS, sem chave), contra o segurar e contra a
 *    mistura fixa com a MESMA exposição média — e nas duas metades.
 * 2. A grade: 100 variações dos limiares e da apara, para ver se a publicada é
 *    platô ou pico.
 * 3. O placebo: o mesmo VIX deslocado no tempo. Se a regra de verdade não sai
 *    do meio, o VIX não está escolhendo nada.
 * 4. O futuro: 5.000 caminhos de 3 anos por bootstrap em blocos dos pares
 *    (retorno do BTC, VIX), começando de hoje e do estado em que a regra está —
 *    uma vez com a tendência do passado e uma sem.
 *
 * Grava `data/vix-medicao.json`, que a aba Bitcoin lê. Fica no `main`, gerado
 * à mão. Rode com: npm run medir-vix
 */
import { writeFileSync } from "node:fs";
import { getCandles } from "../lib/bitstamp";
import {
  CAPITAL_VIX,
  INICIO_VIX,
  REGRAS_VIX,
  anualizado,
  caminhosFuturos,
  casarVix,
  deslocarVix,
  misturaFixa,
  percentil,
  quedaMaximaVix,
  segurarVix,
  sharpeAnual,
  simularVix,
  type DiaVix,
  type RegrasVix,
} from "../lib/vixBtc";

const UA = "btc-moon/1.0 (+https://github.com/Pipemaster29/btc-moon)";

async function vixDoFred(): Promise<[string, number][]> {
  const res = await fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=VIXCLS", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`FRED respondeu ${res.status} para VIXCLS`);
  const out: [string, number][] = [];
  for (const linha of (await res.text()).trim().split("\n").slice(1)) {
    const [data, valor] = linha.trim().split(",");
    const n = Number(valor);
    // `Number("")` é zero, e "." é o buraco do FRED: os dois saem.
    if (!valor || valor === "." || !Number.isFinite(n) || n <= 0) continue;
    out.push([data, n]);
  }
  if (out.length < 5000) throw new Error(`FRED devolveu só ${out.length} dias de VIX`);
  return out;
}

const [velas, vix] = await Promise.all([getCandles("1d"), vixDoFred()]);
const todos = casarVix(velas.map((v) => ({ t: v.time, fecho: v.close })), vix);
const dias = todos.filter((d) => d.t >= INICIO_VIX && d.vix !== null);
// A vela do dia corrente ainda não fechou: fica fora.
const hojeUTC = Math.floor(Date.now() / 86_400_000) * 86_400;
while (dias.length && dias.at(-1)!.t >= hojeUTC) dias.pop();

const data = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const usd = (v: number) => `US$ ${Math.round(v).toLocaleString("pt-BR")}`;
const pct = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

console.log(`\n${dias.length} dias, ${data(dias[0].t)} a ${data(dias.at(-1)!.t)}; VIX até ${vix.at(-1)![0]} (${vix.at(-1)![1]})`);

function ficha(curva: { t: number; patrimonio: number }[]) {
  return { final: curva.at(-1)!.patrimonio, anual: anualizado(curva), queda: quedaMaximaVix(curva), sharpe: sharpeAnual(curva) };
}
function exposicaoMedia(c: { exposicao: number }[]) {
  let s = 0;
  for (const p of c) s += p.exposicao;
  return s / c.length;
}

/** A regra, o segurar e a mistura de mesma exposição sobre um trecho. */
function comparar(trecho: DiaVix[], regras: RegrasVix = REGRAS_VIX) {
  const r = simularVix(trecho, regras);
  const exp = exposicaoMedia(r.curva);
  return {
    de: trecho[0].t,
    ate: trecho.at(-1)!.t,
    exposicaoMedia: exp,
    regra: ficha(r.curva),
    segurar: ficha(segurarVix(trecho)),
    mistura: ficha(misturaFixa(trecho, exp)),
    ordens: r.ordens.length,
  };
}

// ── 1. o passado ────────────────────────────────────────────────────────────
const pub = simularVix(dias);
const inteiro = comparar(dias);
const corte = Date.UTC(2020, 0, 1) / 1000;
const metades = [comparar(dias.filter((d) => d.t < corte)), comparar(dias.filter((d) => d.t >= corte))];
// A regra passou o crash de 2014 em caixa porque o VIX não passou de 30 até
// 08/2015 — sorte da data de começo, não leitura. Do dia da primeira compra em
// diante, a regra e as réguas começam com o mesmo BTC no bolso.
const primeiraCompra = pub.ordens[0]?.t ?? dias[0].t;
const desdeACompra = comparar(dias.filter((d) => d.t >= primeiraCompra));

console.log("\nas ordens da regra publicada (VIX > 30 compra a 100%, VIX < 15 apara a 50%)");
for (const o of pub.ordens) console.log(`  ${data(o.t)} ${o.tipo.padEnd(6)} VIX ${o.vix.toFixed(1).padStart(5)}  BTC ${usd(o.preco).padStart(11)}  → ${(o.exposicao * 100).toFixed(0)}% em BTC  patrimônio ${usd(o.patrimonio)}`);

const linha = (nome: string, f: ReturnType<typeof ficha>) =>
  console.log(`  ${nome.padEnd(22)} ${usd(f.final).padStart(14)}  ${pct(f.anual).padStart(7)}/ano  queda ${pct(f.queda).padStart(7)}  Sharpe ${f.sharpe.toFixed(2)}`);
for (const [nome, c] of [["inteiro", inteiro], ["desde a 1ª compra", desdeACompra], ["2014–2019", metades[0]], ["2020–hoje", metades[1]]] as const) {
  console.log(`\n${nome}: ${data(c.de)} a ${data(c.ate)}, exposição média ${(c.exposicaoMedia * 100).toFixed(0)}%, ${c.ordens} ordens`);
  linha("regra VIX", c.regra);
  linha("segurar", c.segurar);
  linha(`mistura ${(c.exposicaoMedia * 100).toFixed(0)}% fixa`, c.mistura);
}

// ── 2. a grade ──────────────────────────────────────────────────────────────
const grade: { compraAcima: number; aparaAbaixo: number; aparada: number; final: number; sharpe: number; contraMistura: number; metades: [number, number] }[] = [];
for (const compraAcima of [20, 25, 30, 35, 40])
  for (const aparaAbaixo of [12, 13, 15, 17, 20])
    for (const aparada of [0, 0.25, 0.5, 0.75]) {
      const regras = { ...REGRAS_VIX, compraAcima, aparaAbaixo, aparada };
      const c = comparar(dias, regras);
      const m = metades.map((h) => {
        const trecho = dias.filter((d) => d.t >= h.de && d.t <= h.ate);
        const ch = comparar(trecho, regras);
        return ch.regra.sharpe - ch.mistura.sharpe;
      }) as [number, number];
      grade.push({ compraAcima, aparaAbaixo, aparada, final: c.regra.final, sharpe: c.regra.sharpe, contraMistura: c.regra.sharpe - c.mistura.sharpe, metades: m });
    }
const porSharpe = [...grade].sort((a, b) => b.sharpe - a.sharpe);
const posicao = porSharpe.findIndex((g) => g.compraAcima === 30 && g.aparaAbaixo === 15 && g.aparada === 0.5) + 1;
const ganhamDaMistura = grade.filter((g) => g.contraMistura > 0).length;
const ganhamNasDuas = grade.filter((g) => g.metades[0] > 0 && g.metades[1] > 0).length;
console.log(`\na grade: ${grade.length} variações; a publicada é a ${posicao}ª por Sharpe (mediana ${percentil(grade.map((g) => g.sharpe), 0.5).toFixed(2)}, melhor ${porSharpe[0].sharpe.toFixed(2)} com ${porSharpe[0].compraAcima}/${porSharpe[0].aparaAbaixo}/${porSharpe[0].aparada})`);
console.log(`  ganham da mistura de mesma exposição no Sharpe: ${ganhamDaMistura} de ${grade.length}; nas duas metades: ${ganhamNasDuas}`);

// ── 3. o placebo ────────────────────────────────────────────────────────────
const placebo: { desloc: number; final: number; sharpe: number }[] = [];
for (let s = 180; s < dias.length - 180; s += 30) {
  const r = simularVix(deslocarVix(dias, s));
  placebo.push({ desloc: s, final: r.final, sharpe: sharpeAnual(r.curva) });
}
const acimaFinal = placebo.filter((p) => p.final >= pub.final).length;
const acimaSharpe = placebo.filter((p) => p.sharpe >= inteiro.regra.sharpe).length;
console.log(`\no placebo: ${placebo.length} deslocamentos do VIX; passam da regra no final ${acimaFinal}, no Sharpe ${acimaSharpe}`);
console.log(`  final mediano do placebo ${usd(percentil(placebo.map((p) => p.final), 0.5))}, Sharpe mediano ${percentil(placebo.map((p) => p.sharpe), 0.5).toFixed(2)}`);

// ── 4. o futuro ─────────────────────────────────────────────────────────────
const HORIZONTE = 3 * 365;
const ultimo = dias.at(-1)!;
const exposicaoHoje = pub.curva.at(-1)!.exposicao;
function futuro(semTendencia: boolean) {
  const caminhos = caminhosFuturos(dias, { horizonte: HORIZONTE, caminhos: 5000, bloco: 60, semTendencia, semente: 20261203 }, { preco: ultimo.fecho, t: ultimo.t });
  const regra: number[] = [];
  const segurar: number[] = [];
  const quedaR: number[] = [];
  const quedaS: number[] = [];
  const ordens: number[] = [];
  // O leque: o patrimônio de cada caminho a cada 30 dias, para os percentis.
  const passos = Math.floor(HORIZONTE / 30);
  const leqR: number[][] = Array.from({ length: passos + 1 }, () => []);
  const leqS: number[][] = Array.from({ length: passos + 1 }, () => []);
  for (const c of caminhos) {
    const r = simularVix(c, REGRAS_VIX, CAPITAL_VIX, { estado: pub.estado, exposicao: exposicaoHoje });
    const s = segurarVix(c, 0);
    regra.push(r.final);
    segurar.push(s.at(-1)!.patrimonio);
    quedaR.push(quedaMaximaVix(r.curva));
    quedaS.push(quedaMaximaVix(s));
    ordens.push(r.ordens.length);
    leqR[0].push(CAPITAL_VIX);
    leqS[0].push(CAPITAL_VIX);
    for (let k = 1; k <= passos; k++) {
      leqR[k].push(r.curva[k * 30 - 1].patrimonio);
      leqS[k].push(s[k * 30 - 1].patrimonio);
    }
  }
  let ganha = 0;
  for (let i = 0; i < regra.length; i++) if (regra[i] > segurar[i]) ganha++;
  const ps = [0.05, 0.25, 0.5, 0.75, 0.95];
  const leque = (l: number[][]) => l.map((xs, k) => ({ dia: k * 30, p: ps.map((q) => percentil(xs, q)) }));
  return {
    semTendencia,
    caminhos: caminhos.length,
    percentis: ps,
    regra: { final: ps.map((q) => percentil(regra, q)), queda: percentil(quedaR, 0.5), perde: regra.filter((v) => v < CAPITAL_VIX).length / regra.length },
    segurar: { final: ps.map((q) => percentil(segurar, q)), queda: percentil(quedaS, 0.5), perde: segurar.filter((v) => v < CAPITAL_VIX).length / segurar.length },
    regraGanha: ganha / regra.length,
    ordensMedianas: percentil(ordens, 0.5),
    leque: { regra: leque(leqR), segurar: leque(leqS) },
  };
}
const futuros = [futuro(false), futuro(true)];
console.log(`\no futuro: 3 anos a partir de ${data(ultimo.t)} (BTC ${usd(ultimo.fecho)}, VIX ${ultimo.vix}), regra hoje "${pub.estado}" com ${(exposicaoHoje * 100).toFixed(0)}% em BTC; US$ 10.000 nos dois`);
for (const f of futuros) {
  console.log(`  ${f.semTendencia ? "sem a tendência do passado" : "o passado se repete"}: regra ganha do segurar em ${(f.regraGanha * 100).toFixed(0)}% dos caminhos`);
  console.log(`    regra   p5 ${usd(f.regra.final[0])}  p50 ${usd(f.regra.final[2])}  p95 ${usd(f.regra.final[4])}  queda mediana ${pct(f.regra.queda)}  perde dinheiro ${(f.regra.perde * 100).toFixed(0)}%`);
  console.log(`    segurar p5 ${usd(f.segurar.final[0])}  p50 ${usd(f.segurar.final[2])}  p95 ${usd(f.segurar.final[4])}  queda mediana ${pct(f.segurar.queda)}  perde dinheiro ${(f.segurar.perde * 100).toFixed(0)}%`);
}

// Uma curva por semana basta para a tela; os dias de ordem ficam.
const diasDeOrdem = new Set(pub.ordens.map((o) => o.t));
const seg = segurarVix(dias);
const mis = misturaFixa(dias, inteiro.exposicaoMedia);
const semanal = (c: { t: number; patrimonio: number }[]) => c.filter((p, i) => i % 7 === 0 || i === c.length - 1 || diasDeOrdem.has(p.t)).map((p) => [p.t, Math.round(p.patrimonio)]);

writeFileSync(
  "data/vix-medicao.json",
  JSON.stringify(
    {
      geradoEm: new Date().toISOString(),
      regras: REGRAS_VIX,
      capital: CAPITAL_VIX,
      hoje: { t: ultimo.t, btc: ultimo.fecho, vix: ultimo.vix, estado: pub.estado, exposicao: exposicaoHoje },
      inteiro,
      desdeACompra,
      metades,
      ordens: pub.ordens,
      curvas: { regra: semanal(pub.curva), segurar: semanal(seg), mistura: semanal(mis) },
      grade: { n: grade.length, posicao, medianaSharpe: percentil(grade.map((g) => g.sharpe), 0.5), melhor: porSharpe[0], ganhamDaMistura, ganhamNasDuas },
      placebo: { n: placebo.length, acimaFinal, acimaSharpe, finalMediano: percentil(placebo.map((p) => p.final), 0.5), sharpeMediano: percentil(placebo.map((p) => p.sharpe), 0.5) },
      futuros,
    },
    null,
    1,
  ),
);
console.log("\ngravado data/vix-medicao.json");
