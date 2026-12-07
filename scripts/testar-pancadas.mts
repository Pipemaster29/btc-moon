/**
 * Os casos-limite de acumular à vista e vender a pancada (`acumularAVista`, em
 * `lib/pancadas.ts`), sem rede. Sai com erro se algum falha.
 */
import * as Pa from "../lib/pancadas";

let falhas = 0;
function caso(nome: string, ok: boolean, detalhe = "") {
  if (!ok) falhas++;
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}${detalhe ? `  (${detalhe})` : ""}`);
}
const perto = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const DIA = 86_400;
const T0 = Date.UTC(2020, 0, 1) / 1000;
/** Uma série pelos fechamentos: abre no fechamento de ontem, máxima e mínima a 0,5% das pontas. */
function serie(fechos: number[]): Pa.DiaMoeda[] {
  return fechos.map((p, i) => {
    const a = i > 0 ? fechos[i - 1] : p;
    return { t: T0 + i * DIA, abre: a, alta: Math.max(a, p) * 1.005, baixa: Math.min(a, p) * 0.995, fecho: p };
  });
}
const M = Pa.CUSTO_A_MERCADO;
const L = Pa.CUSTO_LIMITADA;

console.log("\nsegurar");
{
  const r = Pa.acumularAVista(serie(Array(70).fill(1)), null, { inicio: T0 });
  caso("três aportes de US$ 500 a mercado, com 0,2% de custo", perto(r.qtd, (3 * 500 * (1 - M)) / 1) && r.aportado === 1_500, r.qtd.toFixed(4));
  caso("e nada vendido", r.vendas === 0 && r.emDolar === 0);
}

// A pancada: dez dias a 1, o dia 10 a 1,6 (+60% sobre o fechamento do dia 3).
const base = [...Array(10).fill(1), 1.6, 1.6, 1.6];
console.log("\na venda na pancada");
{
  const r = Pa.acumularAVista(serie(base), { fracao: 1, recompra: "nunca" }, { inicio: T0 });
  const v = r.operacoes.find((o) => o.tipo === "venda");
  caso("decidida no fechamento do dia 10, a venda sai na abertura do dia 11", v?.t === T0 + 11 * DIA && perto(v.preco, 1.6), v ? `${(v.t - T0) / DIA}, ${v.preco}` : "nada");
  caso("vende o saldo inteiro, com o custo a mercado", r.qtd === 0 && perto(r.emDolar, 500 * (1 - M) * 1.6 * (1 - M)), r.emDolar.toFixed(4));
  const meia = Pa.acumularAVista(serie(base), { fracao: 0.5, recompra: "nunca" }, { inicio: T0 });
  caso("vende 50%: metade fica", perto(meia.qtd, (500 * (1 - M)) / 2));
}
{
  // Mexer no que vem depois do dia 11 não muda nada até ele.
  const a = Pa.acumularAVista(serie(base), Pa.VENDA_NA_PANCADA, { inicio: T0 });
  const b = Pa.acumularAVista(serie([...base.slice(0, 12), 9, 0.1, 5]), Pa.VENDA_NA_PANCADA, { inicio: T0 });
  caso("só o passado decide", a.curva.slice(0, 12).every((c, i) => c.valor === b.curva[i].valor));
}

console.log("\na recompra");
{
  // Depois da pancada, o preço volta a 1,2 e depois a 1 (o fechamento de 7 dias antes da pancada).
  const f = [...base, 1.2, 1.2, 1, 1];
  const r = Pa.acumularAVista(serie(f), Pa.VENDA_NA_PANCADA, { inicio: T0 });
  const rc = r.operacoes.find((o) => o.tipo === "recompra");
  caso("volta: a limitada no preço de antes da subida executa quando a mínima o alcança", rc?.t === T0 + 15 * DIA && perto(rc.preco, 1), rc ? `${(rc.t - T0) / DIA}, ${rc.preco}` : "nada");
  const venda = r.operacoes.find((o) => o.tipo === "venda")!;
  caso("com o custo da limitada", perto(rc!.qtd, (venda.valor * (1 - L)) / 1));
  const q = Pa.acumularAVista(serie(f), { fracao: 1, recompra: "queda30" }, { inicio: T0 });
  const rq = q.operacoes.find((o) => o.tipo === "recompra");
  caso("queda30: a limitada a 70% do preço da venda (1,12)", rq?.t === T0 + 15 * DIA && perto(rq.preco, 1.12), rq ? `${(rq.t - T0) / DIA}, ${rq.preco}` : "nada");
  const semVolta = Pa.acumularAVista(serie([...base, 1.4, 1.4]), Pa.VENDA_NA_PANCADA, { inicio: T0 });
  caso("sem a volta, o dinheiro espera na limitada", semVolta.qtd === 0 && semVolta.emDolar > 0 && !semVolta.operacoes.some((o) => o.tipo === "recompra"));
}
{
  // 12 meses: o dinheiro da venda entra com os aportes seguintes, em 12 partes.
  const f = [...base, ...Array(60).fill(1.6)];
  const r = Pa.acumularAVista(serie(f), { fracao: 1, recompra: "12meses" }, { inicio: T0 });
  const venda = r.operacoes.find((o) => o.tipo === "venda")!;
  const fev = r.operacoes.find((o) => o.tipo === "aporte" && o.t === Date.UTC(2020, 1, 1) / 1000);
  caso("o aporte de fevereiro leva 1/12 da venda", fev !== undefined && perto(fev.valor, 500 + venda.valor / 12), fev ? fev.valor.toFixed(4) : "nada");
  caso("e o resto conta em dólar", perto(r.emDolar, (venda.valor * 10) / 12), r.emDolar.toFixed(4));
}

console.log("\no placebo");
{
  const f = Array(20).fill(1);
  const r = Pa.acumularAVista(serie(f), { fracao: 1, recompra: "volta" }, { inicio: T0, eventos: [{ i: 8, precoDe: 0.5 }] });
  const v = r.operacoes.find((o) => o.tipo === "venda");
  caso("um dia sorteado faz as vezes de pancada: vende no dia seguinte", v?.t === T0 + 9 * DIA);
  caso("e a recompra fica no nível dado", r.qtd === 0 && r.emDolar > 0);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntodos os casos passaram");
if (falhas) process.exit(1);
