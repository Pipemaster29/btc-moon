import { NextResponse } from "next/server";

/**
 * A vela de HOJE do perpétuo BTCUSDT da Binance (negociado e marcação), para a
 * aba Alavancada: é a reserva de quando o WebSocket do navegador não abre
 * (`components/VelaPerpAoVivo.tsx`). O cache de quinze segundos é por servidor
 * e não por aba, como em `/api/vela-hoje`.
 *
 * A compra parada do robô executa quando a MÁXIMA do negociado alcança o nível;
 * a liquidação, quando a MÍNIMA da marcação alcança a dela — por isso as duas.
 */
export const dynamic = "force-dynamic";

const BASE = "https://www.binance.com/fapi/v1";
type Kline = [number, string, string, string, string, ...unknown[]];

export async function GET() {
  try {
    const [neg, marc] = await Promise.all(
      (["klines", "markPriceKlines"] as const).map(async (c) => {
        const r = await fetch(`${BASE}/${c}?symbol=BTCUSDT&interval=1d&limit=1`, { next: { revalidate: 15 } });
        if (!r.ok) throw new Error(`a Binance respondeu ${r.status}`);
        return ((await r.json()) as Kline[])[0];
      }),
    );
    if (!neg) throw new Error("sem vela");
    const n = (x: string) => Number(x);
    return NextResponse.json({
      t: neg[0] / 1000,
      abre: n(neg[1]),
      alta: n(neg[2]),
      baixa: n(neg[3]),
      ultimo: n(neg[4]),
      baixaMarcacao: marc && marc[0] === neg[0] ? n(marc[3]) : null,
      lidaEm: Math.floor(Date.now() / 1000),
    });
  } catch (e) {
    return NextResponse.json({ erro: String(e) }, { status: 502 });
  }
}
