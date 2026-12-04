"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  HistogramSeries,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle, Timeframe } from "@/lib/bitstamp";
import { useLivePrice } from "./LivePriceProvider";
import { useEscuro } from "./Tema";
import {
  EVENT_KIND_COLOR,
  MARKET_EVENTS,
  eventTime,
} from "@/lib/events";
import { fasesEntre, grudarNasVelas } from "@/lib/lua";
const TIMEFRAME_LABELS: { value: Timeframe; label: string }[] = [
  { value: "1h", label: "1H" },
  { value: "4h", label: "4H" },
  { value: "1d", label: "1D" },
  { value: "1w", label: "1S" },
];



const UP_COLOR = "#0ECB81";
const DOWN_COLOR = "#F6465D";
/** Tinta neutra da lua: ela não é um lado do mercado e não deve parecer um. */
const MOON_COLOR = "#898781";

/**
 * Acima disto os marcadores de lua viram uma cerca.
 *
 * São 12,4 lunações por ano — cento e oitenta na série diária inteira. O corte
 * é em velas visíveis, e não em dias, para valer igual nos quatro timeframes.
 */
const MAX_VELAS_COM_LUA = 400;

/**
 * As marcas do padrão dos 1.064 / 364 dias (`lib/cicloBtc.ts`). A compra e a
 * venda usam o verde e o vermelho das velas, com a seta e o texto carregando o
 * sentido — sem depender da cor. O calendário literal fica em cinza, com o
 * círculo: é a régua, não a carteira.
 */
export interface MarcaCiclo {
  /** Segundos desde 1970, UTC. */
  t: number;
  tipo: "compra" | "venda" | "fundo falso" | "topo falso" | "cal-compra" | "cal-venda";
}
const TEXTO_CICLO: Record<MarcaCiclo["tipo"], string> = {
  compra: "compra · fecha short",
  venda: "venda · abre short",
  "fundo falso": "fundo falso",
  "topo falso": "topo falso",
  "cal-compra": "364d",
  "cal-venda": "1064d",
};

/** Referência estável para o estado vazio, para não refazer efeitos a cada render. */
const EMPTY_CANDLES: Candle[] = [];

/** Duração de cada período, para saber a qual vela um tick ao vivo pertence. */
const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
  "1w": 604800,
};


