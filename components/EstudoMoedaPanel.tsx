/**
 * O estudo de uma moeda no ciclo do BTC, na aba Bitcoin (26/11/2026), a pedido,
 * sobre a HBAR: "ela parece que trabalha com pancadas, uma subida enorme do
 * nada, depois mini correções e pancadas pra cima". Medido por
 * `scripts/estudar-moeda.mts` com `lib/pancadas.ts`. A forma se confirma; comprar
 * depois da pancada não tem vantagem; e a página diz as duas coisas.
 */
import { LivroDeOrdens } from "./CicloPanel";
import CurvaCiclo from "./CurvaCiclo";
import type { Ordem } from "@/lib/cicloBtc";
import type { OperacaoAVista, Recompra, RegrasVendaNaPancada } from "@/lib/pancadas";

/** Acumular à vista e vender a pancada (07/12), de `scripts/estudar-moeda.mts` com `acumularAVista`. */
export interface VendaNaPancadaMedida {
  aporte: number;
  custoAMercado: number;
  custoLimitada: number;
  referencia: RegrasVendaNaPancada;
  sorteios: number;
  moeda: {
    id: "inicio" | "2022";
    inicio: number;
    aportado: number;
    segurar: number;
    /** O BTC à vista com o mesmo dinheiro, nos mesmos dias. */
    btc: number;
    grade: { regras: RegrasVendaNaPancada; final: number; vendas: number; emDolar: number }[];
  }[];
  operacoes: OperacaoAVista[];
  /** Semanais, [t, valor, aportado]. */
  curvas: { segurar: [number, number, number][]; regra: [number, number, number][]; btc: [number, number, number][] };
  todas: {
    id: "inicio" | "2022";
    moedas: number;
    regras: {
      regras: RegrasVendaNaPancada;
      ganhamDoSegurar: number;
      mediana: number;
      pior: number;
      acimaDoPlacebo: number;
      percentilMediano: number;
      ganhamDoBtc: number;
      /** Só na regra de referência. `razao` e `btc` são o final sobre o do segurar; `percentil`, a fração dos sorteios abaixo da regra. */
      porMoeda?: { moeda: string; razao: number; placebo: number; percentil: number; btc: number }[];
    }[];
  }[];
}

export interface EstudoMoeda {
  moeda: string;
  desde: number;
  ate: number;
  preco: number;
  maxima: { t: number; preco: number };
  estudo: {
    volDia: number;
    assimetria: number;
    segurar: number;
    semOs10Melhores: number;
    porAno: number;
    outraEm60: number;
    base60: number;
    devolveEm90: number;
    logPancadas: number;
    logTotal: number;
    pancadas: { de: number; ate: number; precoDe: number; precoAte: number; depois30: number | null; depois90: number | null; queda30: number | null }[];
  };
  btc: { volDia: number; assimetria: number; segurar: number; semOs10Melhores: number; porAno: number; outraEm60: number; base60: number };
  medianaOutras: { volDia: number; assimetria: number; segurar: number; semOs10Melhores: number; porAno: number; outraEm60: number; base60: number };
  outras: number;
  postos: { assimetria: number; porAno: number; de: number };
  regra: { k: number; n: number; media: number; mediana: number; positivas: number; moeda: { n: number; mediana: number } }[];
  ataque: {
    ate2021: { n: number; media: number; mediana: number };
    desde2022: { n: number; media: number; mediana: number };
    semOs10: { media: number };
    porMes: { meses: number; media: number; t: number; positivos: number };
    referencia: { media: number; mediana: number };
  };
  depoisDoFundo: { fundo: { t: number; preco: number }; primeira: { de: number; precoDe: number; precoAte: number } | null; dias: number | null; entreMin: number; entreMax: number };
  ordens: {
    aVista: { final: number; queda: number; operacoes: Ordem[] };
    comVendida: { final: number; queda: number; operacoes: Ordem[]; liquidada: boolean };
    segurar: { final: number; queda: number };
  };
  vendaNaPancada?: VendaNaPancadaMedida;
}

