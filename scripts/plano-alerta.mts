/**
 * O ALERTA DA ESTRATÉGIA DO CICLO DE 2026 pelo Telegram (07/12, a pedido:
 * "deixar ela no ao vivo com alerta de que iria comprar").
 *
 *   npm run plano-alerta
 *
 * Refaz o ciclo com as datas APRENDIDAS sobre as velas diárias da Bitstamp (só
 * as fechadas decidem), lê o nível da compra parada que vale hoje e a vela de
 * hoje do perpétuo BTCUSDT da Binance, e avisa quando o alerta SOBE no dia: de
 * longe para perto (3% do nível, `PERTO`) e de perto para executou (a máxima
 * passou do nível). A régua é `lerAlerta`, a mesma da página.
 *
 * A memória (`data/plano-alerta.json`) mora na branch `dados`, como a dos
 * robôs. Por isso o workflow chama este script DENTRO do retrato, depois do
 * `dados.sh baixar`: chamado no laço do monitor, a memória gravada entre dois
 * retratos seria sobrescrita pelo `baixar` seguinte e o aviso sairia duas vezes.
 * O preço disso é o atraso: o aviso sai de retrato em retrato, ~15 a 20 min.
 *
 * "Não consegui" não vira aviso: sem as velas da Bitstamp ou sem a vela de
 * hoje da Binance, o script sai sem mexer na memória. Sem o Telegram
 * configurado, imprime e também não mexe — o aviso fica para quando houver.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { getCandles } from "../lib/bitstamp";
import { DATAS_ANTES_DE_2013, diasDasVelas, REGRAS_CICLO, simularAdaptativo } from "../lib/cicloBtc";
import { lerPerpetuoBtc } from "../lib/perpetuoBtc";
import { GRAU, lerAlerta, PERTO } from "../lib/alertaEstrategia";
import { escapeMarkdown, sendTelegram, telegramFromEnv } from "../lib/telegram";

const ARQUIVO = "data/plano-alerta.json";
const DIA = 86_400;

interface Memoria {
  /** O dia UTC (segundos) da vela do último aviso. */
  dia: number;
  /** O grau já avisado nesse dia (`GRAU`). */
  grau: number;
  nivel: number | null;
  avisadoEm: number;
}

const usd = (x: number) => `US$ ${x.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
const pct = (x: number) => `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;

async function main() {
  const velas = await getCandles("1d");
  const dias = diasDasVelas(velas);
  if (dias.length < 1000) throw new Error(`a Bitstamp devolveu ${dias.length} dias: não decido com isso`);
  const ciclo = simularAdaptativo(dias, { ...REGRAS_CICLO, datasPeloPassado: DATAS_ANTES_DE_2013 });
  const e = ciclo.estado;
  const nivel = e.procurando === "fundo" ? (e.parada?.nivel ?? null) : null;

  const agora = Date.now() / 1000;
  const { hoje } = await lerPerpetuoBtc(Math.floor(agora / DIA) * DIA);
  if (!hoje) throw new Error("a Binance não devolveu a vela de hoje");
  const leitura = lerAlerta(nivel, hoje);

  console.log(
    `ciclo aprendido: procurando ${e.procurando}; candidato ${e.candidato ? usd(e.candidato.preco) : "—"}; compra parada ${nivel === null ? "nenhuma" : usd(nivel)}`,
  );
  console.log(`vela de hoje: máxima ${usd(hoje.alta)}, agora ${usd(hoje.ultimo)} → ${leitura.estado}${leitura.falta !== null ? ` (falta ${pct(leitura.falta)})` : ""}`);

  const mem: Memoria | null = existsSync(ARQUIVO) ? (JSON.parse(readFileSync(ARQUIVO, "utf8")) as Memoria) : null;
  const jaAvisado = mem && mem.dia === hoje.t ? mem.grau : 0;
  if (GRAU[leitura.estado] <= jaAvisado || nivel === null) {
    console.log(`sem aviso novo (já avisado hoje: grau ${jaAvisado})`);
    return;
  }

  const texto =
    leitura.estado === "executou"
      ? [
          "🟢 A estratégia do ciclo de 2026 COMPROU hoje.",
          `A máxima do perpétuo (${usd(hoje.alta)}) passou da compra parada a ${usd(nivel)}.`,
          "Ela fecha a vendida de 0,5x e compra 60% do patrimônio a 3x. A conta da aba Alavancada muda na próxima montagem.",
        ].join("\n")
      : [
          "🟠 A estratégia do ciclo de 2026 está PERTO de comprar.",
          `O BTC está a ${usd(hoje.ultimo)}, a ${pct(leitura.falta ?? 0)} da compra parada a ${usd(nivel)}.`,
          `A ordem executa se a máxima do perpétuo chegar lá antes das 00h UTC. "Perto" é ${pct(PERTO)}, escolha de tela, não medição.`,
        ].join("\n");

  const telegram = telegramFromEnv();
  if (!telegram) {
    console.log("Telegram não configurado; o aviso seria:\n" + texto);
    return;
  }
  if (!(await sendTelegram(telegram, escapeMarkdown(texto)))) {
    console.log("o Telegram recusou; a memória fica como estava e o próximo retrato tenta de novo");
    return;
  }
  const nova: Memoria = { dia: hoje.t, grau: GRAU[leitura.estado], nivel, avisadoEm: Math.floor(agora) };
  writeFileSync(ARQUIVO, JSON.stringify(nova, null, 2) + "\n");
  console.log("avisado:", nova);
}

main().catch((err) => {
  console.error("plano-alerta:", err instanceof Error ? err.message : err);
  process.exit(1);
});
