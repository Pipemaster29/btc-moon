/**
 * Os casos-limite do plano (`lib/planoCiclo.ts`), sem rede. Sai com erro se
 * algum falha: é portão, como os outros `testar-*`.
 */
import * as A from "../lib/alavancado";
import type { DiaConta, PassoRegime } from "../lib/alavancado";
import * as P from "../lib/planoCiclo";
import { GRAU, lerAlerta, patrimonioAoVivo } from "../lib/alertaEstrategia";

let falhas = 0;
function caso(nome: string, ok: boolean, detalhe = "") {
  if (!ok) falhas++;
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}${detalhe ? `  (${detalhe})` : ""}`);
}
const perto = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const DIA = 86_400;
const T0 = Date.UTC(2020, 0, 1) / 1000;

/** Uma série dada pelos fechamentos: abre no fechamento de ontem, máxima e mínima a 0,5% das pontas. */
function serie(fechos: number[], f = 0): DiaConta[] {
  return fechos.map((p, i) => {
    const a = i > 0 ? fechos[i - 1] : p;
    return { t: T0 + i * DIA, abre: a, alta: Math.max(a, p) * 1.005, baixa: Math.min(a, p) * 0.995, fecha: p, baixaLiq: Math.min(a, p) * 0.995, altaLiq: Math.max(a, p) * 1.005, financiamento: f, fonte: "binance" as const };
  });
}
/** O regime: comprado de `de` (na abertura) até `ate` (exclusive), com o passo de amanhã no fim. */
function regime(n: number, de: number, ate = Infinity, parada?: { dia: number; nivel: number }): PassoRegime[] {
  return Array.from({ length: n + 1 }, (_, i) => ({ alta: i >= de && i < ate, parada: parada && parada.dia === i ? parada.nivel : null }));
}
const semCusto: A.Custos = { ...A.CUSTOS, taxaMercado: 0, taxaLimitada: 0, escorregadaMercado: 0, escorregadaParada: 0, impacto: 0, toqueLimitada: 0 };
const opc = { inicio: T0, custos: semCusto, capital: 10_000, aporte: 1_000 };

console.log("\na compra do fundo");
{
  const s = serie(Array(20).fill(50_000));
  const r = P.simularPlano(s, regime(20, 1), P.PLANO_DO_PEDIDO, opc);
  const abre = r.operacoes[0];
  caso("compra na abertura do dia em que o regime vira", abre?.tipo === "abre" && abre.t === T0 + DIA);
  caso("60% do patrimônio a 3x: nocional de 1,8x", perto(abre.nocional, 18_000), abre.nocional.toFixed(2));
  caso("a liquidação: (Q·entrada − caixa) ÷ (Q·(1 − 0,4%))", perto(abre.liquidacao, (18_000 - 10_000) / ((18_000 / 50_000) * 0.996)), abre.liquidacao.toFixed(2));
  caso("os outros 40% ficam na reserva", perto(r.estado.reserva, 4_000), r.estado.reserva.toFixed(2));
}
{
  // A compra parada do ciclo, dentro da vela: a máxima alcança o nível.
  const fechos = [40_000, 40_000, 40_000, 44_000, 44_000];
  const s = serie(fechos);
  const r = P.simularPlano(s, regime(5, 4, Infinity, { dia: 3, nivel: 42_000 }), P.PLANO_DO_PEDIDO, opc);
  const o = r.operacoes[0];
  caso("a compra parada executa no nível, dentro da vela", o?.onde === "vela" && o.t === T0 + 3 * DIA && perto(o.preco, 42_000), o ? `${o.preco}` : "nada");
  caso("e o regime de alta do dia seguinte não compra de novo", r.operacoes.filter((x) => x.tipo === "abre").length === 1);
  const h = P.seComprarNaParada({ qtd: 0, entrada: 0, caixa: 10_000 }, P.PLANO_DO_PEDIDO, 42_000, semCusto);
  caso("`seComprarNaParada` dá a mesma liquidação que o motor", h !== null && perto(h.liquidacao, o.liquidacao), h ? `${h.liquidacao.toFixed(2)} × ${o.liquidacao.toFixed(2)}` : "nulo");
  caso("e a escada a partir do preço da compra", h !== null && perto(h.escada[0].preco, 42_000 * 0.9) && perto(h.escada[0].margem, 0.05 * h.reserva));
}

console.log("\na escada");
{
  // Compra a 50 mil, sobe a 60 mil (topo), cai a 54 mil (−10%) e a 51 mil (−15%).
  const fechos = [50_000, 50_000, 55_000, 60_000, 57_000, 54_000, 53_000, 51_000, 51_000];
  const s = serie(fechos);
  const r = P.simularPlano(s, regime(fechos.length, 1), P.PLANO_DO_PEDIDO, opc);
  const degraus = r.operacoes.filter((o) => o.motivo.startsWith("escada"));
  caso("dois degraus, −10% e −15% do topo de 60 mil", degraus.length === 2 && perto(degraus[0].preco, 54_000) && perto(degraus[1].preco, 51_000), degraus.map((d) => d.preco).join(", "));
  const reservaArmada = 4_000;
  const margem0 = (degraus[0].qtd * degraus[0].preco) / 3;
  caso("o primeiro põe 5% da reserva armada como margem, a 3x", perto(margem0, 0.05 * reservaArmada, 1e-3), margem0.toFixed(2));
  const margem1 = (degraus[1].qtd * degraus[1].preco) / 3;
  caso("o segundo, 10% (da reserva armada, não da que sobrou)", perto(margem1, 0.1 * reservaArmada, 1e-3), margem1.toFixed(2));
}
{
  // No dia da compra a mínima já está 12% abaixo: a escada só vale da vela seguinte.
  const s = serie([50_000, 50_000, 50_000]);
  s[1] = { ...s[1], baixa: 44_000, baixaLiq: 44_000 };
  const r = P.simularPlano(s, regime(3, 1), P.PLANO_DO_PEDIDO, opc);
  caso("na vela da compra a escada não executa", !r.operacoes.some((o) => o.motivo.startsWith("escada")));
}
{
  // Um topo novo rearma: −10% de 60 mil, volta a 61 mil, −10% de novo.
  const fechos = [50_000, 50_000, 60_000, 54_000, 61_000, 54_900, 54_900];
  const s = serie(fechos);
  const r = P.simularPlano(s, regime(fechos.length, 1), P.PLANO_DO_PEDIDO, opc);
  const degraus = r.operacoes.filter((o) => o.motivo.startsWith("escada"));
  caso("o fechamento acima do topo rearma o degrau de −10%", degraus.length === 2 && perto(degraus[1].preco, 61_000 * 0.9), degraus.map((d) => d.preco).join(", "));
}
{
  // O aporte do mês vai para a reserva, e não para a posição.
  const fechos = Array.from({ length: 40 }, () => 50_000);
  const s = serie(fechos);
  const r = P.simularPlano(s, regime(fechos.length, 1), P.PLANO_DO_PEDIDO, opc);
  caso("o aporte do dia 1º entra na reserva", perto(r.estado.reserva, 5_000), r.estado.reserva.toFixed(2));
  caso("e a posição continua a da compra", r.operacoes.length === 1);
}

console.log("\na venda e a vendida");
{
  const fechos = [50_000, 50_000, 60_000, 60_000, 50_000, 40_000, 40_000];
  const s = serie(fechos);
  const r = P.simularPlano(s, regime(fechos.length, 1, 4), { ...P.PLANO_DO_PEDIDO, escada: [] }, opc);
  const venda = r.operacoes.find((o) => o.t === T0 + 4 * DIA)!;
  caso("o sinal de topo vende tudo na abertura e abre a vendida", venda?.onde === "abertura" && venda.qtd < 0 && r.estado.fase === "vendido");
  caso("a vendida é 0,5x o patrimônio", perto(venda.nocional / venda.patrimonio, 0.5, 1e-3), (venda.nocional / venda.patrimonio).toFixed(4));
  const semVenda = P.simularPlano(s, regime(fechos.length, 1, 4), { ...P.PLANO_DO_PEDIDO, escada: [], vende: false }, opc);
  caso("sem venda, segura a comprada", semVenda.estado.fase === "comprado" && semVenda.operacoes.length === 1);
  const dolar = P.simularPlano(s, regime(fechos.length, 1, 4), { ...P.PLANO_DO_PEDIDO, escada: [], vendida: 0 }, opc);
  caso("vendida zero: fica em dólar", dolar.estado.fase === "fora" && dolar.estado.qtd === 0);
}
{
  // Começando no urso, a vendida não abre: ela é do sinal de venda, não do começo.
  const s = serie(Array(10).fill(50_000));
  const r = P.simularPlano(s, regime(10, 99), P.PLANO_DO_PEDIDO, opc);
  caso("começando no urso, fica em dólar até a compra", r.operacoes.length === 0 && r.estado.fase === "fora");
}

console.log("\na liquidação, a guarda e o corte");
{
  // Cai 4% ao dia: 3x com a escada inteira liquida.
  const fechos = Array.from({ length: 40 }, (_, i) => (i < 2 ? 50_000 : 50_000 * 0.96 ** (i - 1)));
  const s = serie(fechos);
  const r = P.simularPlano(s, regime(fechos.length, 1), { ...P.PLANO_DO_PEDIDO, fracaoCompra: 1 }, opc);
  const liq = r.operacoes.find((o) => o.tipo === "liquidada");
  caso("100% a 3x numa queda de 70%: liquidada", r.liquidacoes === 1 && liq !== undefined);
  caso("liquidada, a conta vai a zero", liq !== undefined && r.curva.find((c) => c.t === liq.t)!.patrimonio === 0);
  const comCorte = P.simularPlano(s, regime(fechos.length, 1), { ...P.PLANO_DO_PEDIDO, fracaoCompra: 1, corte: 0.2 }, opc);
  caso("com o corte a 20% da liquidação: não liquida", comCorte.liquidacoes === 0 && comCorte.cortes > 0, `${comCorte.cortes} cortes`);
  const c = comCorte.operacoes.find((o) => o.tipo === "corte")!;
  caso("o corte devolve a liquidação a 50% do preço", c.liquidacao <= 0.5 * c.preco * (1 + 1e-6), `${c.liquidacao.toFixed(0)} × ${c.preco.toFixed(0)}`);
}
{
  // A guarda: com 50%, a compra encolhe até a liquidação ficar 50% abaixo.
  const s = serie(Array(5).fill(50_000));
  const r = P.simularPlano(s, regime(5, 1), { ...P.PLANO_DO_PEDIDO, fracaoCompra: 1, guarda: 0.5 }, opc);
  const o = r.operacoes[0];
  caso("guarda de 50%: a liquidação da compra fica a 50% do preço", perto(o.liquidacao, 25_000, 1e-4), o.liquidacao.toFixed(2));
  caso("e o nocional encolhe de 3x para ~2x", o.nocional < 30_000 && o.nocional > 19_000, o.nocional.toFixed(0));
}

console.log("\ncausalidade");
{
  const fechos = Array.from({ length: 60 }, (_, i) => 50_000 * (1 + 0.2 * Math.sin(i / 5)));
  const s = serie(fechos, 0.0003);
  const reg = regime(60, 1, 40);
  const r = P.simularPlano(s, reg, P.PLANO_DO_PEDIDO, opc);
  const s2 = s.map((d, i) => (i >= 30 ? { ...d, alta: d.alta * 3, baixa: d.baixa / 3, fecha: d.fecha * 2, baixaLiq: d.baixaLiq / 3, altaLiq: d.altaLiq * 3 } : d));
  const r2 = P.simularPlano(s2, reg, P.PLANO_DO_PEDIDO, opc);
  const ate = T0 + 29 * DIA;
  const iguais = r.curva.filter((c) => c.t <= ate).every((c, i) => c.patrimonio === r2.curva[i].patrimonio && c.liquidacao === r2.curva[i].liquidacao || (Number.isNaN(c.liquidacao) && Number.isNaN(r2.curva[i].liquidacao)));
  caso("mexer nas velas a partir do dia 30 não muda nada antes dele", iguais);
  caso("o financiamento é cobrado do comprado", r.pago.financiamento > 0, r.pago.financiamento.toFixed(2));
}

console.log("\nas ordens de amanhã");
{
  const fechos = [50_000, 50_000, 60_000, 60_000];
  const s = serie(fechos);
  const r = P.simularPlano(s, regime(fechos.length, 1), { ...P.PLANO_DO_PEDIDO, corte: 0.2 }, opc);
  const escada = r.amanha.noLivro.filter((o) => o.tipo === "escada");
  caso("os cinco degraus no livro, do topo de 60 mil", escada.length === 5 && perto(escada[0].preco, 54_000) && perto(escada[4].preco, 42_000), escada.map((o) => Math.round(o.preco)).join(", "));
  caso("o corte e a liquidação no livro", r.amanha.noLivro.some((o) => o.tipo === "corte") && r.amanha.noLivro.some((o) => o.tipo === "liquidação"));
  const urso = P.simularPlano(s, [...regime(fechos.length, 99).slice(0, fechos.length), { alta: false, parada: 70_000 }], P.PLANO_DO_PEDIDO, opc);
  caso("no urso, a compra parada de amanhã no livro", urso.amanha.noLivro.some((o) => o.tipo === "compra parada" && o.preco === 70_000));
}

console.log("\nas fases: a acumulação, o piso do ciclo e o aporte à vista");
{
  // A mesma queda de 10% do topo, no dia 3 (dentro de 5 dias da compra) e no dia 11 (fora).
  const cedo = [50_000, 50_000, 60_000, 54_000, 54_000];
  const tarde = [50_000, 50_000, ...Array(9).fill(60_000), 54_000, 54_000];
  const degraus = (f: number[], acumulacaoDias: number | null) =>
    P.simularPlano(serie(f), regime(f.length, 1), { ...P.PLANO_DO_PEDIDO, acumulacaoDias }, opc).operacoes.filter((o) => o.motivo.startsWith("escada")).length;
  caso("dentro da acumulação, a escada compra", degraus(cedo, 5) === 1);
  caso("fora dela, não", degraus(tarde, 5) === 0 && degraus(tarde, null) === 1, `${degraus(tarde, 5)} × ${degraus(tarde, null)}`);
  const r = P.simularPlano(serie(tarde), regime(tarde.length, 1), { ...P.PLANO_DO_PEDIDO, acumulacaoDias: 5 }, opc);
  caso("e os degraus somem do livro de amanhã", !r.amanha.noLivro.some((o) => o.tipo === "escada"));
}
{
  // A escada só com os aportes: na queda logo depois da compra o pote está vazio; dois meses depois, com dois aportes, ela compra.
  const cedo = [50_000, 50_000, 60_000, 54_000, 54_000];
  const tarde = [50_000, ...Array(65).fill(60_000), 54_000, 54_000];
  const so = (f: number[]) => P.simularPlano(serie(f), regime(f.length, 1), { ...P.PLANO_DO_PEDIDO, escadaDoAporte: "aporte" }, opc);
  const escada = (x: P.ResultadoPlano) => x.operacoes.filter((o) => o.motivo.startsWith("escada"));
  caso("escada só com os aportes: sem aporte desde a compra, não compra", escada(so(cedo)).length === 0);
  const t = escada(so(tarde));
  const margem = t.length ? (t[0].qtd * t[0].preco) / 3 : NaN;
  caso("com aportes, o degrau põe 5% do que eles juntaram, não da reserva", t.length === 1 && margem > 0 && margem <= 0.05 * 3 * 1_000 * 1.01, margem.toFixed(2));
}
{
  // Compra a 10 mil (o fundo do ciclo, a mínima de antes, é 9.950), sobe a 100 mil, e um degrau de toda a reserva a 90 mil.
  const f = [10_000, 10_000, 20_000, 40_000, 70_000, 100_000, 90_000, 90_000];
  const regras: P.RegrasPlano = { ...P.PLANO_DO_PEDIDO, escada: [{ queda: 0.1, fracao: 1 }] };
  const sem = P.simularPlano(serie(f), regime(f.length, 1), regras, opc);
  const com = P.simularPlano(serie(f), regime(f.length, 1), { ...regras, piso: true }, opc);
  const liq = (x: P.ResultadoPlano) => x.operacoes.filter((o) => o.motivo.startsWith("escada"))[0]?.liquidacao ?? NaN;
  caso("sem o piso, o degrau leva a liquidação acima do fundo do ciclo", liq(sem) > 9_950, liq(sem).toFixed(0));
  caso("com ele, o degrau encolhe até a liquidação ficar no fundo", perto(liq(com), 9_950, 1e-4) && com.estado.piso === 9_950, `${liq(com).toFixed(2)}, piso ${com.estado.piso}`);
  caso("e compra menos", com.estado.qtd < sem.estado.qtd);
}
{
  // Três meses parados a 50 mil, comprado do dia 1, acumulação de 5 dias, metade do aporte à vista.
  const f = Array(70).fill(50_000);
  const r = P.simularPlano(serie(f), regime(70, 1), { ...P.PLANO_DO_PEDIDO, acumulacaoDias: 5, aporteAVista: 0.5 }, opc);
  caso("fora da acumulação, metade do aporte compra BTC à vista", perto(r.estado.aVista, (2 * 500 * (1 - P.TAXA_A_VISTA)) / 50_000), r.estado.aVista.toFixed(6));
  caso("o à vista conta no patrimônio", perto(r.final, r.estado.patrimonio + r.estado.aVista * 50_000), `${r.final.toFixed(2)}`);
  const ano = P.simularPlano(serie(f), regime(70, 1), { ...P.PLANO_DO_PEDIDO, acumulacaoDias: 365, aporteAVista: 0.5 }, opc);
  caso("dentro da acumulação, o aporte inteiro vai para a conta", ano.estado.aVista === 0);
  const urso = P.simularPlano(serie(f), regime(70, 99), { ...P.PLANO_DO_PEDIDO, acumulacaoDias: 365, aporteAVista: 0.5 }, opc);
  caso("fora da comprada também (no urso)", urso.estado.aVista > 0);
}
{
  // Liquidação: comprado a 50 mil e um tombo de 60% na mesma vela; o à vista sobrevive.
  const f = [...Array(40).fill(50_000), 20_000, 20_000];
  const r = P.simularPlano(serie(f), regime(f.length, 1), { ...P.PLANO_DO_PEDIDO, acumulacaoDias: 5, aporteAVista: 1 }, opc);
  caso("a conta é liquidada", r.liquidacoes === 1);
  caso("e o BTC à vista fica", r.estado.aVista > 0 && perto(r.final, r.estado.patrimonio + r.estado.aVista * 20_000), `${r.estado.aVista.toFixed(6)} BTC`);
}

{
  // A estratégia do ciclo de 2026: as três contas e a hipótese da compra.
  caso("a estratégia tem as três contas", P.ESTRATEGIA_2026.map((c) => c.id).join() === "semEscada,aportes,aportesCorte");
  const h = P.seComprarNaParada({ qtd: 0, entrada: 0, caixa: 10_000 }, P.ESTRATEGIA_2026[1].regras, 50_000)!;
  caso("com a escada dos aportes, a hipótese não põe a reserva nos degraus", h.escada.length === 5 && h.escada.every((e) => e.margem === 0));
  const h0 = P.seComprarNaParada({ qtd: 0, entrada: 0, caixa: 10_000 }, P.PLANO_DO_PEDIDO, 50_000)!;
  caso("e a do pedido põe", h0.escada[0].margem > 0);
}
{
  // O alerta: a régua da página e do Telegram.
  caso("sem nível, sem ordem", lerAlerta(null, { alta: 50, ultimo: 50 }).estado === "sem ordem");
  caso("NaN no nível não vira ordem", lerAlerta(NaN, { alta: 50, ultimo: 50 }).estado === "sem ordem");
  caso("a máxima no nível executa", lerAlerta(100, { alta: 100, ultimo: 90 }).estado === "executou");
  caso("a 2% do nível está perto", lerAlerta(100, { alta: 98, ultimo: 98 }).estado === "perto");
  caso("a 10% está longe", lerAlerta(100, { alta: 91, ultimo: 90.9 }).estado === "longe");
  caso("sem vela não diz perto", lerAlerta(100, null).estado === "longe" && lerAlerta(100, null).falta === null);
  caso("vela com NaN não diz executou", lerAlerta(100, { alta: NaN, ultimo: 99 }).estado === "longe");
  caso("os graus sobem", GRAU.longe < GRAU.perto && GRAU.perto < GRAU.executou);
}
{
  // O patrimônio ao vivo da carteira do zero.
  const fora = { agora: { qtd: 0, entrada: 0, caixa: 10_000 }, seComprar: { qtd: 0.36, preco: 50_000, patrimonio: 9_990 } };
  caso("em dólar, o patrimônio é o caixa", patrimonioAoVivo(fora, 50_000, { alta: 49_000, ultimo: 48_000 })?.v === 10_000);
  const c = patrimonioAoVivo(fora, 50_000, { alta: 50_100, ultimo: 51_000 })!;
  caso("a máxima passou do nível: a conta é a da compra", c.comprou && perto(c.v, 9_990 + 0.36 * 1_000));
  caso("sem nível, a compra não conta", !patrimonioAoVivo(fora, null, { alta: 99_999, ultimo: 99_999 })!.comprou);
  const dentro = { agora: { qtd: 1, entrada: 50_000, caixa: 20_000 }, seComprar: null };
  caso("comprado, marca pelo último negócio", patrimonioAoVivo(dentro, null, { alta: 52_000, ultimo: 51_000 })?.v === 21_000);
  caso("comprado sem vela não inventa preço", patrimonioAoVivo(dentro, null, null) === null);
  caso("sem conta, nulo", patrimonioAoVivo({ agora: null, seComprar: null }, 1, { alta: 2, ultimo: 2 }) === null);
}

console.log("\no tamanho pela volatilidade (19/12)");
{
  const dia = (k: number, f: number): DiaConta => ({ t: k * 86400, abre: f, alta: f, baixa: f, fecha: f, baixaLiq: f, altaLiq: f, financiamento: 0, fonte: "binance" });
  // Alterna ±1% ao dia: desvio diário de ~1%, anual de ~19%.
  const serie = Array.from({ length: 80 }, (_, k) => dia(k, 100 * (k % 2 ? 1.01 : 1)));
  const v = P.volatilidadeAnual(serie, 70, 60);
  caso("lê a volatilidade anual dos dias antes", v !== null && Math.abs(v - 0.19) < 0.01, `${v}`);
  caso("sem dias suficientes, nulo", P.volatilidadeAnual(serie, 30, 60) === null);
  const fixa = Array.from({ length: 80 }, (_, k) => dia(k, 100));
  caso("preço parado não vira volatilidade zero (nulo)", P.volatilidadeAnual(fixa, 70, 60) === null);
  // O próprio dia fica de fora: um salto no dia i não muda a leitura dele.
  const salto = serie.map((d, k) => (k === 70 ? dia(k, 300) : d));
  caso("o dia da compra fica de fora", P.volatilidadeAnual(salto, 70, 60) === v);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntodos os casos passaram");
if (falhas) process.exit(1);
