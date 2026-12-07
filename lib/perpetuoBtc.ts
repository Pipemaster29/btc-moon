/**
 * As velas diárias do perpétuo BTCUSDT da Binance — preço negociado, preço de
 * MARCAÇÃO e o financiamento cobrado —, para a carteira alavancada
 * (`lib/alavancado.ts`). Público e sem chave, pelo mesmo `www.binance.com/fapi`
 * que o resto do repositório usa:
 *
 *   /fapi/v1/klines          — desde 10/09/2019;
 *   /fapi/v1/markPriceKlines — desde 23/12/2019: o preço com que a Binance
 *                              LIQUIDA, que pavia menos que o negociado;
 *   /fapi/v1/fundingRate     — cada cobrança de 8 h, somada por dia.
 *
 * Um código só para o download inteiro (`npm run baixar-perpetuo-btc`, que
 * grava `data/btc-perpetuo-diario.json`) e para a página, que completa o
 * arquivo com os dias fechados depois dele e lê a vela de HOJE, aberta.
 *
 * **Puro e sem `node:`**. Unidades: `t` em SEGUNDOS (meia-noite UTC); preços
 * em DÓLARES (USDT); financiamento em fração do NOCIONAL no dia (positivo: o
 * comprado paga).
 */
import type { LinhaPerpetuo } from "./alavancado";

const BASE = "https://www.binance.com/fapi/v1";
const DIA = 86_400;

/** A vela de hoje, ainda aberta: o que ela fez até `lidaEm`. */
export interface VelaDeHojePerp {
  t: number;
  abre: number;
  alta: number;
  baixa: number;
  /** O último negócio. */
  ultimo: number;
  baixaMarcacao: number | null;
  altaMarcacao: number | null;
  /** O financiamento já cobrado hoje (0 antes da primeira cobrança, às 00h UTC). */
  financiamento: number;
  /** Quando foi lida, em SEGUNDOS. */
  lidaEm: number;
}

type Kline = [number, string, string, string, string, ...unknown[]];
type Pedir = <T>(url: string) => Promise<T>;

/** O pedido com cinco tentativas; `init` passa adiante (a página manda o `next.revalidate`). */
export function pedidor(init?: RequestInit): Pedir {
  return async <T,>(url: string): Promise<T> => {
    let ultimo = "";
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      try {
        const r = await fetch(url, init);
        if (r.ok) return (await r.json()) as T;
        ultimo = `HTTP ${r.status}`;
      } catch (e) {
        ultimo = String(e);
      }
      await new Promise((ok) => setTimeout(ok, 1000 * (tentativa + 1)));
    }
    throw new Error(`a Binance não respondeu (${ultimo}): ${url}`);
  };
}

async function velas(pedir: Pedir, caminho: "klines" | "markPriceKlines", desdeMs: number): Promise<Map<number, number[]>> {
  const saida = new Map<number, number[]>();
  let inicio = desdeMs;
  for (;;) {
    const lote = await pedir<Kline[]>(`${BASE}/${caminho}?symbol=BTCUSDT&interval=1d&limit=1500&startTime=${inicio}`);
    for (const k of lote) saida.set(k[0] / 1000, [Number(k[1]), Number(k[2]), Number(k[3]), Number(k[4])]);
    if (lote.length < 1500) break;
    inicio = lote[lote.length - 1][0] + DIA * 1000;
  }
  return saida;
}

async function financiamento(pedir: Pedir, desdeMs: number): Promise<Map<number, number>> {
  const porDia = new Map<number, number>();
  let inicio = desdeMs;
  for (;;) {
    const lote = await pedir<{ fundingTime: number; fundingRate: string }[]>(`${BASE}/fundingRate?symbol=BTCUSDT&limit=1000&startTime=${inicio}`);
    for (const f of lote) {
      const d = Math.floor(f.fundingTime / 1000 / DIA) * DIA;
      porDia.set(d, (porDia.get(d) ?? 0) + Number(f.fundingRate));
    }
    if (lote.length < 1000) break;
    inicio = lote[lote.length - 1].fundingTime + 1;
  }
  return porDia;
}

/**
 * Os dias FECHADOS desde `desde` (segundos) e a vela de hoje, aberta. "Não
 * consegui" lança: quem chama decide se fica com o arquivo.
 */
export async function lerPerpetuoBtc(desde: number, init?: RequestInit, agora = Date.now() / 1000): Promise<{ fechados: LinhaPerpetuo[]; hoje: VelaDeHojePerp | null }> {
  const pedir = pedidor(init);
  const desdeMs = desde * 1000;
  const [negociado, marcacao, taxa] = await Promise.all([velas(pedir, "klines", desdeMs), velas(pedir, "markPriceKlines", desdeMs), financiamento(pedir, desdeMs)]);
  const hojeT = Math.floor(agora / DIA) * DIA;
  const fechados: LinhaPerpetuo[] = [];
  let hoje: VelaDeHojePerp | null = null;
  for (const [t, [a, h, l, c]] of [...negociado].sort((x, y) => x[0] - y[0])) {
    if (![a, h, l, c].every((x) => Number.isFinite(x) && x > 0)) continue;
    const m = marcacao.get(t);
    if (t >= hojeT) {
      if (t === hojeT) hoje = { t, abre: a, alta: h, baixa: l, ultimo: c, baixaMarcacao: m ? m[2] : null, altaMarcacao: m ? m[1] : null, financiamento: taxa.get(t) ?? 0, lidaEm: Math.floor(agora) };
      continue;
    }
    fechados.push([t, a, h, l, c, m ? m[2] : null, m ? m[1] : null, taxa.has(t) ? Number(taxa.get(t)!.toPrecision(6)) : null]);
  }
  return { fechados, hoje };
}

/** O arquivo com os dias que vieram depois dele; o arquivo manda nos dias que já tem. */
export function juntarPerpetuo(arquivo: LinhaPerpetuo[], novos: LinhaPerpetuo[]): LinhaPerpetuo[] {
  const ultimo = arquivo.at(-1)?.[0] ?? -Infinity;
  return [...arquivo, ...novos.filter((l) => l[0] > ultimo)];
}
