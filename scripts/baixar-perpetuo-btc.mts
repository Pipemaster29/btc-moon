/**
 * As velas diárias REAIS do perpétuo BTCUSDT da Binance (preço negociado e
 * preço de marcação) e o financiamento de cada cobrança, desde que existem —
 * a carteira alavancada (`lib/alavancado.ts`) opera nelas de 2019 em diante.
 * Pedido de 07/12: "depois de 2019 para cá a realidade". A leitura mora em
 * `lib/perpetuoBtc.ts`, a mesma que a página usa para completar o arquivo.
 *
 * Grava `data/btc-perpetuo-diario.json`: `[t, abre, alta, baixa, fecha,
 * baixaMarcacao|null, altaMarcacao|null, financiamentoDoDia|null]`, `t` em
 * SEGUNDOS (meia-noite UTC), preços em DÓLARES (USDT), financiamento em fração
 * do NOCIONAL no dia (positivo: o comprado paga). Só dias FECHADOS: a vela de
 * hoje fica de fora. Uso: `npm run baixar-perpetuo-btc`.
 */
import { writeFileSync } from "node:fs";
import { lerPerpetuoBtc } from "../lib/perpetuoBtc";

const { fechados } = await lerPerpetuoBtc(Date.UTC(2019, 8, 1) / 1000);
writeFileSync(
  "data/btc-perpetuo-diario.json",
  JSON.stringify({
    fonte: "Binance BTCUSDT: /fapi/v1/klines, /fapi/v1/markPriceKlines, /fapi/v1/fundingRate",
    colunas: ["t", "abre", "alta", "baixa", "fecha", "baixaMarcacao", "altaMarcacao", "financiamento"],
    geradoEm: new Date().toISOString(),
    dias: fechados,
  }),
);
const p = fechados.at(-1);
console.log(`${fechados.length} dias, até ${p ? new Date(p[0] * 1000).toISOString().slice(0, 10) : "—"}`);
