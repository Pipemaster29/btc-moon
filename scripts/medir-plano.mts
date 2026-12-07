/**
 * A medição do PLANO (`lib/planoCiclo.ts`) → data/plano-medicao.json.
 *
 * 1. As mesmas velas e o mesmo motor da conta alavancada (`npm run
 *    medir-alavancado`): a Bitstamp antes de 08/09/2019, o perpétuo da Binance
 *    depois, a liquidação da margem cruzada na mínima da marcação.
 * 2. Duas agendas do ciclo: a PUBLICADA (a da aba Bitcoin, "igual o algoritmo
 *    da página do bitcoin" — com as datas tiradas dos três ciclos, ou seja,
 *    sabendo hoje o que se sabe) e a APRENDIDA (as datas que se sabiam em cada
 *    dia, a mesma do robô da aba Alavancada).
 * 3. Dois inícios: 01/01/2017, como os robôs, e 01/12/2018, o do pedido ("se
 *    ele entrar igual o algoritmo da página do bitcoin no dia 19/12/2018").
 * 4. O plano como escrito, com o corte (a 20% da liquidação, de volta a 50% —
 *    os dois números escolhidos antes de medir), sem a escada e sem a vendida;
 *    o que o pedido afirma do 3x de 19/12/2018; a grade das peças; o platô do
 *    corte; os ataques (custo e financiamento em dobro).
 *
 * Uso: `npm run medir-plano`. Gravado à mão, fica no `main`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { getCandles } from "../lib/bitstamp";
import { DATAS_ANTES_DE_2013, diasDasVelas, REGRAS_CICLO, simularAdaptativo } from "../lib/cicloBtc";
import * as A from "../lib/alavancado";
import * as P from "../lib/planoCiclo";

const T0 = Date.UTC(2014, 0, 1) / 1000;
const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const usd = (x: number) => `US$ ${Math.round(x).toLocaleString("pt-BR")}`;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

const bit = diasDasVelas(await getCandles("1d"));
const perpArq = JSON.parse(readFileSync("data/btc-perpetuo-diario.json", "utf8"));
const { serie } = A.montarSerie(bit, perpArq.dias as A.LinhaPerpetuo[], T0);
const fim = serie.at(-1)!.t;
console.log(`série: ${serie.length} dias, ${iso(serie[0].t)} a ${iso(fim)}`);

const ciclos = {
  publicada: simularAdaptativo(bit, REGRAS_CICLO),
  aprendida: simularAdaptativo(bit, { ...REGRAS_CICLO, datasPeloPassado: DATAS_ANTES_DE_2013 }),
};
const regimes: Record<P.IdAgenda, A.PassoRegime[]> = { publicada: A.regimeDoCiclo(serie, ciclos.publicada), aprendida: A.regimeDoCiclo(serie, ciclos.aprendida) };
const AGENDAS: P.IdAgenda[] = ["publicada", "aprendida"];

const INICIOS = [
  { id: "2017", inicio: Date.UTC(2017, 0, 1) / 1000 },
  { id: "2018-12", inicio: Date.UTC(2018, 11, 1) / 1000 },
] as const;

const CUSTO_2X: A.Custos = { ...A.CUSTOS, taxaMercado: 2 * A.CUSTOS.taxaMercado, taxaLimitada: 2 * A.CUSTOS.taxaLimitada, escorregadaMercado: 2 * A.CUSTOS.escorregadaMercado, escorregadaParada: 2 * A.CUSTOS.escorregadaParada };
const FIN_2X: A.Custos = { ...A.CUSTOS, financiamento: 2 };

function ficha(x: P.ResultadoPlano): P.ContaMedida {
  const f = A.fichaDe(x);
  return {
    ...f,
    emDinheiro: A.quedaEmDinheiro(x.curva),
    perto: A.pertoDaLiquidacao(x.curva),
    datas: x.operacoes.filter((o) => o.tipo === "liquidada").map((o) => o.t),
    cortesFeitos: x.cortes,
    barrados: x.barrados,
    pago: { financiamento: Math.round(x.pago.financiamento), taxas: Math.round(x.pago.taxas) },
  };
}

// 1. As contas de cada agenda e início.
const inicios = INICIOS.map(({ id, inicio }) => {
  const dca = A.dcaAVista(serie, inicio);
  const avista = { ...A.fichaDe({ curva: dca, operacoes: [] }), emDinheiro: A.quedaEmDinheiro(dca) };
  const contas = AGENDAS.flatMap((agenda) =>
    P.CONTAS_DO_PLANO.map((c) => {
      const x = P.simularPlano(serie, regimes[agenda], c.regras, { inicio });
      return { id: c.id, agenda, nome: c.nome, regras: c.regras, ficha: ficha(x) };
    }),
  );
  console.log(`\n${id}: entrou ${usd(avista.aportado)}; à vista ${usd(avista.final)}`);
  for (const c of contas)
    console.log(
      `  ${c.agenda.padEnd(9)} ${c.nome.padEnd(22)} ${usd(c.ficha.final).padStart(16)}  liquidada ${c.ficha.liquidacoes}x${c.ficha.datas.length ? ` (${c.ficha.datas.map(iso).join(", ")})` : ""}, cortes ${c.ficha.cortesFeitos}, perto ${c.ficha.perto ? `${pct(c.ficha.perto.distancia)} em ${iso(c.ficha.perto.t)}` : "—"}, queda em dinheiro ${pct(c.ficha.emDinheiro.queda)}`,
    );
  return { id, inicio, aportado: avista.aportado, avista, contas };
});

// 2. O que o pedido afirma: "abrir um 3x [em 19/12/2018] ele não é liquidado nunca mais [...] o preço de liquidação [...] iria para abaixo de 1k".
const I18 = Date.UTC(2018, 11, 1) / 1000;
const AFIRMACAO: { id: string; nome: string; regras: P.RegrasPlano }[] = [
  { id: "tudo3x", nome: "3x com tudo em 19/12/2018 e segura", regras: { ...P.PLANO_DO_PEDIDO, fracaoCompra: 1, escada: [], vende: false } },
  { id: "60-3x", nome: "60% a 3x em 19/12/2018 e segura", regras: { ...P.PLANO_DO_PEDIDO, escada: [], vende: false } },
  { id: "60-3x-escada", nome: "60% a 3x com a escada, e segura", regras: { ...P.PLANO_DO_PEDIDO, vende: false } },
  { id: "tudo3x-vende", nome: "3x com tudo e vende no topo do ciclo", regras: { ...P.PLANO_DO_PEDIDO, fracaoCompra: 1, escada: [], vendida: 0 } },
];
const afirmacao = AFIRMACAO.map((a) => {
  const x = P.simularPlano(serie, regimes.publicada, a.regras, { inicio: I18 });
  const primeira = x.operacoes.find((o) => o.tipo === "liquidada")?.t ?? Infinity;
  const viva = x.curva.filter((c) => c.t < primeira && c.lado > 0 && Number.isFinite(c.liquidacao));
  const entrada = viva[0];
  let min = viva[0];
  let max = viva[0];
  for (const c of viva) {
    if (c.liquidacao < min.liquidacao) min = c;
    if (c.liquidacao > max.liquidacao) max = c;
  }
  const r = {
    id: a.id,
    nome: a.nome,
    regras: a.regras,
    final: x.final,
    liquidacoes: x.operacoes.filter((o) => o.tipo === "liquidada").map((o) => ({ t: o.t, preco: o.preco })),
    financiamento: Math.round(x.pago.financiamento),
    liqEntrada: entrada ? { t: entrada.t, liq: entrada.liquidacao, preco: entrada.fecha } : null,
    liqMinima: min ? { t: min.t, liq: min.liquidacao, preco: min.fecha } : null,
    liqMaxima: max ? { t: max.t, liq: max.liquidacao, preco: max.fecha } : null,
  };
  console.log(
    `\n${a.nome}: ${usd(r.final)}, liquidada ${r.liquidacoes.map((l) => `${iso(l.t)} a ${usd(l.preco)}`).join(", ") || "nunca"}; financiamento ${usd(r.financiamento)}; liquidação na entrada ${usd(r.liqEntrada?.liq ?? NaN)}, mínima ${usd(r.liqMinima?.liq ?? NaN)} (${iso(r.liqMinima?.t ?? 0)}), máxima ${usd(r.liqMaxima?.liq ?? NaN)} (${iso(r.liqMaxima?.t ?? 0)})`,
  );
  return r;
});

// 3. A grade das peças, em cada agenda e início.
const grade = P.gradeDoPlano();
const chavePedido = P.chaveDoPlano(P.PLANO_DO_PEDIDO);
const chaveCorte = P.chaveDoPlano(P.CONTAS_DO_PLANO.find((c) => c.id === "corte")!.regras);
const grades = AGENDAS.flatMap((agenda) =>
  INICIOS.map(({ id, inicio }) => {
    const g = grade.map((regras) => ({ regras, x: P.simularPlano(serie, regimes[agenda], regras, { inicio }) })).sort((a, b) => b.x.final - a.x.final);
    const pos = (k: string) => g.findIndex((y) => P.chaveDoPlano(y.regras) === k) + 1;
    const mediana = (f: (r: P.RegrasPlano) => boolean) => {
      const s = g.filter((y) => f(y.regras)).map((y) => y.x.final).sort((a, b) => a - b);
      return { mediana: s[Math.floor(s.length / 2)], liquidadas: g.filter((y) => f(y.regras) && y.x.liquidacoes > 0).length, n: s.length };
    };
    const r = {
      agenda,
      inicio: id,
      regras: g.length,
      nuncaLiquidadas: g.filter((y) => y.x.liquidacoes === 0).length,
      posicaoDoPedido: pos(chavePedido),
      posicaoComCorte: pos(chaveCorte),
      melhor: { nome: P.nomeDoPlano(g[0].regras), final: g[0].x.final, perto: A.pertoDaLiquidacao(g[0].x.curva) },
      pecas: {
        escada: mediana((r) => r.escada.length > 0),
        semEscada: mediana((r) => r.escada.length === 0),
        corte: mediana((r) => !!r.corte),
        semCorte: mediana((r) => !r.corte),
        guarda: mediana((r) => r.guarda !== null),
        semGuarda: mediana((r) => r.guarda === null),
      },
    };
    console.log(
      `\ngrade ${agenda} ${id}: ${r.regras} regras, ${r.nuncaLiquidadas} nunca liquidadas; o pedido em ${r.posicaoDoPedido}º, com corte em ${r.posicaoComCorte}º; a melhor ${usd(r.melhor.final)} (${r.melhor.nome}), a ${r.melhor.perto ? pct(r.melhor.perto.distancia) : "—"} da liquidação`,
    );
    console.log(`  medianas: escada ${usd(r.pecas.escada.mediana)} (${r.pecas.escada.liquidadas} liquidadas) × sem ${usd(r.pecas.semEscada.mediana)} (${r.pecas.semEscada.liquidadas}); corte ${usd(r.pecas.corte.mediana)} (${r.pecas.corte.liquidadas}) × sem ${usd(r.pecas.semCorte.mediana)} (${r.pecas.semCorte.liquidadas})`);
    return r;
  }),
);

// 4. O platô do corte e os ataques, no plano.
const COLUNAS: { nome: string; agenda: P.IdAgenda; inicio: number; custos: A.Custos }[] = [
  { nome: "publicada, 2017", agenda: "publicada", inicio: INICIOS[0].inicio, custos: A.CUSTOS },
  { nome: "publicada, 12/2018", agenda: "publicada", inicio: I18, custos: A.CUSTOS },
  { nome: "aprendida, 2017", agenda: "aprendida", inicio: INICIOS[0].inicio, custos: A.CUSTOS },
  { nome: "aprendida, 12/2018", agenda: "aprendida", inicio: I18, custos: A.CUSTOS },
  { nome: "publicada, 12/2018, financiamento 2x", agenda: "publicada", inicio: I18, custos: FIN_2X },
  { nome: "aprendida, 12/2018, financiamento 2x", agenda: "aprendida", inicio: I18, custos: FIN_2X },
  { nome: "publicada, 12/2018, custo 2x", agenda: "publicada", inicio: I18, custos: CUSTO_2X },
  { nome: "aprendida, 12/2018, custo 2x", agenda: "aprendida", inicio: I18, custos: CUSTO_2X },
];
const plato = [null, 0.1, 0.15, 0.2, 0.25, 0.3].flatMap((corte) =>
  (corte === null ? [P.VOLTA_DO_CORTE] : [0.4, 0.5, 0.6]).map((volta) => {
    const regras: P.RegrasPlano = { ...P.PLANO_DO_PEDIDO, corte, volta };
    const colunas = COLUNAS.map((c) => {
      const x = P.simularPlano(serie, regimes[c.agenda], regras, { inicio: c.inicio, custos: c.custos });
      return { final: Math.round(x.final), liquidacoes: x.liquidacoes };
    });
    console.log(`corte ${corte ?? "—"} volta ${volta}: ${colunas.map((c) => `${(c.final / 1e6).toFixed(2)} mi${c.liquidacoes ? ` ✕${c.liquidacoes}` : ""}`).join(" · ")}`);
    return { corte, volta, colunas };
  }),
);

// 5. As fases (07/12 à noite): a acumulação só no 1º ano, o piso do ciclo e o aporte à vista.
const celula = (x: P.ResultadoPlano) => {
  const p = A.pertoDaLiquidacao(x.curva);
  return { final: Math.round(x.final), liquidacoes: x.liquidacoes, perto: p ? p.distancia : null };
};
const nasColunas = (regras: P.RegrasPlano) => COLUNAS.map((c) => celula(P.simularPlano(serie, regimes[c.agenda], regras, { inicio: c.inicio, custos: c.custos })));
const mi = (cs: { final: number; liquidacoes: number }[]) => cs.map((c) => `${(c.final / 1e6).toFixed(2)}${c.liquidacoes ? `✕${c.liquidacoes}` : ""}`).join(" · ");
console.log("\nas fases:");
const variantes = P.FASES_DO_PLANO.flatMap((f) =>
  [false, true].map((corte) => {
    const regras = corte ? { ...f.regras, corte: 0.2 } : f.regras;
    const colunas = nasColunas(regras);
    console.log(`  ${(f.nome + (corte ? " + corte" : "")).padEnd(50)} ${mi(colunas)}`);
    return { id: f.id, nome: f.nome, corte, regras, colunas };
  }),
);
const janela = [30, 60, 90, 120, 150, 180, 365, 545, 730, null].flatMap((dias) =>
  [false, true].map((piso) => {
    const colunas = nasColunas({ ...P.PLANO_DO_PEDIDO, acumulacaoDias: dias, piso });
    console.log(`  acumulação ${String(dias ?? "sempre").padEnd(6)} piso ${piso ? "sim" : "não"}  ${mi(colunas)}`);
    return { dias, piso, colunas };
  }),
);
const aVistaFases = [0, 0.25, 0.5, 0.75, 1].map((fracao) => {
  const colunas = nasColunas({ ...P.PLANO_DO_PEDIDO, acumulacaoDias: P.ACUMULACAO_DO_PEDIDO, piso: true, aporteAVista: fracao });
  console.log(`  à vista ${fracao}  ${mi(colunas)}`);
  return { fracao, colunas };
});
const x18 = P.simularPlano(serie, regimes.publicada, P.PLANO_DO_PEDIDO, { inicio: I18 });
const liq18 = x18.operacoes.find((o) => o.tipo === "liquidada")!;
const escada2019 = x18.operacoes
  .filter((o) => o.t < liq18.t && o.tipo === "aumenta")
  .map((o) => ({ t: o.t, preco: Math.round(o.preco), margem: Math.round((o.qtd * o.preco) / P.PLANO_DO_PEDIDO.alavancagem), liquidacao: Math.round(o.liquidacao) }));
const dLiq = serie.find((d) => d.t === liq18.t)!;
const vela2020 = { t: dLiq.t, baixa: Math.round(dLiq.baixa), baixaMarcacao: Math.round(dLiq.baixaLiq), liquidacao: Math.round(liq18.preco) };
const M12 = Date.UTC(2020, 2, 12) / 1000;
const semEscada2020 = Math.round(P.simularPlano(serie, regimes.publicada, { ...P.PLANO_DO_PEDIDO, escada: [] }, { inicio: I18 }).curva.find((c) => c.t === M12)!.liquidacao);
const regrasPiso = P.FASES_DO_PLANO.find((f) => f.id === "piso")!.regras;
const piso2020 = COLUNAS.map((c) => {
  // O piso da comprada de 12/2018 em diante: a liquidação da véspera do tombo, antes de ele levar a conta.
  const x = P.simularPlano(serie.filter((d) => d.t <= M12 - 86_400), regimes[c.agenda], regrasPiso, { inicio: c.inicio, custos: c.custos });
  const inteiro = P.simularPlano(serie, regimes[c.agenda], regrasPiso, { inicio: c.inicio, custos: c.custos });
  return { coluna: c.nome, piso: Math.round(x.estado.piso), liquidacao: Math.round(x.estado.liquidacao), liquidada: inteiro.operacoes.some((o) => o.tipo === "liquidada" && o.t >= M12 && o.t <= M12 + 2 * 86_400) };
});
console.log(`  a escada de 2019: ${escada2019.length} degraus, a liquidação de ${usd(escada2019[0].liquidacao)} a ${usd(escada2019.at(-1)!.liquidacao)}; a vela de ${iso(vela2020.t)}: mínima ${usd(vela2020.baixa)}, marcação ${usd(vela2020.baixaMarcacao)}, liquidação ${usd(vela2020.liquidacao)}; sem a escada ${usd(semEscada2020)}`);
for (const p of piso2020) console.log(`  piso, ${p.coluna}: fundo ${usd(p.piso)}, liquidação em 11/03/2020 ${usd(p.liquidacao)}${p.liquidada ? " — liquidada no tombo" : ""}`);
// Cada degrau da escada nos dois ciclos, contado da compra do fundo: o plano com corte, que não é liquidado e vê os dois.
const comCorte18 = P.simularPlano(serie, regimes.publicada, { ...P.PLANO_DO_PEDIDO, corte: 0.2 }, { inicio: I18 });
const comprasDoFundo = comCorte18.operacoes.filter((o) => o.tipo === "abre" && o.qtd > 0);
const degraus = comCorte18.operacoes
  .filter((o) => o.tipo === "aumenta" && o.motivo.startsWith("escada"))
  .map((o) => {
    const c = comprasDoFundo.filter((k) => k.t <= o.t).at(-1)!;
    return { t: o.t, preco: Math.round(o.preco), dias: Math.round((o.t - c.t) / 86_400), compra: c.t };
  });
console.log(`  degraus: ${degraus.map((d) => `${iso(d.t)} (${d.dias} d)`).join(", ")}`);
const fases: P.MedicaoFases = { variantes, janela, aVista: aVistaFases, escada2019, vela2020, semEscada2020, piso2020, degraus };

const saida: P.MedicaoPlano = {
  geradoEm: new Date().toISOString(),
  ate: fim,
  capital: A.CAPITAL_3X,
  aporte: A.APORTE_3X,
  custos: A.CUSTOS,
  voltaDoCorte: P.VOLTA_DO_CORTE,
  agendas: Object.fromEntries(
    AGENDAS.map((a) => [a, ciclos[a].marcas.filter((m) => m.t >= Date.UTC(2016, 0, 1) / 1000).map((m) => ({ t: m.t, tipo: m.tipo, preco: Math.round(m.preco) }))]),
  ) as P.MedicaoPlano["agendas"],
  inicios,
  afirmacao,
  grades,
  colunasDoPlato: COLUNAS.map((c) => c.nome),
  plato,
  fases,
};
writeFileSync("data/plano-medicao.json", JSON.stringify(saida));
console.log(`\ngravado data/plano-medicao.json (${(JSON.stringify(saida).length / 1024).toFixed(0)} KB)`);
