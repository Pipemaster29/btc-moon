import LivePrice from "@/components/LivePrice";
import LivePriceProvider from "@/components/LivePriceProvider";
import LiquidityPanel from "@/components/LiquidityPanel";
import PriceChart from "@/components/PriceChart";
import { Pagina } from "@/components/Pagina";
import CicloPanel, { type AltcoinsCiclo, type MedicaoCiclo } from "@/components/CicloPanel";
import type { MarcaCiclo } from "@/components/PriceChart";
import type { PontoCiclo } from "@/components/CurvaCiclo";
import { getBitcoinAnalysis } from "@/lib/bitcoin";
import { getCandles } from "@/lib/bitstamp";
import { montarGraficoCiclo } from "@/lib/graficoCiclo";
import { agendaDaPublicada, type FontesZona, diasDasVelas, quedaMaxima, simularCalendario, simularComVendida, simularExposicao, simularSegurar, simularZona, ZONA_CVDD, ZONAS_DO_FUNDO } from "@/lib/cicloBtc";
import EstudoMoedaPanel, { type EstudoMoeda } from "@/components/EstudoMoedaPanel";
import VixPanel, { type MedicaoVix } from "@/components/VixPanel";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import CvddPanel, { type DadosCvdd } from "@/components/CvddPanel";
import { ajustesDePotencia, cvddDiario, lerCapitulacoes, multiploDeVolume, precoDoPercentil, resumirTsvDeBlocos, serieParaPotencia, urlDoDia, type LinhaCdd } from "@/lib/sinaisDoFundo";
import { getLiquidez } from "@/lib/liquidez";

function formatUsd(value: number): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-black/10 dark:border-white/10 p-4">
      <p className="text-sm text-black/60 dark:text-white/60">{label}</p>
      <p className="text-2xl font-semibold mt-1">{value}</p>
      {hint && (
        <p className="text-xs text-black/40 dark:text-white/40 mt-1">{hint}</p>
      )}
    </div>
  );
}

/**
 * A grade do padrão dos 1.064 / 364 dias, gerada à mão (`npm run medir-ciclo`)
 * e guardada no `main`: o disco do build basta, porque ela só muda quando a
 * regra muda. Sem o arquivo, o painel mostra o resto e cala a grade.
 */
async function getMedicaoCiclo(): Promise<MedicaoCiclo | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data", "ciclo-medicao.json"), "utf8"));
  } catch {
    return null;
  }
}

/**
 * O financiamento diário do BTCUSDT, gravado por `npm run medir-ciclo` no
 * `main`. Os dias depois da gravação contam ZERO — o vendido recebeu de 2% a
 * 30% ao ano em todos os anos medidos, então zero subestima a perna aberta, e
 * nunca a favorece.
 */
async function getFinanciamento(): Promise<(t: number) => number> {
  try {
    const f = JSON.parse(await readFile(path.join(process.cwd(), "data", "btc-financiamento-diario.json"), "utf8")) as { antes: number; dias: [number, number][] };
    const mapa = new Map(f.dias);
    const inicio = (f.dias[0]?.[0] ?? Infinity) + 86_400;
    return (t) => (t < inicio ? f.antes : mapa.get(Math.floor(t / 86_400) * 86_400) ?? 0);
  } catch {
    return () => 0;
  }
}

/**
 * O índice de medo e ganância da alternative.me, sem chave, para a zona dos 364
 * dias: "AAAA-MM-DD" → 0 a 100. O valor de D sai às 00h UTC de D. Sem leitura,
 * nulo — e a zona diz que não sabe, em vez de tratar como neutro.
 */
