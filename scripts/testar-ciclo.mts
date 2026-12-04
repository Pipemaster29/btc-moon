/**
 * Os casos-limite do padrão dos 1.064 / 364 dias (`lib/cicloBtc.ts`), sem tocar
 * em rede. Sai com código diferente de zero quando algum falha.
 *
 * O que mais importa travar: nenhuma decisão olha o futuro (mexer nos dias
 * depois de uma operação não muda a operação), o fundo que é perdido vira
 * "fundo falso" e a data anda para frente, e o calendário literal cai nas
 * datas do post. E, desde 03/12, como um trader de verdade: só vela fechada
 * decide, a ordem do fechamento sai na ABERTURA seguinte, a decisão do último
 * dia fica pendente, e a vendida de um dia foi decidida na véspera. E, desde
 * 04/12, a compra PARADA: o nível sai do último fechamento, executa dentro da
 * vela que o alcança, no nível ou na abertura que já abre acima, e a vendida
 * fecha no mesmo preço. E a zona dos 364 dias: cada gatilho é uma ordem que
 * existia antes da vela, o medo é o da véspera, e nada compra antes da data.
 * E o MOTIVO de cada operação, que a tela desenha: o extremo, o nível cruzado
 * e o fechamento que decidiu são os que a regra leu naquele dia.
 *
 * Rode com: npm run testar-ciclo
 */
import { ajusteDoDia, ajustesDePotencia, cvddDiario, GENESE, multiploDeVolume, percentilDoPreco, precoDoPercentil } from "../lib/sinaisDoFundo";
import { cicloAoVivo, comNegocio, diasDasHoras, fundirVelas, juntarDias, type VelaHora, type VelaViva } from "../lib/velaDeHoje";
import { montarGraficoCiclo, type GraficoCiclo } from "../lib/graficoCiclo";
import { agendaDaPublicada, agendaParaOutraMoeda, simularZona, type FontesZona, type RegrasZona, diasDasVelas, agendaDasDatas, simularExposicao, REGRAS_CICLO, REGRAS_VENDIDA, emaDiaria, financiamentoDiario, simularComVendida, quedaMaxima, simularAdaptativo, simularCalendario, simularMedia, type DiaBtc, type RegrasCiclo } from "../lib/cicloBtc";

let falhas = 0;
function confere(nome: string, ok: boolean, obtido: string): void {
  if (!ok) falhas++;
  console.log(`  ${nome.padEnd(66)} ${obtido.padEnd(30)} ${ok ? "ok" : "← FALHOU"}`);
}

const DIA = 86_400;
const T0 = Date.UTC(2020, 0, 1) / 1000;
/**
 * Regras pequenas para os testes caberem em poucos dias: fundo em 10, topo em
 * 20, só pelos 20%, e a compra decidida no FECHAMENTO — a ordem parada
 * (`naVela`) tem a seção dela, `RV`.
 */
const R: RegrasCiclo = { ...REGRAS_CICLO, diasAteFundo: 10, diasAteTopo: 20, custo: 0, compra: "subida", venda: "queda", naVela: false, escorregada: 0 };
const RV: RegrasCiclo = { ...R, naVela: true };
const SEM = { t: T0, preco: 100 };

/** Uma série a partir de fechamentos; máxima e mínima iguais ao fechamento. */
function serie(fechos: number[]): DiaBtc[] {
  return fechos.map((f, i) => ({ t: T0 + i * DIA, alta: f, baixa: f, fecho: f }));
}
const dia = (t: number) => Math.round((t - T0) / DIA);

console.log("\na busca só abre na data");
{
  // Cai até o dia 5 (antes da busca), sobe 30% no dia 6. A busca abre no dia 10.
  const s = serie([100, 90, 80, 70, 60, 50, 65, 66, 67, 68, 69, 70, 84, 90]);
  const r = simularAdaptativo(s, R, SEM);
  confere("o repique antes da abertura não compra", r.marcas.every((m) => dia(m.t) >= 10), r.marcas.map((m) => dia(m.t)).join(",") || "nenhuma");
  confere("o fundo conta só da abertura (69 no dia 10)", r.extremos[0]?.preco === 69, String(r.extremos[0]?.preco));
  const c = r.marcas[0];
  confere("decide no fechamento 20% acima (84 ≥ 82,8, dia 12)", c?.tipo === "compra" && dia(c.decidida) === 12, `${c?.tipo} decidida no dia ${dia(c?.decidida ?? 0)}`);
  confere("e compra na abertura do dia 13, não no fechamento que viu", dia(c?.t ?? 0) === 13 && c.preco === 84, `dia ${dia(c?.t ?? 0)} a ${c?.preco}`);
}

console.log("\no fundo anda para frente");
{
  // Abre no dia 10 a 80, cai a 60 no 13 sem repique de 20%, sobe a 71 (sem confirmar: 71 < 72), afunda a 50 no 16, sobe a 61.
  const s = serie([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 80, 75, 70, 60, 70, 71, 50, 55, 61]);
  const r = simularAdaptativo(s, R, SEM);
  confere("o candidato é a mínima nova (50, dia 16)", r.extremos[0]?.preco === 50 && dia(r.extremos[0].t) === 16, `${r.extremos[0]?.preco} dia ${dia(r.extremos[0]?.t ?? 0)}`);
  const pe = r.estado.pendente;
  confere("decidida no último dia (61 ≥ 60, dia 18): ordem pendente", r.marcas.length === 0 && pe?.tipo === "compra" && dia(pe.decidida) === 18, `${r.marcas.length} operação(ões), pendente ${pe?.tipo} dia ${dia(pe?.decidida ?? 0)}`);
  confere("e a carteira não anda até a abertura chegar", r.estado.comprado === false && r.final === 10_000, `${r.estado.comprado} ${r.final}`);
}

console.log("\no fundo falso");
{
  // Compra no 12 (fundo 50 do dia 10), perde o fundo no 14 e vende; novo fundo 40 no 15, recompra no 16.
  const s = serie([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 50, 55, 61, 52, 49, 40, 48, 49]);
  const r = simularAdaptativo(s, R, SEM);
  const tipos = r.marcas.map((m) => `${m.tipo}@${dia(m.t)}`).join(" ");
  confere("compra, fundo falso, compra — cada uma na abertura seguinte", tipos === "compra@13 fundo falso@15 compra@17", tipos);
  confere("sobra um fundo só, o novo (40)", r.extremos.length === 1 && r.extremos[0].preco === 40, r.extremos.map((e) => e.preco).join(","));
  confere("e a contagem do topo parte dele", r.estado.ancora.preco === 40 && r.estado.procurando === "topo", `${r.estado.ancora.preco} ${r.estado.procurando}`);
  const mf = r.marcas[1]?.motivo;
  confere("motivo do fundo falso: fechou a 49 abaixo do fundo de 50 (dia 10)", mf?.regra === "fundo falso" && mf.extremo.preco === 50 && dia(mf.extremo.t) === 10 && mf.nivel === 50 && mf.fecho === 49 && mf.abriu === null, JSON.stringify(mf && { ...mf, extremo: mf.extremo.preco }));
}