const data = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`;
const preco = (v: number) => `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
const vezes = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: v >= 10 ? 1 : v >= 1 ? 2 : 3 })}x`;

export default function EstudoMoedaPanel({ e, procurando, gatilho }: { e: EstudoMoeda; procurando: "fundo" | "topo"; gatilho: number | null }) {
  const m = e.moeda;
  const s = e.estudo;
  const fora = Math.exp(s.logTotal - s.logPancadas);
  const r30 = e.regra.find((r) => r.k === 30)!;
  const linhas: { nome: string; x: EstudoMoeda["btc"] }[] = [
    { nome: m, x: s },
    { nome: "BTC (desde 08/2017)", x: e.btc },
    { nome: `mediana das outras ${e.outras}`, x: e.medianaOutras },
  ];
  return (
    <section className="rounded-xl border border-black/10 dark:border-white/10 p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">A {m} anda em pancadas?</h2>
        <p className="text-sm text-black/60 dark:text-white/60 mt-1 max-w-3xl">
          Pancada aqui é o fechamento 50% ou mais acima do de 7 dias antes — a definição veio antes da medição. Velas diárias da Binance à vista,
          de {data(e.desde)} a {data(e.ate)}.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-sm">
        <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3">
          <p className="font-semibold">Sim, a forma é essa.</p>
          <p className="text-black/65 dark:text-white/65 mt-1">
            {s.pancadas.length} pancadas, {s.porAno.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por ano — a {e.postos.porAno}ª de {e.postos.de}{" "}
            moedas (o BTC, {e.btc.porAno.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}). E elas vêm em grupo: depois de uma, a chance de outra
            em 60 dias é {pct(s.outraEm60).replace("+", "")}, contra {pct(s.base60).replace("+", "")} num dia qualquer. Assimetria{" "}
            {s.assimetria.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}, a {e.postos.assimetria}ª mais puxada para cima.
          </p>
        </div>
        <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3">
          <p className="font-semibold">Fora das pancadas, ela sangra.</p>
          <p className="text-black/65 dark:text-white/65 mt-1">
            As {s.pancadas.length} semanas de pancada são {((s.pancadas.length * 7 * 86_400) / (e.ate - e.desde) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
            dos dias e fazem toda a alta da vida dela — e mais. Fora delas, US$ 1 virava US$ {fora.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}.
            Segurar desde {data(e.desde)} deu {vezes(s.segurar)}; sem os 10 melhores dias, {vezes(s.semOs10Melhores)}. Hoje ela está a {preco(e.preco)},{" "}
            {pct(e.preco / e.maxima.preco - 1)} da máxima de {data(e.maxima.t)}.
          </p>
        </div>
        <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3">
          <p className="font-semibold">Comprar depois da pancada não tem vantagem.</p>
          <p className="text-black/65 dark:text-white/65 mt-1">
            Nas {e.outras + 1} moedas, {r30.n} pancadas: 30 dias depois, mediana {pct(r30.mediana)} e {pct(r30.positivas).replace("+", "")} positivas. A
            média alta ({pct(r30.media)}) é de 2021: por mês, {pct(e.ataque.porMes.media)} (t {e.ataque.porMes.t.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}), contra{" "}
            {pct(e.ataque.referencia.media)} de um dia qualquer; de 2022 em diante, mediana {pct(e.ataque.desde2022.mediana)}.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm whitespace-nowrap">
          <thead>
            <tr className="text-left text-xs text-black/45 dark:text-white/45">
              <th className="py-1.5 pr-3 font-normal"></th>
              <th className="py-1.5 pr-3 font-normal text-right">variação por dia</th>
              <th className="py-1.5 pr-3 font-normal text-right">assimetria</th>
              <th className="py-1.5 pr-3 font-normal text-right">pancadas por ano</th>
              <th className="py-1.5 pr-3 font-normal text-right">outra em 60 d (base)</th>
              <th className="py-1.5 pr-3 font-normal text-right">segurar</th>
              <th className="py-1.5 font-normal text-right">sem os 10 melhores dias</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ nome, x }) => (
              <tr key={nome} className={`border-t border-black/5 dark:border-white/10 ${nome === m ? "font-semibold" : ""}`}>
                <td className="py-1.5 pr-3">{nome}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{(x.volDia * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{x.assimetria.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{x.porAno.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {Math.round(x.outraEm60 * 100)}% ({Math.round(x.base60 * 100)}%)
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{vezes(x.segurar)}</td>
                <td className="py-1.5 text-right tabular-nums">{vezes(x.semOs10Melhores)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="rounded-lg border border-black/10 dark:border-white/10 px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">As {s.pancadas.length} pancadas da {m}</summary>
        <div className="overflow-x-auto mt-2">
          <table className="w-full min-w-[640px] text-sm whitespace-nowrap">
            <thead>
              <tr className="text-left text-xs text-black/45 dark:text-white/45">
                <th className="py-1.5 pr-3 font-normal">semana</th>
                <th className="py-1.5 pr-3 font-normal text-right">preço</th>
                <th className="py-1.5 pr-3 font-normal text-right">pior queda em 30 d</th>
                <th className="py-1.5 pr-3 font-normal text-right">30 d depois</th>
                <th className="py-1.5 font-normal text-right">90 d depois</th>
              </tr>
            </thead>
            <tbody>
              {s.pancadas.map((p) => (
                <tr key={p.ate} className="border-t border-black/5 dark:border-white/10">
                  <td className="py-1.5 pr-3 tabular-nums">
                    {data(p.de)} → {data(p.ate)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {preco(p.precoDe)} → {preco(p.precoAte)} ({pct(p.precoAte / p.precoDe - 1)})
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{p.queda30 === null ? "—" : pct(p.queda30)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{p.depois30 === null ? "—" : pct(p.depois30)}</td>
                  <td className="py-1.5 text-right tabular-nums">{p.depois90 === null ? "—" : pct(p.depois90)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="text-sm flex flex-col gap-2">
        <h3 className="font-semibold">A {m} nas datas do BTC, e o que veio depois do último fundo</h3>
        {e.depoisDoFundo.dias !== null && e.depoisDoFundo.primeira && (
          <p className="text-black/65 dark:text-white/65 max-w-3xl">
            No ciclo passado, o fundo da {m} foi em {data(e.depoisDoFundo.fundo.t)}, a {preco(e.depoisDoFundo.fundo.preco)}, e a primeira pancada só começou{" "}
            <b>{e.depoisDoFundo.dias} dias depois</b> ({data(e.depoisDoFundo.primeira.de)}). No meio ela andou entre {preco(e.depoisDoFundo.entreMin)} e{" "}
            {preco(e.depoisDoFundo.entreMax)}. Um ciclo é um exemplo, não uma previsão: diz que o fundo da {m} pode vir junto com o do BTC e a alta
            dela, mais de um ano depois.
          </p>
        )}
        <p className="text-black/65 dark:text-white/65 max-w-3xl">
          Comprando e vendendo a {m} nas datas da regra do BTC, US$ 10 mil em {data(e.desde)} viravam <b>{vezes(e.ordens.aVista.final / 10_000)}</b> à
          vista (queda máxima {pct(e.ordens.aVista.queda)}) e <b>{vezes(e.ordens.comVendida.final / 10_000)}</b> com a vendida 1x
          {e.ordens.comVendida.liquidada ? " — liquidada" : ", sem liquidar"} (queda máxima {pct(e.ordens.comVendida.queda)}), contra{" "}
          {vezes(e.ordens.segurar.final / 10_000)} segurando. A vendida em altcoin é onde mora o risco: ela subiu de US$ 0,17 para US$ 0,20 entre
          22 e 30/10/2025 enquanto o BTC caía. {procurando === "fundo" && gatilho !== null
            ? `Hoje a regra do BTC está esperando o fundo: a compra fica parada no livro a US$ ${Math.round(gatilho).toLocaleString("pt-BR")} e executa quando o BTC chegar lá — na moeda, na abertura seguinte.`
            : ""}
        </p>
        <LivroDeOrdens titulo={`${m} à vista nas datas do BTC`} ordens={e.ordens.aVista.operacoes} unidade={m} casasPreco={4} agora={{ preco: e.preco, patrimonio: e.ordens.aVista.final }} />
        <LivroDeOrdens
          titulo={`${m} com a vendida 1x nas datas do BTC`}
          ordens={e.ordens.comVendida.operacoes}
          unidade={m}
          casasPreco={4}
          agora={{ preco: e.preco, patrimonio: e.ordens.comVendida.final }}
        />
      </div>
      {e.vendaNaPancada && <VendaNaPancada m={m} v={e.vendaNaPancada} pancadas={s.pancadas} />}
      <p className="text-xs text-black/45 dark:text-white/45">
        Um estudo de uma moeda, com {s.pancadas.length} pancadas: descreve a forma, não demonstra vantagem. Não é recomendação.{" "}
        <code>npx tsx scripts/estudar-moeda.mts {m}</code>.
      </p>
    </section>
  );
}

const RECOMPRA: Record<Recompra, string> = {
  volta: "recompra no preço de antes da subida",
  queda30: "recompra 30% abaixo da venda",
  "12meses": "reentra em 12 aportes",
  nunca: "fica em dólar",
};
const nomeDaVenda = (r: RegrasVendaNaPancada) => `vende ${Math.round(r.fracao * 100)}%, ${RECOMPRA[r.recompra]}`;
const mesmaVenda = (a: RegrasVendaNaPancada, b: RegrasVendaNaPancada) => a.fracao === b.fracao && a.recompra === b.recompra;
const usdMil = (v: number) => `US$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
const mesAno = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC", month: "2-digit", year: "numeric" });