async function getMedo(): Promise<Record<string, number> | null> {
  try {
    const res = await fetch("https://api.alternative.me/fng/?limit=500&format=json", { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const j = (await res.json()) as { data?: { value?: string; timestamp?: string }[] };
    const out: Record<string, number> = {};
    for (const d of j.data ?? []) {
      const v = Number(d.value);
      const t = Number(d.timestamp) * 1000;
      if (Number.isFinite(v) && v >= 0 && v <= 100 && Number.isFinite(t)) out[new Date(t).toISOString().slice(0, 10)] = v;
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

/**
 * O CDD diário (`scripts/baixar-cdd.mts`, gravado no `main`) e, por cima, os
 * dias que faltam até ontem, lidos ao vivo dos mesmos arquivos públicos da
 * Blockchair (até 14, com cache de uma hora). O CVDD ACUMULA: um dia que não
 * vem para a leitura ali, e o CVDD fica no último dia inteiro — nunca com um
 * buraco no meio. Sem o arquivo, nulo, e a zona do CVDD diz que não sabe.
 */
async function getCdd(): Promise<{ linhas: LinhaCdd[]; ate: number; aoVivo: number } | null> {
  try {
    const arq = JSON.parse(await readFile(path.join(process.cwd(), "data", "btc-cdd-diario.json"), "utf8")) as { dias: LinhaCdd[] };
    const linhas = [...arq.dias];
    const hoje = Math.floor(Date.now() / 1000 / 86_400) * 86_400;
    let aoVivo = 0;
    for (let t = linhas.at(-1)![0] + 86_400; t < hoje && aoVivo < 14; t += 86_400) {
      try {
        const r = await fetch(urlDoDia(t), { next: { revalidate: 3600 } });
        if (!r.ok) break;
        const d = resumirTsvDeBlocos(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"), t);
        linhas.push([t, d.cdd, d.vdd, d.preco]);
        aoVivo++;
      } catch {
        break;
      }
    }
    return { linhas, ate: linhas.at(-1)![0], aoVivo };
  } catch {
    return null;
  }
}

/** As altcoins nas datas do BTC, geradas à mão (`scripts/ciclo-altcoins.mts`) e guardadas no `main`. */
async function getAltcoinsCiclo(): Promise<AltcoinsCiclo | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data", "ciclo-altcoins.json"), "utf8"));
  } catch {
    return null;
  }
}

/** O estudo da HBAR, gerado à mão (`scripts/estudar-moeda.mts HBAR`) e guardado no `main`. */
async function getEstudoHbar(): Promise<EstudoMoeda | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data", "estudo-hbar.json"), "utf8"));
  } catch {
    return null;
  }
}

/** A regra do VIX, gerada à mão (`npm run medir-vix`) e guardada no `main`. */
async function getMedicaoVix(): Promise<MedicaoVix | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data", "vix-medicao.json"), "utf8"));
  } catch {
    return null;
  }
}

/** Um ponto por semana, mais os dias de operação e o último: ~700 pontos por linha em vez de ~4.700. */
function semanal(curva: { t: number; patrimonio: number }[], manter: Set<number>): PontoCiclo[] {
  return curva.filter((p, i) => i % 7 === 0 || i === curva.length - 1 || manter.has(p.t)).map((p) => ({ t: p.t, v: p.patrimonio }));
}

/**
 * O ciclo roda a cada montagem da página, sobre as mesmas velas diárias do
 * gráfico (a Bitstamp, com cache de uma hora): são ~4.700 dias e um laço,
 * milissegundos. Assim o "agora" do painel anda com o preço, e não com a
 * última vez que alguém rodou a medição.
 */
