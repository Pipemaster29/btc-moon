/**
 * Os casos-limite de `lib/vixBtc.ts`, sem rede. Sai com erro se algum falha.
 *
 * Rode com: npm run testar-vix
 */
import { casarVix, caminhosFuturos, deslocarVix, misturaFixa, simularVix, type DiaVix } from "../lib/vixBtc";

let falhas = 0;
function caso(nome: string, ok: boolean, detalhe = "") {
  console.log(`${ok ? "ok  " : "FALHA"} ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  if (!ok) falhas++;
}
const perto = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const dia = (s: string) => Date.parse(`${s}T00:00:00Z`) / 1000;
const dias = (vix: (number | null)[], precos?: number[]): DiaVix[] => vix.map((v, i) => ({ t: dia("2020-01-01") + i * 86_400, fecho: precos?.[i] ?? 100, vix: v }));

// O VIX é o da véspera, e o fim de semana repete a sexta.
{
  const btc = ["2024-08-02", "2024-08-03", "2024-08-04", "2024-08-05", "2024-08-06"].map((s) => ({ t: dia(s), fecho: 1 }));
  const c = casarVix(btc, [["2024-08-01", 18.6], ["2024-08-02", 23.4], ["2024-08-05", 38.6]]);
  caso("o dia lê o VIX da véspera", c[0].vix === 18.6 && c[1].vix === 23.4, `${c[0].vix}, ${c[1].vix}`);
  caso("domingo e segunda repetem a sexta", c[2].vix === 23.4 && c[3].vix === 23.4);
  caso("o VIX de segunda só vale na terça", c[4].vix === 38.6);
  const antes = casarVix([{ t: dia("1980-01-01"), fecho: 1 }], [["1990-01-02", 17]]);
  caso("antes da série o VIX é nulo, não zero", antes[0].vix === null);
}

// Começa em caixa e só compra acima de 30 — estritamente.
{
  const r = simularVix(dias([20, 30, 29, 31]), { compraAcima: 30, aparaAbaixo: 15, cheia: 1, aparada: 0.5, custo: 0 });
  caso("VIX de 30 exatos não compra", r.ordens.length === 1 && r.ordens[0].t === dia("2020-01-04"));
  caso("antes da compra o patrimônio fica parado", r.curva[2].exposicao === 0 && r.curva[2].patrimonio === 10_000);
}

// Uma compra por pânico; apara uma vez; volta a comprar no pânico seguinte.
{
  const precos = [100, 100, 200, 200, 200, 100];
  const r = simularVix(dias([35, 40, 12, 10, 33, 20], precos), { compraAcima: 30, aparaAbaixo: 15, cheia: 1, aparada: 0.5, custo: 0 });
  caso("dois dias de pânico seguidos fazem uma compra", r.ordens.filter((o) => o.tipo === "compra" && o.t < dia("2020-01-05")).length === 1);
  caso("apara uma vez só", r.ordens.filter((o) => o.tipo === "apara").length === 1);
  caso("apara deixa 50% em BTC", perto(r.curva[2].exposicao, 0.5));
  caso("o patrimônio dobra com o preço e fica depois da apara", perto(r.curva[3].patrimonio, 20_000));
  caso("o pânico seguinte recompra até 100%", r.ordens.at(-1)!.tipo === "compra" && perto(r.curva[4].exposicao, 1));
  caso("e cai com o preço a 100%", perto(r.final, 10_000), String(r.final));
}

// Calmaria antes de qualquer compra não apara nada: não há o que aparar.
{
  const r = simularVix(dias([12, 12]), undefined);
  caso("calmaria em caixa não gera ordem", r.ordens.length === 0 && r.estado === "caixa");
}

// Custo: ida e volta de 100% cobra 0,1% de cada lado.
{
  const r = simularVix(dias([35, 10], [100, 100]), { compraAcima: 30, aparaAbaixo: 15, cheia: 1, aparada: 0, custo: 0.001 });
  caso("o custo é cobrado sobre o negociado", perto(r.final, 10_000 * 0.999 - 9_990 * 0.001, 1e-3), String(r.final));
}

// NaN não dispara nada (a armadilha nº 5).
{
  const r = simularVix(dias([NaN, NaN]));
  caso("VIX NaN não compra nem apara", r.ordens.length === 0);
}

// O estado inicial do futuro começa com a exposição de hoje.
{
  const r = simularVix(dias([20, 20], [100, 150]), undefined, 10_000, { estado: "cheia", exposicao: 1 });
  caso("o futuro começa com o BTC que a regra tem hoje", perto(r.final, 10_000 * 0.999 * 1.5, 1e-3), String(r.final));
}

// Placebo: o deslocamento mantém os valores e só troca as datas.
{
  const d = dias([1, 2, 3, 4]);
  const s = deslocarVix(d, 1);
  caso("o placebo desloca em círculo", s.map((x) => x.vix).join() === "2,3,4,1");
}

// Mistura fixa rebalanceia no mês novo.
{
  const d: DiaVix[] = [
    { t: dia("2020-01-31"), fecho: 100, vix: 20 },
    { t: dia("2020-02-01"), fecho: 200, vix: 20 },
  ];
  const m = misturaFixa(d, 0.5, 0);
  caso("a mistura de 50% sobe metade", perto(m[1].patrimonio, 15_000));
}

// O futuro: mesma semente, mesmos caminhos; sem tendência, a média do log-retorno some.
{
  const hist = dias(
    Array.from({ length: 400 }, (_, i) => 15 + (i % 40)),
    Array.from({ length: 400 }, (_, i) => 100 * 1.01 ** i),
  );
  const op = { horizonte: 50, caminhos: 20, bloco: 10, semTendencia: false, semente: 7 };
  const a = caminhosFuturos(hist, op, { preco: 100, t: 0 });
  const b = caminhosFuturos(hist, op, { preco: 100, t: 0 });
  caso("a mesma semente dá os mesmos caminhos", a[3][49].fecho === b[3][49].fecho);
  caso("com tendência o caminho repete o +1% por dia", perto(a[0][49].fecho, 100 * 1.01 ** 50, 1e-9));
  const c = caminhosFuturos(hist, { ...op, semTendencia: true }, { preco: 100, t: 0 });
  caso("sem tendência o preço não sai do lugar", perto(c[0][49].fecho, 100, 1e-9));
}

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