console.log("\no topo e o topo falso");
{
  // Fundo 50 no dia 10, compra no 12. Topo abre no 30. Sobe a 200 no 31, cai a 160 no 33 (vende).
  // Depois passa de 200 no 35: topo falso, recompra.
  const f = [...new Array(10).fill(100), 50, 55, 61, ...new Array(17).fill(100), 150, 200, 180, 160, 170, 210];
  const r = simularAdaptativo(serie(f), R, SEM);
  const tipos = r.marcas.map((m) => `${m.tipo}@${dia(m.t)}`).join(" ");
  confere("compra, venda no −20%; o topo falso do último dia fica pendente", tipos === "compra@13 venda@34" && r.estado.pendente?.tipo === "topo falso", `${tipos} + ${r.estado.pendente?.tipo}`);
  confere("e a busca já é a do topo de novo", r.estado.procurando === "topo", `${r.estado.procurando}`);
  const mv = r.marcas[1]?.motivo;
  confere("motivo da venda: máxima 200 (dia 31), fechou 160 ≤ 160, busca aberta no 30", mv?.regra === "queda" && mv.extremo.preco === 200 && dia(mv.extremo.t) === 31 && mv.nivel === 160 && mv.fecho === 160 && dia(mv.abriu ?? 0) === 30, JSON.stringify(mv && { ...mv, extremo: mv.extremo.preco }));
  const l33 = r.dias?.find((x) => dia(x.t) === 33);
  confere("no dia 33 a linha guarda a busca do topo, a máxima e o nível", l33?.procura === "topo" && l33.ref === 200 && l33.nivel === 160, `${l33?.procura} ${l33?.ref} ${l33?.nivel}`);
  const vf = simularAdaptativo(serie([...f, 215]), R, SEM).marcas.find((m) => m.tipo === "topo falso")?.motivo;
  confere("motivo do topo falso: fechou a 210 acima do topo de 200", vf?.regra === "topo falso" && vf.extremo.preco === 200 && vf.nivel === 200 && vf.fecho === 210, JSON.stringify(vf && { ...vf, extremo: vf.extremo.preco }));
  // A vendida que esse topo falso fecha: aberta na abertura de 34, fechada na abertura de 36.
  const v = simularComVendida(serie([...f, 215]), R, { ...REGRAS_VENDIDA, custoLado: 0 }, () => 0, SEM);
  const pv = v.pernas[0];
  confere("a vendida fecha na abertura SEGUINTE ao topo falso (36, a 210)", pv !== undefined && dia(pv.de) === 34 && pv.ate !== null && dia(pv.ate) === 36 && pv.saida === 210, pv ? `de ${dia(pv.de)} a ${pv.ate === null ? "—" : dia(pv.ate)}, saída ${pv.saida}` : "nenhuma");
}

console.log("\nnão olha o futuro");
{
  const base = [...new Array(10).fill(100), 50, 55, 61, ...new Array(17).fill(100), 150, 200, 180, 160];
  const a = simularAdaptativo(serie([...base, 10, 10, 10]), R, SEM);
  const b = simularAdaptativo(serie([...base, 1000, 1000, 1000]), R, SEM);
  const ate = (r: typeof a) => r.marcas.filter((m) => dia(m.t) < base.length).map((m) => `${m.tipo}@${dia(m.t)}:${m.preco}`).join(" ");
  confere("as operações até o dia 33 não dependem do que vem depois", ate(a) === ate(b), ate(a));
}

console.log("\no calendário do post");
{
  const s = serie(new Array(80).fill(100));
  const r = simularCalendario(s, R, SEM);
  const ds = r.marcas.map((m) => dia(m.t)).join(",");
  confere("compra +10, vende +20 depois, compra +10 depois", ds === "10,30,40,60,70", ds);
}

console.log("\na EMA");
{
  const e = emaDiaria(serie([1, 2, 3, 4, 5]), 3);
  confere("NaN até ter n dias; semente é a média simples", Number.isNaN(e[1]) && e[2] === 2, e.map((v) => v.toFixed(2)).join(","));
  confere("depois, k = 2/(n+1): 4·0,5 + 2·0,5 = 3", e[3] === 3 && e[4] === 4, `${e[3]}, ${e[4]}`);
  const a = emaDiaria(serie([1, 2, 3, 4, 5, 999]), 3);
  confere("o dia seguinte não muda a EMA de hoje", a[4] === e[4], String(a[4]));
}

console.log("\na venda pelo primeiro sinal");
{
  // EMA de 5 dias. Fundo 50 no dia 10, compra no 12 (61). Topo abre no 30, com o preço em 200 há dias;
  // cai a 190 no 31: abaixo da EMA (~200) e longe dos 20% — a venda "primeiro" sai aqui, a "queda" não.
  const f = [...new Array(10).fill(100), 50, 55, 61, ...new Array(18).fill(200), 190, 180, 150];
  const primeiro = simularAdaptativo(serie(f), { ...R, emaDias: 5, venda: "primeiro" }, SEM);
  const queda = simularAdaptativo(serie(f), { ...R, emaDias: 5, venda: "queda" }, SEM);
  const vp = primeiro.marcas.find((m) => m.tipo === "venda");
  const vq = queda.marcas.find((m) => m.tipo === "venda");
  confere("\"primeiro\" decide no fechamento abaixo da EMA (31), sai no 32", vp !== undefined && dia(vp.decidida) === 31 && dia(vp.t) === 32, vp ? `decidida ${dia(vp.decidida)}, saiu ${dia(vp.t)}` : "não vendeu");
  confere("\"queda\" espera os 20% (160 no 33, o último: pendente)", vq === undefined && queda.estado.pendente?.tipo === "venda" && dia(queda.estado.pendente.decidida) === 33, `pendente ${queda.estado.pendente?.tipo ?? "nenhuma"}`);
  // A compra pela média: dentro da janela, o primeiro fechamento acima da EMA compra, mesmo sem os 20%.
  const g = [...new Array(10).fill(100), 80, 70, 72, 80];
  const m = simularAdaptativo(serie(g), { ...R, emaDias: 3, compra: "media" }, SEM);
  confere("compra \"media\" no 1º fechamento acima da EMA (13, pendente)", m.estado.pendente?.tipo === "compra" && dia(m.estado.pendente.decidida) === 13, `pendente ${m.estado.pendente?.tipo ?? "nenhuma"}`);
  const amb = simularAdaptativo(serie(g), { ...R, emaDias: 3, compra: "ambos" }, SEM);
  confere("\"ambos\" ainda espera os 20% (80 < 84)", amb.marcas.length === 0, String(amb.marcas.length));
}

console.log("\na média sozinha");
{
  const c = simularMedia(serie([10, 10, 10, 12, 13, 9, 8, 11, 11]), 3, 0, SEM);
  confere("compra acima, vende abaixo, compra de novo: 3 operações", c.operacoes === 3, String(c.operacoes));
  const d = simularMedia(serie([10, 10, 10, 12, 13, 9, 8, 11]), 3, 0, SEM);
  confere("a decisão do último dia ainda não saiu: 2", d.operacoes === 2, String(d.operacoes));
}

