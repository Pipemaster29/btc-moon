import { NextResponse } from "next/server";
import financiamento from "@/data/btc-financiamento-diario.json";

/**
 * O financiamento diário do BTCUSDT gravado (`npm run medir-ciclo`), o mesmo
 * que a vendida do ciclo cobra na página. A busca do fundo ao vivo roda o motor
 * no navegador e precisa da MESMA taxa para o gráfico dela ser o do servidor
 * (`taxaDoArquivo`). O arquivo é do `main` e só muda com deploy, então a rota é
 * estática: sai no build e é servida do CDN.
 */
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(financiamento);
}
