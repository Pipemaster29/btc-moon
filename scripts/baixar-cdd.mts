/**
 * O "coin days destroyed" (CDD) do Bitcoin, dia a dia desde a gênese, para o
 * CVDD da zona dos 364 dias (`lib/sinaisDoFundo.ts`). Pedido de 04/12: um post mostrou
 * que o BTC nunca fechou uma hora abaixo do CVDD e que o fundo de 03/12/2026
 * parou 4,5% acima dele — "coloque isso no algoritmo das datas".
 *
 * De onde vem, sem chave: os arquivos diários PÚBLICOS da Blockchair
 * (gz.blockchair.com/bitcoin/blocks/), um TSV por dia com uma linha por bloco e
 * o `cdd_total` de cada um. O resto foi tentado em 04/12 e não serve:
 *   - a API da Blockchair recusa o IP compartilhado deste ambiente (430);
 *   - a bitcoin-data.com (BGeometrics) tem CVDD pronto, mas sem chave dá só os
 *     últimos quatro anos, 15 pedidos por dia, e numa escala ~3,4x menor que a
 *     do post (14.226 contra 49.120 em 03/12/2026) — outra conta, sem dizer qual;
 *   - a Coin Metrics comunitária não tem CDD nem capitalização realizada.
 *
 * O preço de cada bloco também vem do arquivo (`output_total_usd` ÷
 * `output_total`): a Blockchair cota desde 07/2010, antes da Bitstamp (08/2011),
 * e o CVDD soma o valor destruído desde o começo.
 *
 * Grava `.cache/cdd/AAAAMMDD.json` (retoma de onde parou) e, no fim,
 * `data/btc-cdd-diario.json` no `main`, como o financiamento diário. São ~6.500
 * arquivos de 20 a 40 KB; com oito pedidos de cada vez, uns 15 minutos.
 *
 *   npm run baixar-cdd
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { resumirTsvDeBlocos, urlDoDia, type ResumoDia } from "../lib/sinaisDoFundo";

const CACHE = path.join(process.cwd(), ".cache", "cdd");
const SAIDA = path.join(process.cwd(), "data", "btc-cdd-diario.json");
const GENESE = Date.UTC(2009, 0, 3) / 1000;
const DIA = 86_400;
const PARALELO = 8;
/** 09/01/2009, o dia do bloco 1. */
const PRIMEIRO_BLOCO = Date.UTC(2009, 0, 9) / 1000;


const nome = (t: number) => new Date(t * 1000).toISOString().slice(0, 10).replaceAll("-", "");

async function baixarDia(t: number): Promise<ResumoDia | null> {
  const arquivo = path.join(CACHE, `${nome(t)}.json`);
  try {
    return JSON.parse(await readFile(arquivo, "utf8"));
  } catch {}
  const url = urlDoDia(t);
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      // Dia sem arquivo (o de hoje, ainda não publicado) é "não existe", não zero.
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const resumo = resumirTsvDeBlocos(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"), t);
      await writeFile(arquivo, JSON.stringify(resumo));
      return resumo;
    } catch (e) {
      if (tentativa === 3) throw new Error(`${nome(t)}: ${(e as Error).message}`);
      await new Promise((ok) => setTimeout(ok, 2_000 * (tentativa + 1)));
    }
  }
  return null;
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  const hoje = Math.floor(Date.now() / 1000 / DIA) * DIA;
  const dias: number[] = [];
  for (let t = GENESE; t < hoje; t += DIA) dias.push(t);
  const resumos: (ResumoDia | null)[] = new Array(dias.length).fill(null);
  let proximo = 0;
  let feitos = 0;
  const falhas: string[] = [];
  await Promise.all(
    Array.from({ length: PARALELO }, async () => {
      while (proximo < dias.length) {
        const k = proximo++;
        try {
          resumos[k] = await baixarDia(dias[k]);
        } catch (e) {
          falhas.push((e as Error).message);
        }
        if (++feitos % 250 === 0) console.log(`${feitos}/${dias.length} dias`);
      }
    }),
  );
  // "Não consegui" não vira "não achei": um dia do meio que falhou deixa o CVDD inteiro errado daí em diante.
  if (falhas.length) {
    console.error(`${falhas.length} dias falharam; rode de novo (o cache guarda o resto):\n${falhas.slice(0, 10).join("\n")}`);
    process.exit(1);
  }
  // Entre o bloco gênese (03/01/2009) e o bloco 1 (09/01/2009) não houve bloco nenhum: esses dias não têm
  // arquivo e são zero de verdade. Depois disso todo dia teve bloco, e um dia sem arquivo é erro.
  const lidos = resumos.map((r, k) => r ?? (dias[k] < PRIMEIRO_BLOCO ? { t: dias[k], blocos: 0, cdd: 0, vdd: 0, preco: 0 } : null)).filter((r): r is ResumoDia => r !== null);
  const ultimo = lidos.at(-1)!;
  // Só o último dia pode faltar (ainda não publicado); um buraco no meio é erro.
  for (let k = 1; k < lidos.length; k++)
    if (lidos[k].t - lidos[k - 1].t !== DIA) {
      console.error(`buraco entre ${nome(lidos[k - 1].t)} e ${nome(lidos[k].t)}`);
      process.exit(1);
    }
  await writeFile(
    SAIDA,
    JSON.stringify({
      fonte: "gz.blockchair.com/bitcoin/blocks (cdd_total por bloco; preço = output_total_usd ÷ output_total)",
      unidades: "t SEGUNDOS UTC; cdd BTC×dias; vdd DÓLARES×dias; preco DÓLARES",
      geradoEm: new Date().toISOString(),
      ate: ultimo.t,
      // Compacto: [t, cdd, vdd, preco], com seis algarismos.
      dias: lidos.map((r) => [r.t, Number(r.cdd.toPrecision(7)), Number(r.vdd.toPrecision(7)), Number(r.preco.toPrecision(6))]),
    }),
  );
  console.log(`${lidos.length} dias, até ${nome(ultimo.t)} → ${path.relative(process.cwd(), SAIDA)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
