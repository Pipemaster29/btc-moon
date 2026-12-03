/**
 * "Compre BTC com o VIX acima de 30, apare abaixo de 15" na aba Bitcoin: a
 * regra, o passado contra as duas réguas e os 5.000 futuros. O veredito vem
 * antes do número grande, porque o número grande é sorte da data de começo.
 *
 * Lê `data/vix-medicao.json` (`npm run medir-vix`), gerado à mão e guardado no
 * `main`: o estado de "agora" é o do dia da medição, e a tela diz qual.
 */
import CurvaCiclo, { type SerieCiclo } from "./CurvaCiclo";
import type { OrdemVix, RegrasVix } from "@/lib/vixBtc";

interface Ficha {
  final: number;
  anual: number;
  queda: number;
  sharpe: number;
}
interface Trecho {
  de: number;
  ate: number;
  exposicaoMedia: number;
  regra: Ficha;
  segurar: Ficha;
  mistura: Ficha;
  ordens: number;
}
interface Futuro {
  semTendencia: boolean;
  caminhos: number;
  percentis: number[];
  regra: { final: number[]; queda: number; perde: number };
  segurar: { final: number[]; queda: number; perde: number };
  regraGanha: number;
  ordensMedianas: number;
}
export interface MedicaoVix {
  geradoEm: string;
  regras: RegrasVix;
  capital: number;
  hoje: { t: number; btc: number; vix: number; estado: "caixa" | "cheia" | "aparada"; exposicao: number };
  inteiro: Trecho;
  desdeACompra: Trecho;
  metades: [Trecho, Trecho];
  ordens: OrdemVix[];
  curvas: { regra: [number, number][]; segurar: [number, number][]; mistura: [number, number][] };
  grade: { n: number; posicao: number; medianaSharpe: number; melhor: { compraAcima: number; aparaAbaixo: number; aparada: number; sharpe: number }; ganhamDaMistura: number; ganhamNasDuas: number };
  placebo: { n: number; acimaFinal: number; acimaSharpe: number; finalMediano: number; sharpeMediano: number };
  futuros: [Futuro, Futuro];
}

const usd = (v: number) => `US$ ${Math.round(v).toLocaleString("pt-BR")}`;
const usdCurto = (v: number) =>
  v >= 1e6 ? `US$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mi` : v >= 1e3 ? `US$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : usd(v);
const data = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`;
const n2 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ESTADO: Record<MedicaoVix["hoje"]["estado"], string> = {
  caixa: "em caixa, esperando o primeiro pânico",
  cheia: "100% em BTC desde o último pânico, esperando o VIX cair abaixo de 15 para aparar",
  aparada: "aparada, esperando o próximo VIX acima de 30 para recomprar",
};