console.log("\na vendida");
{
  // Fundo 50 no dia 10, compra no 12, topo 200 no 31, vende a 160 no 33 (−20%). Daí cai a 80 e fica.
  const f = [...new Array(10).fill(100), 50, 55, 61, ...new Array(18).fill(100), 200, 180, 160, 120, 100, 80, 80, 80];
  const V = { ...REGRAS_VENDIDA, custoLado: 0 };
  const sem = simularComVendida(serie(f), R, { ...V, alavancagem: 0 }, () => 0, SEM);
  const com = simularComVendida(serie(f), R, V, () => 0, SEM);
  const p = com.pernas[0];
  confere("abre na abertura seguinte à venda (dia 34, a 160)", p !== undefined && dia(p.de) === 34 && p.entrada === 160, p ? `dia ${dia(p.de)} a ${p.entrada}` : "nenhuma");
  confere("1x de 160 a 80 = +50% do patrimônio", Math.abs(com.final / sem.final - 1.5) < 1e-9, (com.final / sem.final).toFixed(4));
  const recebe = simularComVendida(serie(f), R, V, () => 0.001, SEM);
  confere("financiamento positivo: o vendido recebe", recebe.final > com.final, `${(recebe.final / com.final).toFixed(4)}`);
  const doisx = simularComVendida(serie(f), R, { ...V, alavancagem: 2 }, () => 0, SEM);
  confere("2x de 160 a 80 = +100%", Math.abs(doisx.final / sem.final - 2) < 1e-9, (doisx.final / sem.final).toFixed(4));
  // Liquidação: 3x vendido a 160 e o preço vai a 220 (+37,5%): a margem acaba antes.
  const g = [...new Array(10).fill(100), 50, 55, 61, ...new Array(18).fill(100), 200, 180, 160, 190, 220, 100];
  const liq = simularComVendida(serie(g), R, { ...V, alavancagem: 3 }, () => 0, SEM);
  confere("3x com +37,5% contra é liquidado", liq.pernas[0]?.liquidada === true, String(liq.pernas[0]?.liquidada));
  confere("liquidado é patrimônio zero, e não reabre", liq.final === 0 && liq.pernas.length === 1, `${liq.final}, ${liq.pernas.length} perna(s)`);
  const umx = simularComVendida(serie(g), R, V, () => 0, SEM);
  confere("o mesmo caminho a 1x não liquida", umx.pernas.every((x) => !x.liquidada) && umx.final > 0, umx.final.toFixed(0));
  // A compra fecha a vendida: fundo 80 e repique de 20% (dia 41+).
  const h = [...f, 80, 80, 80, 80, 97];
  const espera = simularComVendida(serie(h), R, V, () => 0, SEM);
  confere("a compra decidida no último dia ainda não fechou a vendida", espera.pernas[0]?.ate === null, `ate ${espera.pernas[0]?.ate}`);
  const fecha = simularComVendida(serie([...h, 100]), R, V, () => 0, SEM);
  confere("e fecha na abertura seguinte, junto com a compra", fecha.pernas[0]?.ate !== null && fecha.pernas[0].saida === 97 && fecha.base.marcas.at(-1)?.t === fecha.pernas[0].ate, `saída ${fecha.pernas[0]?.saida}`);
  // O primeiro dia das cobranças é parcial (a Binance começa às 08h de 10/09/2019) e fica com a suposição.
  const fd = financiamentoDiario([{ t: 86_400_000 * 10 + 1000, r: 0.0005 }, { t: 86_400_000 * 11 + 1000, r: 0.0001 }, { t: 86_400_000 * 11 + 9000, r: 0.0002 }], -0.0003);
  confere("financiamento: soma das cobranças do dia", Math.abs(fd(86_400 * 11) - 0.0003) < 1e-12, String(fd(86_400 * 11)));
  confere("antes do perpétuo e no 1º dia parcial: a suposição", fd(86_400 * 5) === -0.0003 && fd(86_400 * 10) === -0.0003, `${fd(86_400 * 5)}, ${fd(86_400 * 10)}`);
}

console.log("\nas datas fixas");
{
  const sobe = serie([100, 150, 200]);
  const c = simularExposicao(sobe, [{ t: T0, alvo: 1 }], () => 0, 0, T0);
  confere("comprado de 100 a 200: dobra", c.final === 20_000, String(c.final));
  const v = simularExposicao(serie([100, 80, 50]), [{ t: T0, alvo: -1 }], () => 0, 0, T0);
  confere("vendido 1x de 100 a 50: +50%", Math.abs(v.final - 15_000) < 1e-6, v.final.toFixed(2));
  const q = simularExposicao(serie([100, 150, 205, 100]), [{ t: T0, alvo: -1 }], () => 0, 0, T0);
  confere("vendido 1x com +105% contra: liquidado e fica zero", q.final === 0, String(q.final));
  const meio = simularExposicao(serie([100, 200]), [{ t: T0, alvo: 0.5 }], () => 0, 0, T0);
  confere("meio comprado de 100 a 200: +50%", meio.final === 15_000, String(meio.final));
  const varias = simularExposicao(serie([100, 100, 120]), [{ t: T0 - 3 * DIA, alvo: 1 }, { t: T0 - 2 * DIA, alvo: -1 }, { t: T0 - DIA, alvo: 1 }], () => 0, 0.001, T0);
  confere("três ordens vencidas no mesmo dia viram uma só, a última", varias.operacoes.length === 1 && varias.operacoes[0].alvo === 1, `${varias.operacoes.length} ordem(ns)`);
  confere("e pagam uma taxa só", Math.abs(varias.operacoes[0].custo - 9.99) < 0.01, varias.operacoes[0].custo.toFixed(2));
  const ag = agendaDasDatas([{ tipo: "topo", t: T0, conhecidoEm: T0 }, { tipo: "fundo", t: T0 + 20 * DIA, conhecidoEm: T0 + 25 * DIA }], {
    ateFundo: 10,
    ateTopo: 3,
    faixa: 2,
    parcelas: 3,
    vendida: true,
  });
  const lido = ag.map((a) => `${dia(a.t)}:${a.alvo.toFixed(2)}`).join(" ");
  confere("compra em 3 parcelas (8, 10, 12), a 1ª saindo do caixa", lido.startsWith("8:0.33 10:0.67 12:1.00"), lido);
  confere("parcela antes de o fundo ser conhecido sai na abertura seguinte (26)", lido.endsWith("26:0.33 26:-0.33 26:-1.00"), lido);
}