/**
 * A pedido (07/12): “ela daria para acumular uma parte em spot e vender depois de
 * uma subida absurda (vender em spot e comprar em spot)”. A regra foi escrita
 * antes de medir (`acumularAVista`), com quatro recompras e três frações, e o
 * juiz é o sorteio: vender em dias quaisquer, o mesmo número de vezes, com a
 * recompra na distância real das pancadas.
 */
function VendaNaPancada({ m, v, pancadas }: { m: string; v: VendaNaPancadaMedida; pancadas: { de: number }[] }) {
  const [ini, d22] = [v.moeda.find((x) => x.id === "inicio")!, v.moeda.find((x) => x.id === "2022")!];
  const ref = (x: VendaNaPancadaMedida["moeda"][number]) => x.grade.find((g) => mesmaVenda(g.regras, v.referencia))!;
  const [tIni, t22] = [v.todas.find((x) => x.id === "inicio")!, v.todas.find((x) => x.id === "2022")!];
  const refTodas = (t: VendaNaPancadaMedida["todas"][number]) => t.regras.find((r) => mesmaVenda(r.regras, v.referencia))!;
  const rIni = refTodas(tIni);
  const r22 = refTodas(t22);
  const naMoeda = rIni.porMoeda?.find((x) => x.moeda === m);
  const piores = [...(rIni.porMoeda ?? [])].sort((a, b) => a.razao - b.razao).slice(0, 2);
  const nunca = (t: VendaNaPancadaMedida["todas"][number]) => t.regras.filter((r) => r.regras.recompra === "nunca");
  const pontos = (c: [number, number, number][]) => c.map(([t, valor]) => ({ t, v: valor }));
  const series = [
    { nome: "vende a pancada", cor: "ad" as const, pontos: pontos(v.curvas.regra) },
    { nome: `segurar a ${m}`, cor: "cal" as const, pontos: pontos(v.curvas.segurar) },
    { nome: "BTC, o mesmo dinheiro", cor: "sc" as const, pontos: pontos(v.curvas.btc) },
    { nome: "o que entrou", cor: "seg" as const, pontos: v.curvas.regra.map(([t, , aportado]) => ({ t, v: aportado })) },
  ];
  const grandes = v.operacoes.filter((o) => o.valor >= 0.2 * ini.aportado);
  const esperando = ref(ini).emDolar;
  // A recompra executa o dinheiro inteiro da venda: é o valor que liga uma à outra.
  const recompraDe = (venda: OperacaoAVista) => v.operacoes.find((o) => o.tipo === "recompra" && o.t > venda.t && Math.abs(o.valor - venda.valor) < 1) ?? null;
  const vendas = v.operacoes.filter((o) => o.tipo === "venda");
  const pendentes = vendas.filter((o) => recompraDe(o) === null);
  const maiorVenda = vendas.length ? vendas.reduce((a, b) => (b.valor > a.valor ? b : a)) : null;
  const maior = maiorVenda
    ? (() => {
        const recompra = recompraDe(maiorVenda);
        const ate = recompra?.t ?? Infinity;
        return { venda: maiorVenda, recompra, depois: pancadas.filter((p) => p.de > maiorVenda.t && p.de < ate).length };
      })()
    : null;
  return (
    <div className="text-sm flex flex-col gap-3 border-t border-black/10 dark:border-white/10 pt-4">
      <h3 className="font-semibold">Acumular à vista e vender depois da subida absurda</h3>
      <p className="text-black/65 dark:text-white/65 max-w-3xl">
        “Ela daria para acumular uma parte em spot e vender depois de uma subida absurda (vender em spot e comprar em spot).” US$ {v.aporte} à vista todo dia 1º, a
        mercado. No fechamento da pancada (50% acima do de 7 dias antes), a venda sai na abertura seguinte; a recompra é uma de quatro: a limitada no preço de antes
        da subida, a limitada 30% abaixo da venda, o dinheiro de volta em 12 aportes, ou nunca. Custo de {(v.custoAMercado * 100).toLocaleString("pt-BR")}% a
        mercado e {(v.custoLimitada * 100).toLocaleString("pt-BR")}% na limitada. A referência — vende tudo, recompra no preço de antes da subida — e as outras 11
        foram escritas antes de medir.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3">
          <p className="font-semibold">Na {m}, ganha de segurar a {m}.</p>
          <p className="text-black/65 dark:text-white/65 mt-1">
            Desde {mesAno(ini.inicio)} entraram {usdMil(ini.aportado)}: segurando, {usdMil(ini.segurar)}; vendendo a pancada, <b>{usdMil(ref(ini).final)}</b> (
            {vezes(ref(ini).final / ini.segurar)}), com {ref(ini).vendas} vendas. Desde 2022, {usdMil(ref(d22).final)} contra {usdMil(d22.segurar)} (
            {vezes(ref(d22).final / d22.segurar)}).
          </p>
        </div>
        <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3">
          <p className="font-semibold">Mas o ganho não é do momento da venda.</p>
          <p className="text-black/65 dark:text-white/65 mt-1">
            Vendendo em dias sorteados, o mesmo número de vezes e com a recompra na distância real das pancadas, {v.sorteios} sorteios por moeda
            {naMoeda && (
              <>
                : a {m} fica no percentil {Math.round(naMoeda.percentil * 100)} — {Math.round((1 - naMoeda.percentil) * v.sorteios)} sorteios fazem mais
              </>
            )}
            . Nas {tIni.moedas} moedas, a regra passa da mediana do sorteio em {rIni.acimaDoPlacebo} desde o 1º mês de cada uma e em {r22.acimaDoPlacebo} desde
            2022: as metades não concordam. O que paga é segurar menos de uma moeda que sangra, em qualquer dia.
          </p>
        </div>
        <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3">
          <p className="font-semibold">E o BTC com o mesmo dinheiro ganha das duas.</p>
          <p className="text-black/65 dark:text-white/65 mt-1">
            Desde {mesAno(ini.inicio)}, US$ {v.aporte} de BTC todo mês fariam <b>{usdMil(ini.btc)}</b>. Nas {tIni.moedas} moedas, a regra ganha do BTC em{" "}
            {rIni.ganhamDoBtc}; desde 2022, em {r22.ganhamDoBtc} (a {m} entre elas: {usdMil(ref(d22).final)} contra {usdMil(d22.btc)}). E a cauda é ruim: vender
            tudo na primeira pancada de uma alta que não volta — {piores.map((p) => `${p.moeda} ${vezes(p.razao)} do segurar`).join(", ")}.
          </p>
        </div>
      </div>

      <CurvaCiclo series={series} capital={v.aporte} rotulo={`US$ ${v.aporte} por mês na ${m} desde ${mesAno(ini.inicio)}`} />

      <p className="text-black/65 dark:text-white/65 max-w-3xl">
        O que fez o número na {m}:{" "}
        {grandes.map((o, i) => (
          <span key={i}>
            {i > 0 ? "; " : ""}
            {data(o.t)}, {o.tipo === "venda" ? "vendeu" : "recomprou"} {usdMil(o.valor)} a {preco(o.preco)}
          </span>
        ))}
        .
        {maior && (
          <>
            {" "}
            A maior venda, de {data(maior.venda.t)}, ficou de fora de {maior.depois} pancada{maior.depois === 1 ? "" : "s"} que vieram depois
            {maior.recompra ? (
              <>
                ; o que a salvou foi a {m} sangrar de volta até a limitada, {Math.round((maior.recompra.t - maior.venda.t) / 86_400)} dias depois (
                {data(maior.recompra.t)}).
              </>
            ) : (
              <>, e a limitada dela ainda espera.</>
            )}
          </>
        )}
        {esperando > 1 && pendentes.length > 0 && (
          <>
            {" "}
            Hoje {usdMil(esperando)} esperam em limitadas de {[...new Set(pendentes.map((o) => new Date(o.t * 1000).getUTCFullYear()))].join(" e ")} que o preço
            não alcançou.
          </>
        )}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-xs whitespace-nowrap tabular-nums">
          <thead>
            <tr className="text-left text-black/45 dark:text-white/45">
              <th className="py-1.5 pr-3 font-normal">regra</th>
              <th className="py-1.5 pr-3 font-normal text-right">{m} desde {mesAno(ini.inicio)}</th>
              <th className="py-1.5 pr-3 font-normal text-right">{m} desde 2022</th>
              <th className="py-1.5 pr-3 font-normal text-right">
                {tIni.moedas} moedas, do 1º mês: ganha do segurar · do sorteio · do BTC
              </th>
              <th className="py-1.5 pr-3 font-normal text-right">pior</th>
              <th className="py-1.5 pr-3 font-normal text-right">desde 2022: segurar · sorteio · BTC</th>
              <th className="py-1.5 font-normal text-right">pior</th>
            </tr>
          </thead>
          <tbody>
            {tIni.regras.map((r, k) => {
              const r2 = t22.regras[k];
              const gi = ini.grade[k];
              const g2 = d22.grade[k];
              return (
                <tr key={k} className={`border-t border-black/5 dark:border-white/10 ${mesmaVenda(r.regras, v.referencia) ? "font-semibold" : ""}`}>
                  <td className="py-1.5 pr-3">{nomeDaVenda(r.regras)}</td>
                  <td className="py-1.5 pr-3 text-right">
                    {usdMil(gi.final)} ({vezes(gi.final / ini.segurar)})
                  </td>
                  <td className="py-1.5 pr-3 text-right">
                    {usdMil(g2.final)} ({vezes(g2.final / d22.segurar)})
                  </td>
                  <td className="py-1.5 pr-3 text-right">
                    {r.ganhamDoSegurar} · {r.acimaDoPlacebo} · {r.ganhamDoBtc}
                  </td>
                  <td className="py-1.5 pr-3 text-right">{vezes(r.pior)}</td>
                  <td className="py-1.5 pr-3 text-right">
                    {r2.ganhamDoSegurar} · {r2.acimaDoPlacebo} · {r2.ganhamDoBtc}
                  </td>
                  <td className="py-1.5 text-right">{vezes(r2.pior)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-black/65 dark:text-white/65 max-w-3xl">
        Ficar em dólar depois da venda é a que mais passa do sorteio ({nunca(tIni).map((r) => r.acimaDoPlacebo).join(", ")} de {tIni.moedas} desde o 1º mês;{" "}
        {nunca(t22).map((r) => r.acimaDoPlacebo).join(", ")} desde 2022) — e é a que diz mais claro de onde vem o ganho: ter menos altcoin. Vender 25% limita a
        cauda (a pior fica em {vezes(tIni.regras.find((r) => r.regras.fracao === 0.25 && r.regras.recompra === "queda30")!.pior)} com a recompra 30% abaixo) e
        rende menos quando dá certo. Nenhuma das 12 ganha do BTC na maioria das moedas.
      </p>
      <details className="rounded-lg border border-black/10 dark:border-white/10 px-3 py-2">
        <summary className="cursor-pointer font-medium">As {v.operacoes.length} vendas e recompras da {m} na regra de referência</summary>
        <ul className="mt-2 text-xs">
          {v.operacoes.map((o, i) => (
            <li key={i} className="border-t border-black/5 dark:border-white/10 py-1.5">
              <span className="tabular-nums">{data(o.t)}</span> · <span className={o.tipo === "venda" ? "font-semibold" : ""}>{o.tipo}</span>{" "}
              <span className="tabular-nums">
                {usdMil(o.valor)} a {preco(o.preco)}
              </span>
              <span className="block text-black/45 dark:text-white/45">{o.motivo}</span>
            </li>
          ))}
        </ul>
        {r22.porMoeda === undefined && rIni.porMoeda && (
          <p className="text-xs text-black/45 dark:text-white/45 mt-2">
            A regra de referência moeda a moeda, desde o 1º mês (final ÷ segurar; o sorteio na mediana; o BTC ÷ segurar):{" "}
            {[...rIni.porMoeda]
              .sort((a, b) => b.razao - a.razao)
              .map((x) => `${x.moeda} ${vezes(x.razao)} (${vezes(x.placebo)}, BTC ${vezes(x.btc)})`)
              .join(" · ")}
            .
          </p>
        )}
      </details>
    </div>
  );
}