function TabelaTrecho({ titulo, c }: { titulo: string; c: Trecho }) {
  const linhas: [string, Ficha, boolean][] = [
    ["Regra do VIX", c.regra, true],
    ["Segurar BTC", c.segurar, false],
    [`${Math.round(c.exposicaoMedia * 100)}% fixo, mensal`, c.mistura, false],
  ];
  return (
    <div className="overflow-x-auto">
      <p className="text-xs text-black/50 dark:text-white/50 mb-1">
        {titulo}: {data(c.de)} a {data(c.ate)} · {c.ordens} ordens · exposição média {Math.round(c.exposicaoMedia * 100)}%
      </p>
      <table className="w-full min-w-[480px] text-sm tabular-nums whitespace-nowrap">
        <thead className="text-xs text-black/45 dark:text-white/45">
          <tr className="text-left">
            <th className="font-normal py-1">US$ 10 mil em</th>
            <th className="font-normal text-right">viram</th>
            <th className="font-normal text-right">ao ano</th>
            <th className="font-normal text-right">pior queda</th>
            <th className="font-normal text-right">Sharpe</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(([nome, f, destaque]) => (
            <tr key={nome} className={`border-t border-black/5 dark:border-white/10 ${destaque ? "font-semibold" : ""}`}>
              <td className="py-1">{nome}</td>
              <td className="text-right">{usdCurto(f.final)}</td>
              <td className="text-right">{pct(f.anual)}</td>
              <td className="text-right">{pct(f.queda)}</td>
              <td className="text-right">{n2(f.sharpe)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelaFuturo({ f, capital }: { f: Futuro; capital: number }) {
  return (
    <div className="overflow-x-auto">
      <p className="text-sm font-medium">{f.semTendencia ? "Sem a tendência do passado" : "O passado se repete"}</p>
      <p className="text-xs text-black/50 dark:text-white/50 mb-1">
        {f.semTendencia
          ? "a alta média do BTC de 2014–2026 tirada de cada dia: o preço anda de lado, com a mesma agitação e os mesmos pânicos"
          : "os dias sorteados de 2014–2026, com a alta média que o BTC teve neles"}{" "}
        · a regra ganha do segurar em <strong>{Math.round(f.regraGanha * 100)}%</strong> dos caminhos
      </p>
      <table className="w-full min-w-[520px] text-sm tabular-nums whitespace-nowrap">
        <thead className="text-xs text-black/45 dark:text-white/45">
          <tr className="text-left">
            <th className="font-normal py-1">{usdCurto(capital)} em 3 anos</th>
            <th className="font-normal text-right">ruim (5%)</th>
            <th className="font-normal text-right">mediano</th>
            <th className="font-normal text-right">bom (95%)</th>
            <th className="font-normal text-right">queda mediana</th>
            <th className="font-normal text-right">termina no prejuízo</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["Regra do VIX", f.regra, true],
              ["Segurar BTC", f.segurar, false],
            ] as const
          ).map(([nome, x, destaque]) => (
            <tr key={nome} className={`border-t border-black/5 dark:border-white/10 ${destaque ? "font-semibold" : ""}`}>
              <td className="py-1">{nome}</td>
              <td className="text-right">{usdCurto(x.final[0])}</td>
              <td className="text-right">{usdCurto(x.final[2])}</td>
              <td className="text-right">{usdCurto(x.final[4])}</td>
              <td className="text-right">{pct(x.queda)}</td>
              <td className="text-right">{Math.round(x.perde * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function VixPanel({ m }: { m: MedicaoVix }) {
  const r = m.regras;
  const series: SerieCiclo[] = [
    { nome: "regra do VIX", cor: "ad", pontos: m.curvas.regra.map(([t, v]) => ({ t, v })) },
    { nome: `${Math.round(m.inteiro.exposicaoMedia * 100)}% fixo`, cor: "sc", pontos: m.curvas.mistura.map(([t, v]) => ({ t, v })) },
    { nome: "segurar", cor: "seg", pontos: m.curvas.segurar.map(([t, v]) => ({ t, v })) },
  ];
  const [fRepete, fSemTend] = m.futuros;

  return (
    <section className="rounded-xl border border-black/10 dark:border-white/10 p-4 flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">Compre BTC com o VIX acima de {r.compraAcima}, apare abaixo de {r.aparaAbaixo}</h2>
        <p className="text-sm text-black/60 dark:text-white/60 mt-1">
          O VIX é o medo do mercado de ações americano. A regra: começa em caixa; no primeiro dia com o VIX da véspera acima de {r.compraAcima},
          vai a {Math.round(r.cheia * 100)}% do patrimônio em BTC; no primeiro dia abaixo de {r.aparaAbaixo} depois disso, vende até sobrar{" "}
          {Math.round(r.aparada * 100)}%. Custo de {(r.custo * 100).toLocaleString("pt-BR")}% por lado. VIX do FRED, BTC da Bitstamp.
        </p>
      </div>

      <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.05] p-3 text-sm flex flex-col gap-1.5">
        <p className="font-semibold">O veredito: o VIX não escolhe o momento do BTC.</p>
        <p>
          Desde 2014 a regra faz {usdCurto(m.inteiro.regra.final)} contra {usdCurto(m.inteiro.segurar.final)} do segurar — mas só porque o VIX não passou de{" "}
          {r.compraAcima} até {data(m.ordens[0].t)}, e ela atravessou a queda de 2014 em caixa. É a data de começo, não leitura: <strong>do dia da primeira
          compra em diante, segurar faz {usdCurto(m.desdeACompra.segurar.final)} e a regra {usdCurto(m.desdeACompra.regra.final)}</strong>, com o Sharpe
          empatado com {Math.round(m.desdeACompra.exposicaoMedia * 100)}% fixo ({n2(m.desdeACompra.regra.sharpe)} contra {n2(m.desdeACompra.mistura.sharpe)}).
        </p>
        <p>
          De 2020 em diante ela perde do segurar e do {Math.round(m.metades[1].exposicaoMedia * 100)}% fixo. Na grade de {m.grade.n} limiares e aparas, {m.grade.ganhamNasDuas} ganham da
          mistura de mesma exposição nas duas metades. No placebo — o mesmo VIX deslocado no tempo, {m.placebo.n} vezes — {m.placebo.acimaSharpe} passam
          do Sharpe dela ({Math.round((m.placebo.acimaSharpe / m.placebo.n) * 100)}%): fica entre as melhores, mas dentro do acaso, e o desde 2014 inteiro
          carrega a sorte do começo em caixa.
        </p>
        <p>
          O que a regra entrega de verdade é <strong>menos queda</strong>: no futuro sem tendência, a queda mediana é {pct(fSemTend.regra.queda)} contra{" "}
          {pct(fSemTend.segurar.queda)} do segurar, porque metade do dinheiro fica em caixa a maior parte do tempo. Isso a mistura fixa também entrega.
        </p>
      </div>

      <div>
        <p className="text-sm">
          <span className="text-black/50 dark:text-white/50">Em {data(m.hoje.t)}:</span> VIX {m.hoje.vix.toLocaleString("pt-BR")}, BTC {usd(m.hoje.btc)} — a
          regra está {ESTADO[m.hoje.estado]}.
        </p>
      </div>

      <CurvaCiclo series={series} capital={m.capital} />

      <div className="grid gap-4 lg:grid-cols-2">
        <TabelaTrecho titulo="Desde 2014" c={m.inteiro} />
        <TabelaTrecho titulo="Desde a 1ª compra" c={m.desdeACompra} />
        <TabelaTrecho titulo="2014–2019" c={m.metades[0]} />
        <TabelaTrecho titulo="2020–hoje" c={m.metades[1]} />
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-black/60 dark:text-white/60">As {m.ordens.length} ordens desde 2014</summary>
        <div className="overflow-x-auto mt-2">
          <table className="w-full min-w-[480px] tabular-nums whitespace-nowrap">
            <thead className="text-xs text-black/45 dark:text-white/45">
              <tr className="text-left">
                <th className="font-normal py-1">dia</th>
                <th className="font-normal">ordem</th>
                <th className="font-normal text-right">VIX</th>
                <th className="font-normal text-right">BTC</th>
                <th className="font-normal text-right">em BTC depois</th>
                <th className="font-normal text-right">patrimônio</th>
              </tr>
            </thead>
            <tbody>
              {m.ordens.map((o) => (
                <tr key={o.t} className="border-t border-black/5 dark:border-white/10">
                  <td className="py-1">{data(o.t)}</td>
                  <td>{o.tipo === "compra" ? "compra" : "apara"}</td>
                  <td className="text-right">{o.vix.toLocaleString("pt-BR")}</td>
                  <td className="text-right">{usd(o.preco)}</td>
                  <td className="text-right">{Math.round(o.exposicao * 100)}%</td>
                  <td className="text-right">{usd(o.patrimonio)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="flex flex-col gap-3">
        <div>
          <h3 className="font-semibold">O futuro: {fRepete.caminhos.toLocaleString("pt-BR")} caminhos de 3 anos</h3>
          <p className="text-sm text-black/60 dark:text-white/60 mt-1">
            Cada caminho é feito de trechos sorteados de 2014–2026 (60 dias em média), com o retorno do BTC e o VIX do MESMO dia juntos — é a relação entre os
            dois que a regra aposta. Começa de {data(m.hoje.t)}, com {usdCurto(m.capital)} e a regra no estado de hoje. O futuro não sai de um mundo que não
            aconteceu: o pior pânico e o pior crash são os do passado.
          </p>
        </div>
        <TabelaFuturo f={fRepete} capital={m.capital} />
        <TabelaFuturo f={fSemTend} capital={m.capital} />
      </div>

      <p className="text-xs text-black/40 dark:text-white/40">
        Medido em {new Date(m.geradoEm).toLocaleDateString("pt-BR", { timeZone: "UTC" })} com <code>npm run medir-vix</code>. A regra veio pronta do pedido e não foi
        pré-registrada: a grade está aqui para mostrar que mudar os limiares não a salva. Não é recomendação de investimento.
      </p>
    </section>
  );
}