console.log("\ncomo um trader de verdade");
{
  // A vela de hoje, aberta, não decide nada.
  const velas = [0, 1, 2].map((i) => ({ time: T0 + i * DIA, open: 100, high: 100, low: 100, close: 100 }));
  const fechados = diasDasVelas(velas, T0 + 2 * DIA + 3600);
  confere("a vela do dia corrente sai; a de ontem, que fechou, fica", fechados.length === 2 && dia(fechados.at(-1)!.t) === 1, `${fechados.length} dias`);
  confere("e às 00h do dia seguinte ela entra", diasDasVelas(velas, T0 + 3 * DIA).length === 3, String(diasDasVelas(velas, T0 + 3 * DIA).length));
  // A abertura do dia seguinte salta de 84 para 95: a compra é a 95, não ao fechamento que a decidiu.
  const s = serie([100, 90, 80, 70, 60, 50, 65, 66, 67, 68, 69, 70, 84, 90]);
  s[13] = { ...s[13], abre: 95 };
  const r = simularAdaptativo(s, R, SEM);
  confere("o salto entre o fechamento e a abertura é do trader (95)", r.marcas[0]?.preco === 95, String(r.marcas[0]?.preco));
  const e = simularExposicao(serie([100, 100, 100]).map((d, i) => (i === 1 ? { ...d, abre: 110 } : d)), [{ t: T0 + DIA, alvo: 1 }], () => 0, 0, T0);
  confere("a agenda também sai na abertura (110)", e.operacoes[0]?.preco === 110, String(e.operacoes[0]?.preco));
}

console.log("\na compra parada, dentro da vela");
{
  /** Uma vela com abertura, máxima, mínima e fechamento próprios. */
  const v = (i: number, abre: number, alta: number, baixa: number, fecho: number): DiaBtc => ({ t: T0 + i * DIA, abre, alta, baixa, fecho });
  const antes = (n: number) => Array.from({ length: n }, (_, i) => v(i, 100, 100, 100, 100));
  // A busca abre no dia 10; mínima 69 → a compra parada fica em 82,8 desde o fechamento do dia 10.
  const base = [...antes(10), v(10, 80, 80, 69, 70), v(11, 70, 75, 70, 74)];
  const r = simularAdaptativo([...base, v(12, 76, 85, 75, 84), v(13, 84, 90, 84, 90)], RV, SEM);
  const c = r.marcas[0];
  confere("executa na vela que alcança o nível (dia 12, a 82,8)", c !== undefined && dia(c.t) === 12 && Math.abs(c.preco - 82.8) < 1e-9 && c.parada === true, c ? `dia ${dia(c.t)} a ${c.preco}` : "nenhuma");
  confere("armada no fechamento da véspera (11)", c !== undefined && dia(c.decidida) === 11, c ? `dia ${dia(c.decidida)}` : "—");
  const mc = c?.motivo;
  confere("motivo: mínima 69 (dia 10) × 1,2 = 82,8, sem fechamento, busca aberta no 10", mc?.regra === "subida" && mc.extremo.preco === 69 && dia(mc.extremo.t) === 10 && Math.abs(mc.nivel - 82.8) < 1e-9 && mc.fecho === null && dia(mc.abriu ?? 0) === 10, JSON.stringify(mc && { ...mc, extremo: mc.extremo.preco }));
  const linhas = r.dias ?? [];
  const l10 = linhas.find((x) => dia(x.t) === 10);
  const l12 = linhas.find((x) => dia(x.t) === 12);
  confere("na linha: no 1º dia da busca não há nível; no dia 12, o de 82,8", l10?.ref === 69 && l10.nivel === null && l12?.ref === 69 && Math.abs((l12.nivel ?? 0) - 82.8) < 1e-9, `${l10?.nivel} / ${l12?.nivel}`);
  const fech = simularAdaptativo([...base, v(12, 76, 85, 75, 84), v(13, 84, 90, 84, 90)], R, SEM).marcas[0];
  confere("no fechamento a mesma regra pagava a abertura do dia 13 (84)", fech !== undefined && dia(fech.t) === 13 && fech.preco === 84, fech ? `dia ${dia(fech.t)} a ${fech.preco}` : "nenhuma");
  confere("e o motivo dela é o fechamento de 84 acima de 82,8", fech?.motivo?.fecho === 84 && Math.abs((fech.motivo.nivel ?? 0) - 82.8) < 1e-9, `${fech?.motivo?.fecho} ≥ ${fech?.motivo?.nivel}`);
  const salto = simularAdaptativo([...base, v(12, 90, 95, 89, 94)], RV, SEM).marcas[0];
  confere("a vela que já abre acima executa na abertura (90)", salto?.preco === 90, String(salto?.preco));
  // Mínima nova E repique no mesmo dia: a ordem estava em 82,8 e executa lá; o fundo é o de ontem.
  const pavio = simularAdaptativo([...base, v(12, 74, 83, 60, 65)], RV, SEM);
  confere("mínima nova na vela da ordem: executa no nível, fundo 69", pavio.marcas[0]?.preco === 82.8 && pavio.extremos[0]?.preco === 69, `${pavio.marcas[0]?.preco}, fundo ${pavio.extremos[0]?.preco}`);
  // No dia em que a busca abre não há ordem: o candidato nasce naquela vela.
  const abre = simularAdaptativo([...antes(10), v(10, 80, 70, 50, 55), v(11, 55, 58, 54, 57)], RV, SEM);
  confere("no 1º dia da busca não há ordem parada (70 ≥ 60 não compra)", abre.marcas.length === 0 && abre.estado.parada?.nivel === 60, `${abre.marcas.length} operação(ões), parada ${abre.estado.parada?.nivel}`);
  const esc = simularAdaptativo([...base, v(12, 76, 83, 75, 82)], { ...RV, escorregada: 0.01 }, SEM).marcas[0];
  confere("a escorregada cobra acima do nível, sem passar da máxima (83)", esc?.preco === 83, String(esc?.preco));
  const esc2 = simularAdaptativo([...base, v(12, 76, 90, 75, 88)], { ...RV, escorregada: 0.01 }, SEM).marcas[0];
  confere("e é 1% acima do nível quando a vela vai além (83,628)", esc2 !== undefined && Math.abs(esc2.preco - 83.628) < 1e-9, String(esc2?.preco));
  confere("o estado mostra a ordem armada para a vela seguinte", r.estado.parada === null && simularAdaptativo(base, RV, SEM).estado.parada?.nivel === 82.8, `${simularAdaptativo(base, RV, SEM).estado.parada?.nivel}`);
  const a = simularAdaptativo([...base, v(12, 76, 85, 75, 84), v(13, 1, 1, 1, 1)], RV, SEM).marcas[0];
  const b = simularAdaptativo([...base, v(12, 76, 85, 75, 84), v(13, 999, 999, 999, 999)], RV, SEM).marcas[0];
  confere("o que vem depois da vela não muda a execução", a?.preco === b?.preco && a?.t === b?.t, `${a?.preco} = ${b?.preco}`);

  // A vendida fecha junto, no preço da ordem: fundo 50 (dia 10), venda a 160 (dia 34), busca do fundo no 41.
  const f = [...new Array(10).fill(100), 50, 55, 61, ...new Array(18).fill(100), 200, 180, 160, 120, 100, 80, 80, 80, 80, 80];
  const s = [...serie(f), v(41, 80, 80, 70, 72), v(42, 72, 80, 72, 78), v(43, 79, 90, 78, 88), v(44, 88, 90, 88, 89)];
  const V = { ...REGRAS_VENDIDA, custoLado: 0 };
  const com = simularComVendida(s, RV, V, () => 0, SEM);
  const p = com.pernas[0];
  confere("a compra parada fecha a vendida na mesma vela e preço (43, a 84)", p !== undefined && p.ate !== null && dia(p.ate) === 43 && Math.abs(p.saida - 84) < 1e-9, p ? `ate ${p.ate === null ? "—" : dia(p.ate)} a ${p.saida}` : "nenhuma");
  const ag = agendaDaPublicada(com);
  const item = ag.find((x) => dia(x.t) === 43);
  confere("o livro de ordens leva o preço da ordem parada", item?.alvo === 1 && Math.abs((item?.preco ?? 0) - 84) < 1e-9, `${item?.alvo} a ${item?.preco}`);
  const livro = simularExposicao(s, ag, () => 0, 0, T0);
  const op = livro.operacoes.find((o) => dia(o.t) === 43);
  confere("e a ordem sai nele", op !== undefined && Math.abs(op.preco - 84) < 1e-9, String(op?.preco));
  const fora = simularExposicao(s, [{ t: T0 + 43 * DIA, alvo: 1, preco: 200 }], () => 0, 0, T0).operacoes[0];
  confere("preço fora da vela não vale: sai na abertura (79)", fora?.preco === 79, String(fora?.preco));
  const outra = agendaParaOutraMoeda(com).find((x) => x.alvo === 1 && x.t > T0 + 40 * DIA);
  confere("em outra moeda a ordem parada sai na abertura seguinte (44)", outra !== undefined && dia(outra.t) === 44 && outra.preco === undefined, outra ? `dia ${dia(outra.t)}` : "nenhuma");
}