async function getCiclo() {
  try {
    const [velas, taxa, medo, cdd] = await Promise.all([getCandles("1d"), getFinanciamento(), getMedo(), getCdd()]);
    const dias = diasDasVelas(velas);
    const vendida = simularComVendida(dias, undefined, undefined, taxa);
    // Os sinais de fundo (CVDD, volume, lei de potência): o que a zona lê além das velas, e "não sei" quando falta.
    const cvdd = cdd ? cvddDiario(cdd.linhas) : null;
    const volMult = multiploDeVolume(dias);
    const ajustes = cdd ? ajustesDePotencia(serieParaPotencia(cdd.linhas, dias)) : null;
    const fontes: FontesZona = {
      medo: medo ? (t) => medo[new Date(t * 1000).toISOString().slice(0, 10)] : undefined,
      cvdd: cvdd ? (t) => cvdd.get(t) : undefined,
      volume: (t) => volMult.get(t),
      percentil: ajustes ? (t, p) => precoDoPercentil(ajustes, t, p) : undefined,
    };
    const adaptativo = vendida.base;
    const calendario = simularCalendario(dias);
    const segurar = simularSegurar(dias);
    const operacoes = new Set([...adaptativo.marcas, ...calendario.marcas].map((m) => m.t));
    // A zona dos 364 dias, cada regra uma vez: o "agora" vai para o painel, as entradas para o gráfico.
    const zonas = ZONAS_DO_FUNDO.map((z) => ({ nome: z.nome, zona: z.zona, r: simularZona(dias, vendida, fontes, z.zona) }));
    const ultimo = dias.at(-1)!;
    // A regra com a compra antecipada pelo CVDD (Emenda 6): a nomeada de 10%, contada em ordens como a publicada.
    const zonaCvdd = zonas.find((z) => z.zona === ZONA_CVDD);
    const dadosCvdd: DadosCvdd | null =
      cdd && cvdd
        ? {
            serie: dias
              .filter((d, i) => (i % 7 === 0 || i === dias.length - 1) && cvdd.has(d.t))
              .map((d) => ({ t: d.t, c: Number(d.fecho.toPrecision(6)), v: Number(cvdd.get(d.t)!.toPrecision(6)) })),
            capitulacoes: lerCapitulacoes(dias, cvdd, volMult, ajustes),
            hoje: cvdd.has(ultimo.t) ? { t: ultimo.t, fecho: ultimo.fecho, cvdd: cvdd.get(ultimo.t)!, volume: volMult.get(ultimo.t) ?? null } : null,
            ate: cdd.ate,
            aoVivo: cdd.aoVivo,
            regra: zonaCvdd
              ? {
                  margem: zonaCvdd.zona.cvdd!,
                  entradas: zonaCvdd.r.entradas.map((e) => ({ t: e.t, preco: e.preco })),
                  agora: zonaCvdd.r.agora,
                  aVista: simularExposicao(dias, zonaCvdd.r.agenda(true), taxa).final,
                  comVendida: simularExposicao(dias, zonaCvdd.r.agenda(), taxa).final,
                }
              : null,
          }
        : null;
    const marcas: MarcaCiclo[] = [
      ...adaptativo.marcas.map((m) => ({ t: m.t, tipo: m.tipo })),
      ...calendario.marcas.map((m) => ({ t: m.t, tipo: m.tipo === "compra" ? ("cal-compra" as const) : ("cal-venda" as const) })),
    ];
    return {
      marcas,
      // O último candle FECHADO: `diasDasVelas` tira o de hoje, que ainda está aberto.
      ultimoDia: dias.at(-1)?.t ?? NaN,
      adaptativo: { ...adaptativo, quedaMax: quedaMaxima(adaptativo.curva), curva: [], dias: [] },
      vendida: { final: vendida.final, quedaMax: quedaMaxima(vendida.curva), pernas: vendida.pernas },
      // O livro de ordens: as mesmas decisões contadas em unidades, à vista e com a vendida.
      ordens: (() => {
        const aVista = simularExposicao(dias, agendaDaPublicada(vendida, true), taxa);
        const comVendida = simularExposicao(dias, agendaDaPublicada(vendida), taxa);
        return { aVista: aVista.operacoes, comVendida: comVendida.operacoes, finalAVista: aVista.final, finalComVendida: comVendida.final };
      })(),
      calendario: { ...calendario, quedaMax: quedaMaxima(calendario.curva), curva: [] },
      segurar: { final: segurar.at(-1)?.patrimonio ?? NaN, quedaMax: quedaMaxima(segurar) },
      series: [
        { nome: "comprado + vendido 1x", cor: "ad" as const, pontos: semanal(vendida.curva, operacoes) },
        { nome: "só comprado ou em caixa", cor: "sc" as const, pontos: semanal(adaptativo.curva, operacoes) },
        { nome: "calendário do post", cor: "cal" as const, pontos: semanal(calendario.curva, operacoes) },
        { nome: "comprar e segurar", cor: "seg" as const, pontos: semanal(segurar, operacoes) },
      ],
      precoAgora: dias.at(-1)!.fecho,
      // Os gráficos das operações: o mapa desde 2013 e o zoom de cada uma, com o motivo que o motor gravou.
      grafico: montarGraficoCiclo(dias, vendida, zonas.map((z) => z.r.entradas), undefined, cvdd ?? undefined),
      cvdd: dadosCvdd,
      // A zona dos 364 dias: o que cada gatilho fez neste fundo e o que fica no livro para a vela de hoje.
      zona: {
        medoHoje: medo
          ? (() => {
              const hoje = Object.keys(medo).sort().at(-1)!;
              return { dia: hoje, valor: medo[hoje] };
            })()
          : null,
        linhas: zonas.map((z) => ({ nome: z.nome, agora: z.r.agora })),
      },
    };
  } catch {
    return null;
  }
}

