import { NextResponse } from "next/server";
import { naJanela } from "@/lib/janela";

/**
 * As velas de HORA da Bitstamp de anteontem, ontem e hoje: é daqui que a busca
 * do fundo ao vivo (`components/cicloVivo.ts`) tira a vela de hoje e os dois
 * últimos dias fechados.
 *
 * Por que de hora, e não a diária: a diária vem de `/api/candles`, guardada por
 * uma hora ou mais, e a última vela dela é a do dia em que foi lida, ainda
 * aberta. Depois da meia-noite ela pareceria o dia inteiro. As horas dizem o
 * dia certo — e conferido em 04/12 nos três dias anteriores, as 24 de hora da
 * Bitstamp somam a diária ao centavo (`diasDasHoras`). Dois dias fechados e não
 * um porque o cache da diária pode ter sido lido ontem (`juntarDias`).
 *
 * O cache de quinze segundos é por servidor e não por aba, como em `/api/vivo`:
 * dez abas abertas fazem uma consulta à Bitstamp a cada quinze segundos, não
 * dez. O preço de segundo a segundo não vem daqui, vem do WebSocket da
 * Bitstamp, direto no navegador; isto é o acerto da vela, de minuto em minuto.
 */
export const dynamic = "force-dynamic";

const DIA = 86_400;
const ENDERECO = "https://www.bitstamp.net/api/v2/ohlc/btcusd/";

interface HoraBruta {
  timestamp?: unknown;
  open?: unknown;
  high?: unknown;
  low?: unknown;
  close?: unknown;
  volume?: unknown;
}

export async function GET() {
  const agora = Date.now() / 1000;
  const inicio = Math.floor(agora / DIA) * DIA - 2 * DIA;
  try {
    // O `inicio` muda à meia-noite, e com ele a chave do cache: o dia novo nunca é servido do anterior.
    const res = await fetch(`${ENDERECO}?step=3600&limit=72&start=${inicio}`, naJanela(15));
    if (!res.ok) throw new Error(`Bitstamp respondeu ${res.status}`);
    const corpo = (await res.json()) as { data?: { ohlc?: HoraBruta[] } };
    const brutas = corpo?.data?.ohlc;
    if (!Array.isArray(brutas)) throw new Error("resposta sem velas");
    // Hora com campo que não é número fica fora; `diasDasHoras` derruba o dia com buraco, não o preenche.
    const horas = brutas
      .map((h) => ({ time: Number(h.timestamp), open: Number(h.open), high: Number(h.high), low: Number(h.low), close: Number(h.close), volume: Number(h.volume) }))
      .filter((h) => [h.time, h.open, h.high, h.low, h.close].every(Number.isFinite));
    return NextResponse.json({ horas, agora }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "falha" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