console.log("\na zona dos 364 dias");
{
  const v = (i: number, abre: number, alta: number, baixa: number, fecho: number): DiaBtc => ({ t: T0 + i * DIA, abre, alta, baixa, fecho });
  // A mesma série da vendida: topo 200 no dia 31, venda no 34, a busca do fundo abre no 41 e a publicada compra no 43, a 84.
  const f = [...new Array(10).fill(100), 50, 55, 61, ...new Array(18).fill(100), 200, 180, 160, 120, 100, 80, 80, 80, 80, 80];
  const RZ: RegrasCiclo = { ...RV, emaDias: 5 };
  const V = { ...REGRAS_VENDIDA, custoLado: 0 };
  const com = (s: DiaBtc[]) => simularComVendida(s, RZ, V, () => 0, SEM);
  const fim = [v(42, 72, 80, 72, 78), v(43, 79, 90, 78, 88), v(44, 88, 90, 88, 89)];
  const comDia41 = (d41: DiaBtc) => [...serie(f), d41, ...fim];
  const s = comDia41(v(41, 80, 80, 70, 72));
  const nenhum = () => undefined;
  const Q: RegrasZona = { antecedencia: 0, queda: 0.1, modo: "qualquer", janela: 30 };
  /** As entradas do 2º período (o do topo 31), em "dia a preço gatilho". */
  const entradas = (serie_: DiaBtc[], z: RegrasZona, medo: (t: number) => number | undefined = nenhum) =>
    simularZona(serie_, com(serie_), medo, z, RZ).entradas.filter((e) => dia(e.topo) === 31);
  const txt = (e: { t: number; preco: number; gatilho: string }[]) => e.map((x) => `dia ${dia(x.t)} a ${+x.preco.toFixed(4)} (${x.gatilho})`).join("; ") || "nenhuma";

  const q = entradas(s, Q);
  confere("queda: limitada 10% abaixo do fechamento de ontem (dia 41 a 72)", q.length === 1 && dia(q[0].t) === 41 && q[0].preco === 72, txt(q));
  const cedo = entradas(s, { ...Q, antecedencia: 7 });
  confere("7 dias antes da data a zona abre no 34 (a 144, 10% abaixo de 160)", cedo.length === 1 && dia(cedo[0].t) === 34 && Math.abs(cedo[0].preco - 144) < 1e-9, txt(cedo));
  confere("e sem antecedência as quedas dos dias 34 a 36 não compram", q.every((e) => dia(e.t) >= 41), txt(q));
  const encosta = entradas(comDia41(v(41, 80, 80, 72, 72)), Q);
  confere("a limitada que só encosta no nível não executa", encosta.length === 0, txt(encosta));
  const buraco = entradas(comDia41(v(41, 65, 70, 60, 68)), Q);
  confere("a vela que abre abaixo do nível executa na abertura (65)", buraco[0]?.preco === 65, txt(buraco));

  const M: RegrasZona = { antecedencia: 0, medo: 24, modo: "qualquer", janela: 30 };
  const so = (d: number) => (t: number) => (dia(t) === d ? 20 : 50);
  const m40 = entradas(s, M, so(40));
  confere("o medo da véspera (dia 40) compra na abertura do 41 (80)", m40.length === 1 && dia(m40[0].t) === 41 && m40[0].preco === 80, txt(m40));
  const m42 = entradas(s, M, so(42));
  confere("o medo do próprio dia não compra no dia (42 → só no 43, já comprado)", m42.length === 0, txt(m42));
  const mq = entradas(s, { ...Q, medo: 24 }, so(40));
  confere("medo e queda na mesma vela: o medo compra antes, na abertura (80)", mq[0]?.preco === 80 && mq[0]?.gatilho === "medo", txt(mq));

  const T: RegrasZona = { antecedencia: 0, medo: 24, queda: 0.1, modo: "todos", janela: 30 };
  const todos = entradas(s, T, so(41));
  confere("todos: queda no 41, medo no 42 → compra quando o último dispara (42)", todos.length === 1 && dia(todos[0].t) === 42 && todos[0].preco === 72, txt(todos));
  const juntos = entradas(s, T, so(40));
  confere("todos: medo na abertura do 41 e a queda só na vela → a 72, não a 80", juntos.length === 1 && dia(juntos[0].t) === 41 && juntos[0].preco === 72 && juntos[0].gatilho === "queda", txt(juntos));
  const curta = entradas(s, { ...T, janela: 0 }, so(41));
  confere("todos com janela de 0 dias: separados por um dia, não compra", curta.length === 0, txt(curta));

  const rompe = comDia41(v(41, 80, 90, 70, 85));
  const ema40 = emaDiaria(rompe, 5)[40];
  const r1 = entradas(rompe, { antecedencia: 0, rompe: true, modo: "qualquer", janela: 30 });
  confere("EMA rompida: parada na EMA de ontem, com ontem abaixo dela", r1.length === 1 && Math.abs(r1[0].preco - ema40) < 1e-9, `${txt(r1)}, EMA ${ema40.toFixed(4)}`);
  const r2 = entradas(rompe, { ...Q, rompe: true });
  confere("queda (72) e EMA (86,3) na mesma vela: vale o maior preço", r2[0]?.gatilho === "rompe" && Math.abs(r2[0].preco - ema40) < 1e-9, txt(r2));

  const depois = (d: number) => [...serie(f), v(41, 80, 80, 70, 72), v(42, d, d, d, d), v(43, d, d, d, d), v(44, d, d, d, d)];
  const a = entradas(depois(1), Q);
  const b = entradas(depois(999), Q);
  confere("o que vem depois da vela não muda a compra da zona", txt(a) === txt(b) && dia(a[0]?.t ?? 0) === 41, `${txt(a)} = ${txt(b)}`);

  const ag = simularZona(s, com(s), nenhum, Q, RZ).agenda();
  const i41 = ag.find((x) => dia(x.t) === 41);
  confere("no livro: compra no 41 a 72, fechando a vendida (−1 → 1)", i41?.alvo === 1 && i41.preco === 72 && ag.some((x) => dia(x.t) === 34 && x.alvo === -1), ag.map((x) => `${dia(x.t)}:${x.alvo}`).join(" "));
  confere("e segura até a publicada comprar (sem ordem no 43)", !ag.some((x) => dia(x.t) === 43), ag.map((x) => `${dia(x.t)}:${x.alvo}`).join(" "));

  const ate40 = serie(f);
  const agora = simularZona(ate40, com(ate40), so(40), { antecedencia: 0, medo: 24, queda: 0.1, rompe: true, modo: "qualquer", janela: 30 }, RZ).agora;
  const ordem = (g: string) => agora?.ordens.find((o) => o.gatilho === g);
  confere("agora (fechou o 40): a zona abre amanhã, ordens armadas", agora?.aberta === true && dia(agora.abre) === 41 && agora.entrada === null, `abre ${dia(agora?.abre ?? 0)}`);
  confere("limitada a 72, parada na EMA, o medo de hoje (20) compra na abertura", ordem("queda")?.nivel === 72 && Math.abs((ordem("rompe")?.nivel ?? 0) - emaDiaria(ate40, 5)[40]) < 1e-9 && ordem("medo")?.dispara === true, `${ordem("queda")?.nivel}, ${ordem("rompe")?.nivel?.toFixed(2)}, medo ${ordem("medo")?.medo}`);
  const ate42 = s.slice(0, 43);
  const comprada = simularZona(ate42, com(ate42), nenhum, Q, RZ).agora;
  confere("depois de comprar, o agora mostra a compra e nenhuma ordem", comprada?.entrada !== null && dia(comprada?.entrada?.t ?? 0) === 41 && comprada?.ordens.length === 0, comprada?.entrada ? `dia ${dia(comprada.entrada.t)}` : "—");

  // Os três de 04/12 (Emenda 6): cada um lê o que a VÉSPERA já sabia.
  const comFontes = (serie_: DiaBtc[], z: RegrasZona, fontes: FontesZona) => simularZona(serie_, com(serie_), fontes, z, RZ).entradas.filter((e) => dia(e.topo) === 31);
  const cvddDe = (t: number) => (dia(t) === 40 ? 66 : dia(t) === 41 ? 999 : 60);
  const c1 = comFontes(s, { antecedencia: 0, cvdd: 0.1, modo: "qualquer", janela: 0 }, { cvdd: cvddDe });
  confere("cvdd: limitada no CVDD de ONTEM × 1,1 (66 × 1,1 = 72,6), não no de hoje", c1.length === 1 && dia(c1[0].t) === 41 && Math.abs(c1[0].preco - 72.6) < 1e-9, txt(c1));
  const c2 = comFontes(s, { antecedencia: 0, cvdd: 0.1, modo: "qualquer", janela: 0 }, {});
  confere("cvdd sem leitura não compra (não vira zero)", c2.length === 0, txt(c2));
  const volDe = (t: number) => (dia(t) === 40 ? 6 : 1);
  const v1 = comFontes(s, { antecedencia: 0, volume: 5, modo: "qualquer", janela: 0 }, { volume: volDe });
  confere("volume: 6x a média no dia 40 compra na abertura do 41 (80)", v1.length === 1 && dia(v1[0].t) === 41 && v1[0].preco === 80 && v1[0].gatilho === "volume", txt(v1));
  const v2 = comFontes(s, { antecedencia: 0, volume: 5, modo: "qualquer", janela: 0 }, { volume: (t) => (dia(t) === 41 ? 6 : 1) });
  confere("o volume do próprio dia 41 só compra no 42 (abertura 72)", v2.length === 1 && dia(v2[0].t) === 42 && v2[0].preco === 72, txt(v2));
  const pDe = (t: number, p: number) => (p === 0.02 && dia(t) === 41 ? 75 : 10);
  const p1 = comFontes(s, { antecedencia: 0, percentil: 0.02, modo: "qualquer", janela: 0 }, { percentil: pDe });
  confere("percentil: limitada na linha do dia (75), executa na vela que passa dela", p1.length === 1 && dia(p1[0].t) === 41 && p1[0].preco === 75, txt(p1));
  const j1 = comFontes(s, { antecedencia: 0, cvdd: 0.1, volume: 5, percentil: 0.02, modo: "todos", janela: 7 }, { cvdd: cvddDe, volume: volDe, percentil: pDe });
  confere("os três juntos: volume na abertura, mas só a vela completa → o MAIOR da vela (75)", j1.length === 1 && dia(j1[0].t) === 41 && j1[0].preco === 75, txt(j1));
  const ate40b = serie(f);
  const ag2 = simularZona(ate40b, com(ate40b), { cvdd: () => 66, volume: () => 6, percentil: (t, p) => (dia(t) === 41 && p === 0.02 ? 75 : null) }, { antecedencia: 0, cvdd: 0.1, volume: 5, percentil: 0.02, modo: "qualquer", janela: 0 }, RZ).agora;
  const o2 = (g: string) => ag2?.ordens.find((o) => o.gatilho === g);
  confere(
    "agora: CVDD × 1,1 no livro, o volume de hoje já compra amanhã, a linha do percentil de amanhã",
    Math.abs((o2("cvdd")?.nivel ?? 0) - 72.6) < 1e-9 && o2("volume")?.dispara === true && o2("volume")?.multiplo === 6 && o2("percentil")?.nivel === 75,
    `${o2("cvdd")?.nivel}, ${o2("volume")?.multiplo}x, ${o2("percentil")?.nivel}`,
  );
}