export default async function Home() {
  // O painel de liquidez lê o FRED e pode voltar nulo quando ele está fora; a
  // página inteira não pode depender disso, então as duas leituras correm em
  // paralelo e a de liquidez tem direito a falhar sozinha.
  const [analysis, liquidez, ciclo, medicaoCiclo, altcoinsCiclo, estudoHbar, medicaoVix] = await Promise.all([
    getBitcoinAnalysis(),
    getLiquidez(),
    getCiclo(),
    getMedicaoCiclo(),
    getAltcoinsCiclo(),
    getEstudoHbar(),
    getMedicaoVix(),
  ]);

  const rsiSignal =
    analysis.rsi14 >= 70
      ? "Sobrecomprado"
      : analysis.rsi14 <= 30
        ? "Sobrevendido"
        : "Neutro";
  const trendSignal = analysis.sma7 >= analysis.sma30 ? "Alta" : "Baixa";

  return (
    <LivePriceProvider>
      <Pagina>
          <header>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Bitcoin</h1>
            <p className="text-black/60 dark:text-white/60 mt-1 mb-3">
              A referência do mercado, com os eventos que o moveram marcados no
              gráfico. O garimpo das moedas manipuladas fica nas outras abas.
            </p>
            {/* A cotação ao vivo vem da KuCoin; o histórico continua vindo da
              Bitstamp, então a variação usa o fechamento de ontem como base. */}
            <LivePrice referenceClose={analysis.previousClose} />
          </header>

          <PriceChart ciclo={ciclo?.marcas ?? []} />

          <section className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <StatCard
              label="Preço atual"
              value={formatUsd(analysis.currentPrice)}
            />
            <StatCard label="SMA 7d" value={formatUsd(analysis.sma7)} />
            <StatCard label="SMA 30d" value={formatUsd(analysis.sma30)} />
            <StatCard label="EMA 12d" value={formatUsd(analysis.ema12)} />
            <StatCard
              label="Volatilidade anualizada"
              value={`${analysis.volatility.toFixed(1)}%`}
            />
            <StatCard
              label="RSI 14d"
              value={analysis.rsi14.toFixed(1)}
              hint={rsiSignal}
            />
          </section>

          <section className="rounded-xl border border-black/10 dark:border-white/10 p-4">
            <p className="text-sm text-black/60 dark:text-white/60">
              Tendência (SMA7 vs SMA30)
            </p>
            <p className="text-xl font-semibold mt-1">{trendSignal}</p>
          </section>

          {ciclo && (
            <CicloPanel
              adaptativo={ciclo.adaptativo}
              vendida={ciclo.vendida}
              calendario={ciclo.calendario}
              segurar={ciclo.segurar}
              series={ciclo.series}
              precoAgora={analysis.currentPrice}
              medicao={medicaoCiclo}
              altcoins={altcoinsCiclo}
              ordens={ciclo.ordens}
              ultimoDia={ciclo.ultimoDia}
              zona={ciclo.zona}
              grafico={ciclo.grafico}
              cvdd={ciclo.cvdd ? <CvddPanel d={ciclo.cvdd} publicada={{ aVista: ciclo.ordens.finalAVista, comVendida: ciclo.ordens.finalComVendida }} sinais={medicaoCiclo?.zona?.sinais ?? null} /> : null}
            />
          )}

          {estudoHbar && ciclo && <EstudoMoedaPanel e={estudoHbar} procurando={ciclo.adaptativo.estado.procurando} gatilho={ciclo.adaptativo.estado.parada?.nivel ?? ciclo.adaptativo.estado.gatilho} />}

          {medicaoVix && <VixPanel m={medicaoVix} />}

          {liquidez && <LiquidityPanel dados={liquidez} />}

          <footer className="text-xs text-black/40 dark:text-white/40">
            Preços via API pública da Bitstamp, com histórico desde 2011. Não é
            recomendação de investimento.
          </footer>
      </Pagina>
    </LivePriceProvider>
  );
}
