import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCandles } from "@/lib/bitstamp";
import { diasDasVelas } from "@/lib/cicloBtc";
import type { LinhaPerpetuo, MedicaoAlavancada } from "@/lib/alavancado";
import type { MedicaoPlano } from "@/lib/planoCiclo";
import { juntarPerpetuo, lerPerpetuoBtc, type VelaDeHojePerp } from "@/lib/perpetuoBtc";
import { naJanela } from "@/lib/janela";
import { montarTela } from "@/lib/alavancadoTela";
import { Agora, Ataques, Escolhas, ODinheiro, Operacoes, PorInicio, RealESuposto, SeuTresX } from "@/components/AlavancadaPanel";
import { EstrategiaAoVivo, PlanoAfirmacao, PlanoDinheiro, PlanoFases, PlanoHoje, PlanoMedido, PlanoOperacoes } from "@/components/PlanoPanel";
import { Cabeca, Pagina, Secao } from "@/components/Pagina";

export const revalidate = 300;

export const metadata = {
  title: "BTC Moon · Alavancada",
  description: "US$ 10 mil e US$ 1 mil por mês no perpétuo do BTC: um robô que só conhece o passado e o plano de 60% a 3x no fundo — o que fazem hoje e o que teriam feito.",
};

/**
 * A aba ALAVANCADA, pedida em 07/12: "começar com 10k de dols, tentar otimizar
 * o máximo o lucro sem ser liquidado e adicionando margem de 1k por mês [...]
 * a simulação teria que ser realista". A agenda dos robôs é a da medição
 * (`data/alavancado-medicao.json`, no `main`); a conta é refeita a cada montagem
 * sobre as velas diárias da Bitstamp (o regime), o perpétuo da Binance do
 * arquivo (`data/btc-perpetuo-diario.json`, no `main`) e, por cima, os dias
 * fechados depois dele e a vela de hoje, lidos da Binance. Sem a Binance, a
 * conta fica no último dia do arquivo e a página diz até quando.
 */
async function montar() {
  const DIA = 86_400;
  const ler = async <T,>(arquivo: string): Promise<T> => JSON.parse(await readFile(path.join(process.cwd(), "data", arquivo), "utf8")) as T;
  try {
    const [medicao, arquivo, velas, medicaoPlano] = await Promise.all([
      ler<MedicaoAlavancada>("alavancado-medicao.json"),
      ler<{ dias: LinhaPerpetuo[] }>("btc-perpetuo-diario.json"),
      getCandles("1d"),
      // A medição do plano é à parte: sem ela, a página mostra o plano refeito e esconde só as tabelas medidas.
      ler<MedicaoPlano>("plano-medicao.json").catch(() => null),
    ]);
    let perpetuo = arquivo.dias;
    let hoje: VelaDeHojePerp | null = null;
    let diasAoVivo = 0;
    try {
      const r = await lerPerpetuoBtc(perpetuo.at(-1)![0] + DIA, naJanela(300));
      perpetuo = juntarPerpetuo(perpetuo, r.fechados);
      diasAoVivo = r.fechados.length;
      hoje = r.hoje;
    } catch {
      // A Binance não respondeu: a conta fica no arquivo, e a página diz até quando.
    }
    return { medicao, medicaoPlano, tela: montarTela({ bitstamp: diasDasVelas(velas), perpetuo, hoje, diasAoVivo, medicao }) };
  } catch {
    return null;
  }
}

export default async function Alavancada() {
  const m = await montar();
  return (
    <Pagina>
      <Cabeca
        titulo="Alavancada"
        secoes={
          m
            ? [
                { id: "estrategia", rotulo: "Ciclo de 2026, ao vivo" },
                { id: "hoje", rotulo: "Hoje" },
                { id: "plano", rotulo: "O seu plano" },
                { id: "plano-dinheiro", rotulo: "O plano desde 2018" },
                ...(m.medicaoPlano
                  ? [
                      { id: "plano-3x", rotulo: "O 3x de 19/12/2018" },
                      { id: "plano-medido", rotulo: "O plano medido" },
                      ...(m.medicaoPlano.fases ? [{ id: "plano-fases", rotulo: "Acumular e esperar" }] : []),
                    ]
                  : []),
                { id: "plano-ops", rotulo: "Operações do plano" },
                { id: "dinheiro", rotulo: "O robô desde 2017" },
                { id: "inicio", rotulo: "Outros inícios" },
                { id: "dca3x", rotulo: "O DCA 3x" },
                { id: "escolhas", rotulo: "As regras de cada ano" },
                { id: "ataques", rotulo: "O que derruba" },
                { id: "operacoes", rotulo: "Operações" },
                { id: "real", rotulo: "Real e suposto" },
              ]
            : []
        }
      >
        <p className="text-black/60 dark:text-white/60 max-w-3xl">
          US$ 10 mil e US$ 1 mil todo mês, no perpétuo do BTC, com a liquidação da Binance na conta e vela a vela. Duas contas: um robô que não conhece o futuro
          e escolhe, a cada 1º de janeiro, as regras que melhor funcionaram até a véspera — alavancagem de 1x a 3x, comprar na queda ou a mercado, cortar o
          risco, o ciclo dos 1.064 / 364 dias como regime —; e o seu plano: 60% a 3x na compra do fundo, a escada na queda com a reserva, vendido no topo.
        </p>
      </Cabeca>
      {m ? (
        <>
          <Secao id="estrategia">
            <EstrategiaAoVivo tela={m.tela} />
          </Secao>
          <Secao id="hoje">
            <Agora tela={m.tela} />
          </Secao>
          <Secao id="plano">
            <PlanoHoje tela={m.tela} />
          </Secao>
          <Secao id="plano-dinheiro">
            <PlanoDinheiro tela={m.tela} />
          </Secao>
          {m.medicaoPlano && (
            <>
              <Secao id="plano-3x">
                <PlanoAfirmacao medicao={m.medicaoPlano} />
              </Secao>
              <Secao id="plano-medido">
                <PlanoMedido medicao={m.medicaoPlano} />
              </Secao>
              {m.medicaoPlano.fases && (
                <Secao id="plano-fases">
                  <PlanoFases medicao={m.medicaoPlano} />
                </Secao>
              )}
            </>
          )}
          <Secao id="plano-ops">
            <PlanoOperacoes tela={m.tela} />
          </Secao>
          <Secao id="dinheiro">
            <ODinheiro tela={m.tela} medicao={m.medicao} />
          </Secao>
          <Secao id="inicio">
            <PorInicio medicao={m.medicao} />
          </Secao>
          <Secao id="dca3x">
            <SeuTresX tela={m.tela} medicao={m.medicao} />
          </Secao>
          <Secao id="escolhas">
            <Escolhas medicao={m.medicao} />
          </Secao>
          <Secao id="ataques">
            <Ataques medicao={m.medicao} />
          </Secao>
          <Secao id="operacoes">
            <Operacoes tela={m.tela} />
          </Secao>
          <Secao id="real">
            <RealESuposto medicao={m.medicao} tela={m.tela} />
          </Secao>
        </>
      ) : (
        <p className="text-sm text-black/45 dark:text-white/45">
          A conta não pôde ser montada agora: falta a medição (<code>npm run medir-alavancado</code>), o arquivo do perpétuo (
          <code>npm run baixar-perpetuo-btc</code>) ou as velas da Bitstamp.
        </p>
      )}
    </Pagina>
  );
}