console.log("\nos sinais de fundo (CVDD, volume, lei de potência)");
{
  // CVDD: Σ vdd ÷ (idade em dias × 6 mi). Dois dias a partir da gênese, vdd 6 mi e 18 mi → 6e6/(1×6e6) = 1; 24e6/(2×6e6) = 2.
  const c = cvddDiario([
    [GENESE, 1, 6e6, 1],
    [GENESE + DIA, 1, 18e6, 1],
    [GENESE + 2 * DIA, 1, NaN, 1],
    [GENESE + 3 * DIA, 1, 6e6, 1],
  ]);
  confere("CVDD acumula e divide pela idade × 6 mi", c.get(GENESE) === 1 && c.get(GENESE + DIA) === 2, `${c.get(GENESE)}, ${c.get(GENESE + DIA)}`);
  confere("um dia ilegível para a soma: o resto fica sem leitura", !c.has(GENESE + 2 * DIA) && !c.has(GENESE + 3 * DIA), [...c.keys()].length + " dias");
  const vol = multiploDeVolume([...new Array(30).fill(0).map((_, i) => ({ t: i * DIA, volume: 10 })), { t: 30 * DIA, volume: 50 }, { t: 31 * DIA, volume: 10 }]);
  confere("volume: 50 contra a média 10 dos 30 dias antes = 5x", vol.get(30 * DIA) === 5 && !vol.has(29 * DIA), `${vol.get(30 * DIA)}`);
  confere("e o dia seguinte já conta o 50 na média (10 ÷ 11,33)", Math.abs((vol.get(31 * DIA) ?? 0) - 10 / (340 / 30)) < 1e-12, `${vol.get(31 * DIA)}`);
  const buracoV = multiploDeVolume([...new Array(30).fill(0).map((_, i) => ({ t: i * DIA, volume: i === 5 ? 0 : 10 })), { t: 30 * DIA, volume: 50 }]);
  confere("volume zero na janela é dia sem dado: sem leitura", !buracoV.has(30 * DIA), String(buracoV.get(30 * DIA)));
  // Lei de potência exata: preço = idade² → a reta tem b = 2 e todo resíduo é zero.
  const exata = new Array(800).fill(0).map((_, i) => ({ t: GENESE + (i + 100) * DIA, fecho: (i + 101) ** 2 }));
  const aj = ajustesDePotencia(exata);
  const t801 = GENESE + 900 * DIA;
  confere("lei de potência: o primeiro ajuste só sai com 730 dias", aj[0]?.ate === exata[729].t, aj[0] ? dia(aj[0].ate) + "" : "nenhum");
  confere("e acha a reta (b = 2)", Math.abs((aj[0]?.b ?? 0) - 2) < 1e-9, `b ${aj[0]?.b}`);
  confere("o dia lê o ajuste da VÉSPERA, não o do próprio fechamento", ajusteDoDia(aj, exata[729].t) === null && ajusteDoDia(aj, exata[730].t) === aj[0], "");
  const linha = precoDoPercentil(aj, t801, 0.5);
  confere("a linha do percentil 50 é a própria reta (901²)", linha !== null && Math.abs(linha / 901 ** 2 - 1) < 1e-9, `${linha}`);
  const ruido = new Array(1000).fill(0).map((_, i) => ({ t: GENESE + (i + 100) * DIA, fecho: (i + 101) ** 2 * (i % 2 ? 1.1 : 1 / 1.1) }));
  const aj2 = ajustesDePotencia(ruido);
  const tt = ruido[900].t;
  const meio = (i: number) => (i + 101) ** 2;
  confere(
    "com ruído de ±10%: abaixo de tudo é percentil 0, acima de tudo 1",
    percentilDoPreco(aj2, tt, meio(900) / 2) === 0 && percentilDoPreco(aj2, tt, meio(900) * 2) === 1,
    `${percentilDoPreco(aj2, tt, meio(900) / 2)}, ${percentilDoPreco(aj2, tt, meio(900) * 2)}`,
  );
  const mudaFuturo = ruido.map((p, i) => (i >= 900 ? { ...p, fecho: p.fecho * 50 } : p));
  confere("mexer no dia e no futuro não muda a linha do dia", precoDoPercentil(ajustesDePotencia(mudaFuturo), tt, 0.02) === precoDoPercentil(aj2, tt, 0.02), "");
}

