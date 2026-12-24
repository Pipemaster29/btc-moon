/**
 * NENHUM MODELO DO BTC OLHA O FUTURO — e aqui se prova, em vez de se afirmar.
 *
 * A série é cortada em dias sorteados (semente fixa) e cada motor roda de novo
 * só com o que existia até o corte. O patrimônio de cada dia e as operações até
 * ali têm de sair IGUAIS aos da rodada inteira: se um dia de depois mudar um
 * número de antes, a decisão leu o futuro, e o resultado não é replicável.
 *
 * O que este teste NÃO pega: parâmetro escolhido depois de ver os dados (as
 * datas 1.064/364 da regra publicada). Isso é escolha, não vazamento, e quem a
 * mede é a agenda aprendida e a grade.
 *
 * Rode com: npm run testar-causal  (lê as velas da Bitstamp; o resto é do disco)
 */
import { readFileSync } from "node:fs";
import * as A from "../lib/alavancado";
import { getCandles } from "../lib/bitstamp";
import * as C from "../lib/cicloBtc";
import * as P from "../lib/planoCiclo";
import { aleatorio } from "../lib/vixBtc";

const DIA = 86_400;
const CORTES = 60;
const bit = C.diasDasVelas(await getCandles("1d"));
const perp = JSON.parse(readFileSync("data/btc-perpetuo-diario.json", "utf8")).dias as A.LinhaPerpetuo[];
const { serie } = A.montarSerie(bit, perp, Date.UTC(2014, 0, 1) / 1000);
const INICIO = Date.UTC(2017, 0, 1) / 1000;
const APRENDIDA: C.RegrasCiclo = { ...C.REGRAS_CICLO, datasPeloPassado: C.DATAS_ANTES_DE_2013 };

type Ponto = { t: number; patrimonio: number };
type Op = { t: number; preco: number };
type Rodada = { curva: Ponto[]; ops: Op[] };
const ate = <T extends { t: number }>(xs: T[], t: number) => xs.filter((x) => x.t <= t);

const doCiclo = (regras: C.RegrasCiclo) => (t: number): Rodada => {
  const r = C.simularComVendida(ate(bit, t), regras);
  return { curva: r.curva, ops: r.base.marcas };
};
const doPlano = (regras: P.RegrasPlano, ciclo: C.RegrasCiclo) => (t: number): Rodada => {
  const s = ate(serie, t);
  const x = P.simularPlano(s, A.regimeDoCiclo(s, C.simularAdaptativo(ate(bit, t), ciclo)), regras, { inicio: INICIO });
  return { curva: x.curva, ops: x.operacoes };
};
const daConta = (regras: A.Regras3x) => (t: number): Rodada => {
  const s = ate(serie, t);
  const b = ate(bit, t);
  const regimes = { ciclo: A.regimeDoCiclo(s, C.simularAdaptativo(b, APRENDIDA)), media: A.regimeDaMedia(s, b), sempre: A.regimeSempre(s) };
  const x = A.simularConta(s, regimes, () => regras, { inicio: INICIO });
  return { curva: x.curva, ops: x.operacoes };
};

const grade = A.gradeDeRegras();
const modelos: [string, (t: number) => Rodada][] = [
  ["ciclo publicado, com a vendida", doCiclo(C.REGRAS_CICLO)],
  ["ciclo com as datas aprendidas", doCiclo(APRENDIDA)],
  ...P.ESTRATEGIA_2026.map((e): [string, (t: number) => Rodada] => [`estratégia de 2026: ${e.nome}`, doPlano(e.regras, APRENDIDA)]),
  ...P.CONTAS_DO_PLANO.map((e): [string, (t: number) => Rodada] => [`plano: ${e.nome}`, doPlano(e.regras, C.REGRAS_CICLO)]),
  ...(["ciclo", "media", "sempre"] as const).map((r): [string, (t: number) => Rodada] => {
    const regra = grade.filter((g) => g.regime === r).at(-1)!;
    return [`conta alavancada: ${A.nomeDasRegras(regra)}`, daConta(regra)];
  }),
];

const sorte = aleatorio(24_12);
const fim = serie.at(-1)!.t;
const cortes = Array.from({ length: CORTES }, () => INICIO + (60 + Math.floor(sorte() * ((fim - INICIO) / DIA - 61))) * DIA);
let falhas = 0;
for (const [nome, rodar] of modelos) {
  const inteira = rodar(fim);
  let ruim = "";
  for (const t of cortes) {
    const r = rodar(t);
    const antes = ate(inteira.curva, t);
    const k = r.curva.findIndex((p, i) => p.t !== antes[i]?.t || Math.abs(p.patrimonio / antes[i].patrimonio - 1) > 1e-9);
    const opsAntes = ate(inteira.ops, t);
    if (r.curva.length !== antes.length || k >= 0 || r.ops.length !== opsAntes.length || r.ops.some((o, i) => o.t !== opsAntes[i].t || o.preco !== opsAntes[i].preco)) {
      ruim = `corte em ${new Date(t * 1000).toISOString().slice(0, 10)}${k >= 0 ? `, primeiro dia diferente ${new Date(r.curva[k].t * 1000).toISOString().slice(0, 10)}: ${r.curva[k].patrimonio} contra ${antes[k]?.patrimonio}` : ""}`;
      break;
    }
  }
  console.log(`${ruim ? "FALHA" : "ok   "} ${nome} — ${ruim || `${CORTES} cortes, ${inteira.ops.length} operações iguais`}`);
  if (ruim) falhas++;
}
if (falhas) process.exit(1);