export default function PriceChart({ ciclo = [] }: { ciclo?: MarcaCiclo[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);

  const [timeframe, setTimeframe] = useState<Timeframe>("1d");
  const [logScale, setLogScale] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [showMoons, setShowMoons] = useState(false);
  const [showCiclo, setShowCiclo] = useState(true);

  // Resultado e erro carregam junto o timeframe a que pertencem, de modo que
  // "carregando" seja estado derivado em vez de um setState dentro do efeito.
  const [loaded, setLoaded] = useState<{ tf: Timeframe; candles: Candle[] } | null>(null);
  const [failure, setFailure] = useState<{ tf: Timeframe; message: string } | null>(null);

  const candles = useMemo(
    () => (loaded?.tf === timeframe ? loaded.candles : EMPTY_CANDLES),
    [loaded, timeframe],
  );
  const error = failure?.tf === timeframe ? failure.message : null;
  const loading = !error && loaded?.tf !== timeframe;

  // O tema escolhido (`lib/tema.ts`), e não o do aparelho: o canvas não lê o `dark:` do CSS.
  const isDark = useEscuro();
  const { tick } = useLivePrice();

  // A vela em formação vive fora do React: ela muda a cada tick e só o
  // lightweight-charts precisa saber disso.
  const liveBarRef = useRef<CandlestickData<Time> | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/candles?tf=${timeframe}`, { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
        return body.candles as Candle[];
      })
      .then((data) => setLoaded({ tf: timeframe, candles: data }))
      .catch((err: Error) => {
        if (err.name !== "AbortError") {
          setFailure({ tf: timeframe, message: err.message });
        }
      });

    return () => controller.abort();
  }, [timeframe]);

  // Criação do gráfico — UMA vez. As cores do tema entram no efeito de baixo,
  // por `applyOptions`. Até 04/12 o gráfico era refeito a cada troca de tema, e
  // o efeito que põe as velas só roda quando elas mudam: o gráfico novo ficava
  // com a vela ao vivo e nada mais. Com o botão de tema, isso era toda troca.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      layout: {
        background: { color: "transparent" },
        attributionLogo: false,
      },
      timeScale: {
        timeVisible: true,
        // Sem isto o fitContent não consegue comprimir as ~5.500 velas
        // diárias desde 2011: o espaçamento mínimo padrão exigiria uma tela
        // muito mais larga, e o gráfico abriria cortado nos anos recentes.
        minBarSpacing: 0.02,
      },
      crosshair: { mode: 0 },
      autoSize: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: UP_COLOR,
      downColor: DOWN_COLOR,
      borderUpColor: UP_COLOR,
      borderDownColor: DOWN_COLOR,
      wickUpColor: UP_COLOR,
      wickDownColor: DOWN_COLOR,
    });
    // Margens folgadas viram muita coisa na escala log, onde a folga é
    // multiplicativa: o padrão levava o topo do eixo à casa dos milhões.
    candleSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.06, bottom: 0.06 },
    });

    // Volume em painel próprio, como nas plataformas de trading. Sobrepor os
    // dois na mesma escala fazia o eixo de preço descer abaixo de zero.
    const volumeSeries = chart.addSeries(
      HistogramSeries,
      { priceFormat: { type: "volume" }, priceScaleId: "" },
      1,
    );

    const panes = chart.panes();
    if (panes.length > 1) {
      panes[0].setHeight(320);
      panes[1].setHeight(100);
    }

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    markersRef.current = createSeriesMarkers(candleSeries, []);

    return () => {
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      markersRef.current = null;
    };
  }, []);

  // As cores do tema, no gráfico que já existe: as velas, a escala e o zoom ficam.
  useEffect(() => {
    const textColor = isDark ? "#B7BDC6" : "#4B5563";
    const gridColor = isDark ? "#1F2329" : "#E5E7EB";
    chartRef.current?.applyOptions({
      layout: { textColor },
      grid: { vertLines: { color: gridColor }, horzLines: { color: gridColor } },
      rightPriceScale: { borderColor: gridColor },
      timeScale: { borderColor: gridColor },
    });
  }, [isDark]);

  // Alimenta as séries com os candles carregados.
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !volumeSeries || candles.length === 0) return;

    const candleData: CandlestickData<Time>[] = candles.map((c) => ({
      time: c.time as UTCTimestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    candleSeries.setData(candleData);
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? `${UP_COLOR}55` : `${DOWN_COLOR}55`,
      })),
    );

    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  // Escala logarítmica: com o preço saindo de US$ 10 em 2011 para seis dígitos,
  // a escala linear achata mais de uma década contra o eixo.
  useEffect(() => {
    candleSeriesRef.current?.priceScale().applyOptions({
      mode: logScale ? 1 : 0,
    });
  }, [logScale, candles]);

  // A última vela segue o preço ao vivo. Sem isto o gráfico congela no
  // fechamento vindo da Bitstamp enquanto a cotação acima dele continua andando.
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series || !tick || candles.length === 0) return;

    const bucket = TIMEFRAME_SECONDS[timeframe];
    const last = candles[candles.length - 1];
    const nowBucket = Math.floor(Date.now() / 1000 / bucket) * bucket;

    let bar = liveBarRef.current;

    if (nowBucket > last.time) {
      // O período virou e a vela nova ainda não existe nos dados carregados.
      if (!bar || bar.time !== nowBucket) {
        bar = {
          time: nowBucket as UTCTimestamp,
          open: tick.price,
          high: tick.price,
          low: tick.price,
          close: tick.price,
        };
      }
    } else if (!bar || bar.time !== last.time) {
      // Ainda dentro do último período carregado: continua a vela existente,
      // preservando abertura, máxima e mínima já registradas.
      bar = {
        time: last.time as UTCTimestamp,
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      };
    }

    bar.high = Math.max(bar.high, tick.price);
    bar.low = Math.min(bar.low, tick.price);
    bar.close = tick.price;
    liveBarRef.current = bar;

    series.update(bar);
  }, [tick, candles, timeframe]);

  // Trocar de timeframe ou recarregar dados invalida a vela acumulada.
  useEffect(() => {
    liveBarRef.current = null;
  }, [timeframe, candles]);

  // Marcadores de evento, recalculados conforme o intervalo visível.
  useEffect(() => {
    const chart = chartRef.current;
    const plugin = markersRef.current;
    if (!chart || !plugin || candles.length === 0) return;

    const render = () => {
      const range = chart.timeScale().getVisibleRange();
      const from = range ? Number(range.from) : candles[0].time;
      const to = range ? Number(range.to) : candles[candles.length - 1].time;

      const eventMarkers: SeriesMarker<Time>[] = showEvents
        ? MARKET_EVENTS.filter((e) => {
            const seconds = eventTime(e);
            return seconds >= from && seconds <= to;
          }).map((e) => ({
            time: eventTime(e) as UTCTimestamp,
            position: "belowBar" as const,
            color: EVENT_KIND_COLOR[e.kind],
            shape: "arrowUp" as const,
            text: e.short,
          }))
        : [];

      // As luas só entram quando o gráfico está perto o bastante para elas
      // caberem. São 12,4 por ano: a série diária inteira desde 2011 teria mais
      // de cento e oitenta, empilhadas em cima do preço, e a biblioteca as
      // desenharia todas. É por isso que a legenda manda aproximar.
      const passo = TIMEFRAME_SECONDS[timeframe];
      const cabem = showMoons && (to - from) / passo <= MAX_VELAS_COM_LUA;
      const moonMarkers: SeriesMarker<Time>[] = cabem
        ? grudarNasVelas(
            fasesEntre(from, to),
            candles.map((c) => c.time),
            passo,
          ).map((f) => ({
            time: f.time as UTCTimestamp,
            position: "aboveBar" as const,
            // A cor não distingue nada aqui de propósito: quem separa nova de
            // cheia é o glifo, que continua legível impresso e sem cor.
            color: MOON_COLOR,
            // `size: 0` apaga a forma e deixa só o texto. Sem isso a biblioteca
            // desenha um círculo cinza E o emoji em cima dele — dois símbolos
            // para a mesma coisa, e o círculo ainda parecia a fase errada.
            size: 0,
            shape: "circle" as const,
            text: f.fase === "nova" ? "🌑" : "🌕",
          }))
        : [];

      // O ciclo é diário: no 1H e no 4H a marca cai na vela que contém o dia,
      // e só entra se essa vela estiver carregada (o 1H guarda 90 dias).
      const passoCiclo = TIMEFRAME_SECONDS[timeframe];
      const primeira = candles[0].time;
      const cicloMarkers: SeriesMarker<Time>[] = showCiclo
        ? ciclo
            .filter((m) => m.t >= from - passoCiclo && m.t <= to && m.t >= primeira)
            .map((m) => {
              const sobe = m.tipo === "compra" || m.tipo === "topo falso" || m.tipo === "cal-compra";
              const cal = m.tipo.startsWith("cal-");
              return {
                time: (Math.floor((m.t - primeira) / passoCiclo) * passoCiclo + primeira) as UTCTimestamp,
                position: sobe ? ("belowBar" as const) : ("aboveBar" as const),
                color: cal ? MOON_COLOR : sobe ? UP_COLOR : DOWN_COLOR,
                shape: cal ? ("circle" as const) : sobe ? ("arrowUp" as const) : ("arrowDown" as const),
                text: TEXTO_CICLO[m.tipo],
              };
            })
        : [];

      // A biblioteca exige os marcadores em ordem cronológica.
      plugin.setMarkers(
        [...eventMarkers, ...moonMarkers, ...cicloMarkers].sort(
          (a, b) => Number(a.time) - Number(b.time),
        ),
      );
    };

    render();
    const timeScale = chart.timeScale();
    timeScale.subscribeVisibleTimeRangeChange(render);
    return () => timeScale.unsubscribeVisibleTimeRangeChange(render);
  }, [candles, showEvents, showMoons, showCiclo, ciclo, timeframe]);



  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          {TIMEFRAME_LABELS.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setTimeframe(value)}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                timeframe === value
                  ? "bg-[#F0B90B] text-black font-medium"
                  : "hover:bg-black/5 dark:hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}

          <span className="mx-1 h-4 w-px bg-black/10 dark:bg-white/15" />

          <button
            onClick={() => setLogScale((on) => !on)}
            aria-pressed={logScale}
            title="Alterna entre escala logarítmica e linear"
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              logScale
                ? "bg-black/10 dark:bg-white/15 font-medium"
                : "hover:bg-black/5 dark:hover:bg-white/10 opacity-60"
            }`}
          >
            log
          </button>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <button
            onClick={() => setShowEvents((on) => !on)}
            aria-pressed={showEvents}
            title="Marca no gráfico os eventos que moveram o mercado cripto"
            className={`px-2 py-1 text-xs rounded-md border transition-colors ${
              showEvents
                ? "border-current text-[#A78BFA]"
                : "border-transparent opacity-40 hover:opacity-70"
            }`}
          >
            ▲ Eventos
          </button>

          {ciclo.length > 0 && (
            <button
              onClick={() => setShowCiclo((on) => !on)}
              aria-pressed={showCiclo}
              title="Compras e vendas do padrão dos 1.064 / 364 dias — o painel abaixo explica"
              className={`px-2 py-1 text-xs rounded-md border transition-colors ${
                showCiclo
                  ? "border-current text-[#0a7d43] dark:text-[#0ECB81]"
                  : "border-transparent opacity-40 hover:opacity-70"
              }`}
            >
              ⇅ Ciclo 1064/364
            </button>
          )}

          <button
            onClick={() => setShowMoons((on) => !on)}
            aria-pressed={showMoons}
            title="Marca lua nova e lua cheia — aparecem ao aproximar o gráfico"
            className={`px-2 py-1 text-xs rounded-md border transition-colors ${
              showMoons
                ? "border-current text-black/60 dark:text-white/60"
                : "border-transparent opacity-40 hover:opacity-70"
            }`}
          >
            🌕 Lua
          </button>
        </div>
      </div>

      <div className="relative rounded-xl border border-black/10 dark:border-white/10 overflow-hidden">
        <div ref={containerRef} className="h-[460px] w-full" />

        {loading && (
          <div className="absolute inset-0 grid place-items-center bg-white/60 dark:bg-black/60 text-sm">
            Carregando candles…
          </div>
        )}
        {error && (
          <div className="absolute inset-0 grid place-items-center bg-white/80 dark:bg-black/80 text-sm text-[#F6465D] px-4 text-center">
            {error}
          </div>
        )}
      </div>

      {candles.length > 0 && (
        <p className="text-xs text-black/40 dark:text-white/40">
          {candles.length.toLocaleString("pt-BR")} velas ·{" "}
          {new Date(candles[0].time * 1000).toLocaleDateString("pt-BR")} até{" "}
          {new Date(
            candles[candles.length - 1].time * 1000,
          ).toLocaleDateString("pt-BR")}
          {showMoons
            ? " · 🌑 lua nova e 🌕 lua cheia aparecem com menos de 400 velas na tela — aproxime"
            : ""}
        </p>
      )}
    </section>
  );
}