console.log("\nlixo e queda");
{
  const s = serie([100, NaN, 100, 0, 100]);
  const r = simularAdaptativo(s, R, SEM);
  confere("fechamento NaN ou zero não entra na curva", r.curva.length === 3, String(r.curva.length));
  confere("queda máxima de pico a vale", Math.abs(quedaMaxima([{ patrimonio: 10 }, { patrimonio: 20 }, { patrimonio: 5 }, { patrimonio: 30 }]) + 0.75) < 1e-12, "−75%");
}

console.log("\nao vivo: a vela de hoje sai das horas");
{
  const ontem = T0 + 30 * DIA;
  const hora = (k: number, p: number): VelaHora => ({ time: ontem + k * 3600, open: p, high: p + 1, low: p - 1, close: p + 0.5, volume: 1 });
  const horas = Array.from({ length: 29 }, (_, k) => hora(k, 100 + k)); // as 24 de ontem e 5 de hoje
  const agora = ontem + DIA + 5 * 3600 + 120;
  const h = diasDasHoras(horas, agora);
  const o = h.fechados[0];
  confere("ontem é a soma das 24 horas", h.fechados.length === 1 && o.abre === 100 && o.alta === 124 && o.baixa === 99 && o.fecho === 123.5 && o.volume === 24, JSON.stringify(o && [o.abre, o.alta, o.baixa, o.fecho, o.volume]));
  confere("hoje vai até o fim da última hora lida", h.hoje?.t === ontem + DIA && h.hoje.abre === 124 && h.hoje.ate === ontem + DIA + 5 * 3600, `${h.hoje && dia(h.hoje.t)} até +${h.hoje && h.hoje.ate - h.hoje.t}s`);
  const semUma = diasDasHoras(horas.filter((x) => x.time !== ontem + 7 * 3600), agora);
  confere("dia com uma hora faltando não sai (a mínima seria de parte do dia)", semUma.fechados.length === 0 && semUma.hoje !== null, `${semUma.fechados.length} fechado(s)`);
  const semMeiaNoite = diasDasHoras(horas.filter((x) => x.time !== ontem + DIA), agora);
  confere("hoje sem a hora das 00h não sai (a abertura seria outra)", semMeiaNoite.hoje === null, String(semMeiaNoite.hoje));
  const lixo = diasDasHoras(horas.map((x, k) => (k === 3 ? { ...x, low: NaN } : x)), agora);
  confere("hora com preço que não é número derruba o dia, não vira zero", lixo.fechados.length === 0, `${lixo.fechados.length}`);

  // O cache da série diária foi lido ONTEM: a última vela dele é ontem ainda aberto. As horas mandam.
  const serieCache: DiaBtc[] = [{ t: ontem - 2 * DIA, alta: 1, baixa: 1, fecho: 1 }, { t: ontem - DIA, alta: 2, baixa: 2, fecho: 2 }, { t: ontem, alta: 110, baixa: 105, fecho: 108 }];
  const juntos = juntarDias(serieCache, h.fechados, agora);
  confere("ontem lido pelas horas passa por cima do cache", juntos?.length === 3 && juntos[2].baixa === 99 && juntos[2].fecho === 123.5, JSON.stringify(juntos?.at(-1)));
  confere("sem as horas de ontem, a vela do cache não vira dia fechado", juntarDias(serieCache, [], agora) === null, "");
  // Lido ANTEONTEM: anteontem aberto no cache e só ontem nas horas — falta um dia inteiro.
  confere("cache de dois dias atrás sem anteontem nas horas: nulo", juntarDias(serieCache.slice(0, 2), h.fechados, agora) === null, "");
  const anteontem: DiaBtc = { t: ontem - DIA, alta: 3, baixa: 3, fecho: 3 };
  const doisDias = juntarDias(serieCache.slice(0, 2), [anteontem, ...h.fechados], agora);
  confere("com anteontem e ontem nas horas, fecha", doisDias?.length === 3 && doisDias[1].fecho === 3, JSON.stringify(doisDias?.map((d) => d.fecho)));

  const v0 = h.hoje!;
  const v1 = comNegocio(v0, 90, v0.ate + 10);
  confere("negócio novo: mínima e fechamento", v1.baixa === 90 && v1.fecho === 90 && v1.ate === v0.ate + 10, `${v1.baixa} ${v1.fecho}`);
  const v2 = comNegocio(v1, 200, v0.ate + 5);
  confere("negócio atrasado mexe na máxima, não no fechamento", v2.alta === 200 && v2.fecho === 90, `${v2.alta} ${v2.fecho}`);
  confere(
    "negócio de outro dia ou sem preço fica fora",
    comNegocio(v1, 1, v0.t + DIA) === v1 && comNegocio(v1, 1, v0.t - 1) === v1 && comNegocio(v1, NaN, v0.ate + 20) === v1 && comNegocio(v1, 0, v0.ate + 20) === v1,
    "",
  );
  const f = fundirVelas({ ...v0, ate: v0.ate + 60, fecho: 130, alta: 131 }, v2);
  confere("consulta e negócios juntos: a maior máxima, a menor mínima, o fechamento mais novo", f.alta === 200 && f.baixa === 90 && f.fecho === 130 && f.abre === 124, `${f.alta} ${f.baixa} ${f.fecho}`);
}

console.log("\nao vivo: o motor com a vela aberta");
{
  // A busca abre no dia 10; o fundo é 60 no dia 12, e a ordem de hoje (dia 13) é 72.
  const fechados = serie([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 80, 70, 60]);
  const hojeT = T0 + 13 * DIA;
  const vela = (alta: number, baixa: number, fecho: number): VelaViva => ({ t: hojeT, abre: 61, alta, baixa, fecho, ate: hojeT + 5 * 3600 });
  const nada = () => 0;

  const parada = cicloAoVivo(fechados, vela(65, 59, 60), nada, [], undefined, RV, SEM)!;
  const l = parada.leitura;
  confere("a ordem de hoje é a que o fechamento de ontem armou (60 × 1,2)", l.ordemDeHoje?.tipo === "compra" && Math.abs(l.ordemDeHoje.nivel - 72) < 1e-9, `${l.ordemDeHoje?.nivel}`);
  confere("sem a máxima chegar lá, nada executou", l.executou === null, JSON.stringify(l.executou));
  confere("a mínima nova anda o candidato (59, hoje)", l.candidatoOntem?.preco === 60 && l.candidatoAgora?.preco === 59 && l.candidatoAgora.t === hojeT, `${l.candidatoOntem?.preco} → ${l.candidatoAgora?.preco}`);
  confere("e a ordem de amanhã, provisória, é 59 × 1,2", Math.abs((l.ordemDeAmanha ?? 0) - 70.8) < 1e-9, `${l.ordemDeAmanha}`);
  confere("o gráfico sabe que o último dia está aberto", parada.grafico.agora.aoVivo?.t === hojeT, JSON.stringify(parada.grafico.agora.aoVivo));

  const cruzou = cicloAoVivo(fechados, vela(75, 60.5, 74), nada, [], undefined, RV, SEM)!;
  confere("a máxima passou de 72: comprou, no nível", cruzou.leitura.executou?.tipo === "compra" && cruzou.leitura.executou.preco === 72, JSON.stringify(cruzou.leitura.executou));
  confere("e não sobra fundo nem ordem de compra para amanhã", cruzou.leitura.candidatoAgora === null && cruzou.leitura.ordemDeAmanha === null, `${JSON.stringify(cruzou.leitura.candidatoAgora)} ${cruzou.leitura.ordemDeAmanha}`);
  // O que executou vale: a vela fechando lá embaixo depois não desfaz a compra.
  const fechou = simularAdaptativo([...fechados, { t: hojeT, abre: 61, alta: 75, baixa: 55, fecho: 56 }], RV, SEM);
  const m = fechou.marcas.find((x) => x.t === hojeT);
  confere("a vela fechada mais tarde dá a mesma compra, no mesmo preço", m?.tipo === "compra" && m.preco === 72 && m.parada === true, JSON.stringify(m && [m.tipo, m.preco, m.parada]));

  // Na compra pelo fechamento (sem a parada), o que depende do fechamento é só "se fechar agora".
  const peloFecho = cicloAoVivo(fechados, vela(75, 60.5, 74), nada, [], undefined, R, SEM)!;
  confere("pelo fechamento: nada executa dentro da vela", peloFecho.leitura.executou === null && peloFecho.leitura.ordemDeHoje === null, "");
  confere("e o fechamento de agora (74 ≥ 72) decidiria a compra para amanhã", peloFecho.leitura.seFecharAgora?.tipo === "compra" && peloFecho.leitura.seFecharAgora.fecho === 74, JSON.stringify(peloFecho.leitura.seFecharAgora));
  const abaixo = cicloAoVivo(fechados, vela(75, 60.5, 71), nada, [], undefined, R, SEM)!;
  confere("fechando a 71, não decidiria nada", abaixo.leitura.seFecharAgora === null, JSON.stringify(abaixo.leitura.seFecharAgora));

  confere("sem ontem na série, o ao vivo não lê", cicloAoVivo(fechados.slice(0, -1), vela(65, 59, 60), nada, [], undefined, RV, SEM) === null, "");
  // A leitura de hoje é a do motor: os dias fechados, rodados como vela aberta, dão o mesmo gráfico.
  const ult = fechados.at(-1)!;
  const comoVivo = cicloAoVivo(fechados.slice(0, -1), { ...ult, ate: ult.t + DIA }, nada, [], undefined, RV, SEM)!;
  const servidor = montarGraficoCiclo(fechados, simularComVendida(fechados, RV, undefined, nada, SEM), [], RV);
  const sem = (g: GraficoCiclo) => JSON.stringify({ ...g, agora: { ...g.agora, aoVivo: null } });
  confere("o mesmo motor: o gráfico ao vivo é o do servidor", sem(comoVivo.grafico) === sem(servidor), `${sem(servidor).length} caracteres`);
}

console.log(falhas ? `\n${falhas} caso(s) falharam` : "\ntodos os casos passaram");
process.exit(falhas ? 1 : 0);
