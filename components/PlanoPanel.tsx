/**
 * O PLANO na aba Alavancada (pedido de 07/12, "a estratégia [...] menos
 * radical"): entrar no fundo igual ao algoritmo da aba Bitcoin, 60% a 3x, a
 * escada na queda com a reserva e o US$ 1 mil do mês, vender tudo no topo e
 * ficar vendido com 50% até o fundo seguinte — "fica só olhando e vendo ele".
 *
 * O de cima é refeito a cada montagem (`montarTela` → `plano`), com o mesmo
 * motor da medição (`lib/planoCiclo.ts`); o de baixo vem de
 * `data/plano-medicao.json` (`npm run medir-plano`). A ordem é a das
 * perguntas: o que ele faz hoje, quanto teria feito, o que o pedido afirma do
 * 3x de 19/12/2018, o que a medição diz das peças, e cada operação com o motivo.
 */

import type { MedicaoPlano, RegrasPlano } from "@/lib/planoCiclo";
import type { ContaPlanoTela, TelaAlavancada } from "@/lib/alavancadoTela";
import type { Operacao } from "@/lib/alavancado";
import { usd, usdMil } from "./AlavancadaPanel";
import CurvaCiclo from "./CurvaCiclo";
import PrecoLiquidacao from "./PrecoLiquidacao";
import AlertaDaEstrategia from "./AlertaDaEstrategia";
import CarteiraDoZero from "./CarteiraDoZero";

const CARTAO = "rounded-xl border border-black/10 dark:border-white/10 p-5";
const SUAVE = "text-black/55 dark:text-white/55";
const NOTA = "text-xs text-black/45 dark:text-white/45";

const pct = (x: number, casas = 0) => (Number.isFinite(x) ? `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas })}%` : "—");
const dia = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const mes = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC", month: "2-digit", year: "numeric" });
const vezes = (x: number) => `${x.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x`;
const btc = (x: number) => `${x.toLocaleString("pt-BR", { maximumFractionDigits: x >= 10 ? 1 : 3 })} BTC`;

function Tile({ rotulo, valor, sub }: { rotulo: string; valor: string; sub?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-black/10 dark:border-white/10 px-4 py-3">
      <p className={NOTA}>{rotulo}</p>
      <p className="text-xl font-semibold tabular-nums mt-0.5">{valor}</p>
      {sub && <p className={`${NOTA} mt-0.5`}>{sub}</p>}
    </div>
  );
}

function posicao(c: ContaPlanoTela): string {
  const e = c.estado;
  if (e.qtd === 0) return "em dólar";
  return `${e.qtd > 0 ? "comprado" : "vendido"} ${vezes(Math.round(e.alavancagem * 100) / 100)} · ${btc(Math.abs(e.qtd))}`;
}

function liquidaEm(liq: number, preco: number): string {
  if (!Number.isFinite(liq) || liq <= 0) return "não liquida";
  return `${usd(liq)} (${pct(Math.abs(liq / preco - 1))} ${liq > preco ? "acima" : "abaixo"})`;
}

/** A regra em palavras, a mesma de `nomeDoPlano`, mas para ler. */
function regrasEmPalavras(r: RegrasPlano): string {
  const partes = [`${pct(r.fracaoCompra)} do patrimônio a ${vezes(r.alavancagem)} na compra do fundo`];
  partes.push(r.escada.length ? `escada de −${pct(r.escada[0].queda)} a −${pct(r.escada.at(-1)!.queda)}` : "sem escada");
  if (r.corte) partes.push(`corte a ${pct(r.corte)} da liquidação`);
  partes.push(r.vendida > 0 ? `vendida de ${vezes(r.vendida)} no urso` : "em dólar no urso");
  return partes.join(", ");
}

/**
 * A ESTRATÉGIA DO CICLO DE 2026, AO VIVO (07/12, a pedido: "coloque esse
 * algoritmo no ao vivo [...] ela teria comprado ou ainda não comprou e deixar
 * ela no ao vivo com alerta de que iria comprar"). As três contas de
 * `ESTRATEGIA_2026` com a agenda aprendida, refeitas a cada montagem, e o alerta
 * sobre a vela de hoje do perpétuo.
 */
export function EstrategiaAoVivo({ tela }: { tela: TelaAlavancada }) {
  const es = tela.plano.estrategia;
  const ci = tela.ciclo;
  const rec = es.contas[0];
  const semEscadaPublicada = tela.plano.contas.find((c) => c.id === "semEscada");
  const parada = rec.amanha.noLivro.find((o) => o.tipo === "compra parada")?.preco ?? null;
  const comprou = es.contas.some((c) => c.hoje.some((o) => o.tipo === "abre" || o.tipo === "aumenta"));
  const preco = tela.hoje?.ultimo ?? null;
  const h10 = es.comecarHoje;
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">A estratégia no ciclo de 2026, ao vivo</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        O plano com as datas <strong>aprendidas</strong>: em cada dia, a busca do topo e do fundo abre na média das durações dos ciclos que já tinham acontecido
        até ali, sem olhar o ciclo de agora. São três contas desde 12/2018 (US$ 10 mil e US$ 1 mil por mês), no mesmo motor e com a mesma liquidação da Binance
        do resto da aba.
        {semEscadaPublicada && (
          <>
            {" "}
            Por isso a sem escada daqui ({usdMil(rec.final)}) não é a da seção “O seu plano” ({usdMil(semEscadaPublicada.final)}): lá as datas são as da aba
            Bitcoin, tiradas olhando os três ciclos depois de acontecerem; aqui, só as que se sabiam em cada dia.
          </>
        )}
      </p>

      <div className="mt-4 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75">
        <p>
          <strong>
            {rec.estado.fase === "comprado" ? "Já comprou." : comprou ? "Comprou hoje, dentro da vela." : "Ainda não comprou."}
          </strong>{" "}
          {rec.estado.fase === "comprado" && ci.ultimaCompra && (
            <>
              Comprou em {dia(ci.ultimaCompra.t)}, a {usd(ci.ultimaCompra.preco)} na Bitstamp, e segura. Agora só duas coisas a tiram: um fechamento diário
              abaixo de {usd(ci.ancora.preco)} (o fundo era falso, vende tudo) ou a busca do topo, que abre em {dia(ci.abre)}.
            </>
          )}
          {ci.ultimaVenda && rec.estado.fase !== "comprado" && (
            <>
              A estratégia vendeu tudo no sinal de topo de {dia(ci.ultimaVenda.t)} ({usd(ci.ultimaVenda.preco)} na Bitstamp) e está vendida em 0,5x desde
              então.{" "}
            </>
          )}
          {ci.procurando === "fundo" && ci.candidato && parada !== null && (
            <>
              A busca do fundo abriu em {dia(ci.abre)}; o fundo candidato é a mínima de {dia(ci.candidato.t)}, {usd(ci.candidato.preco)} na Bitstamp, e a{" "}
              <strong>compra parada está em {usd(parada)}</strong> ({usd(ci.candidato.preco)} × 1,2). Ela executa quando a máxima do perpétuo chegar lá; se o
              BTC fizer uma mínima mais baixa antes disso, o candidato e a ordem descem juntos no fechamento.
            </>
          )}
        </p>
      </div>

      <div className="mt-4">
        <AlertaDaEstrategia inicial={tela.hoje} nivel={rec.estado.fase === "comprado" ? null : parada} escorregada={0.002} />
      </div>

      <div className="mt-4">
        <CarteiraDoZero zero={es.doZero} inicial={tela.hoje} />
        <p className={`${NOTA} mt-2 max-w-3xl`}>
          {rec.estado.fase === "comprado" ? (
            <>
              Esta carteira começou em dólar e entrou na compra parada
              {ci.ultimaCompra && <> de {dia(ci.ultimaCompra.t)}</>}, sem pegar a queda antes dela. Quem começasse hoje não teria ordem nenhuma: a regra só
              compra na busca do fundo, e entrar no meio do caminho não foi medido.
            </>
          ) : (
            <>
              Começando hoje, a carteira fica em dólar até a compra parada: a vendida de 0,5x só abre no sinal de topo, e o deste ciclo foi em{" "}
              {ci.ultimaVenda ? dia(ci.ultimaVenda.t) : "outubro de 2025"}. Quem entra agora não pega a queda; entra na compra.
            </>
          )}
        </p>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[56rem] text-sm tabular-nums">
          <thead className={`${SUAVE} text-xs`}>
            <tr className="text-left">
              <th className="py-1 pr-3 font-normal min-w-[14rem]">conta</th>
              <th className="py-1 pr-3 font-normal min-w-[8rem]">hoje</th>
              <th className="py-1 pr-3 font-normal min-w-[10rem]">posição</th>
              <th className="py-1 pr-3 font-normal">liquidada</th>
              <th className="py-1 pr-3 font-normal min-w-[18rem]">se a compra executar</th>
            </tr>
          </thead>
          <tbody>
            {es.contas.map((c) => {
              const h = c.hipotese;
              const corte = c.amanha.noLivro.find((o) => o.tipo === "corte");
              return (
                <tr key={c.id} className="border-t border-black/5 dark:border-white/5 align-top">
                  <td className="py-2 pr-3">
                    <p className="font-medium">{c.nome}</p>
                    <p className={NOTA}>{regrasEmPalavras(c.regras)}</p>
                  </td>
                  <td className="py-2 pr-3">
                    {usdMil(c.final)}
                    {c.seFecharAgora !== null && <p className={NOTA}>se fechar agora: {usdMil(c.seFecharAgora)}</p>}
                  </td>
                  <td className="py-2 pr-3">
                    {posicao(c)}
                    {c.estado.qtd !== 0 && <p className={NOTA}>liquida em {preco !== null ? liquidaEm(c.estado.liquidacao, preco) : usd(c.estado.liquidacao)}</p>}
                  </td>
                  <td className="py-2 pr-3">{c.liquidacoes.length ? c.liquidacoes.map((l) => dia(l.t)).join(", ") : "nunca"}</td>
                  <td className="py-2 pr-3">
                    {h ? (
                      <>
                        compra {btc(h.qtd)} ({usdMil(h.nocional)}) perto de {usd(h.preco)}; liquidação em <strong>{usd(h.liquidacao)}</strong>, {pct(1 - h.liquidacao / h.preco)}{" "}
                        abaixo.
                        <p className={NOTA}>
                          {c.regras.escada.length === 0
                            ? "Sem escada: o aporte do mês fica na conta e abaixa a liquidação."
                            : c.regras.escadaDoAporte
                              ? `Escada em ${h.escada.map((e) => usd(e.preco)).join(", ")}, só com os aportes que chegarem depois da compra; o lucro fica parado.`
                              : `Escada em ${h.escada.map((e) => usd(e.preco)).join(", ")}.`}
                          {corte && ` Hoje o corte está em ${usd(corte.preco)}, contra a vendida; depois da compra, a 20% da liquidação nova.`}
                        </p>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {h10 && parada !== null && (
        <p className="mt-4 max-w-3xl text-sm text-black/75 dark:text-white/75">
          <strong>Quem começar hoje</strong> com US$ 10 mil na conta recomendada compra {btc(h10.qtd)} ({usdMil(h10.nocional)} de nocional) se a ordem executar, e
          fica com a liquidação em <strong>{usd(h10.liquidacao)}</strong>, {pct(1 - h10.liquidacao / h10.preco)} abaixo da compra e{" "}
          {pct(1 - h10.liquidacao / ci.candidato!.preco)} abaixo do fundo candidato. Os US$ 4 mil fora da posição ficam na conta como margem.
        </p>
      )}

      <div className="mt-5 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75 border-t border-black/10 dark:border-white/10 pt-4">
        <p className="font-medium text-black/85 dark:text-white/85">O guia de IA de 19/12 aplicado a esta estratégia</p>
        <p>
          <strong>O nível de desligar já está escrito na regra.</strong>{" "}
          {ci.ancora.tipo === "fundo" ? (
            <>
              O fundo confirmado é {usd(ci.ancora.preco)} ({dia(ci.ancora.t)}): um fechamento diário abaixo dele é “fundo falso”, a estratégia vende tudo e a
              busca do fundo recomeça
              {preco !== null && <>, hoje a {pct(1 - ci.ancora.preco / preco)} abaixo do preço</>}. Não se negocia com ele depois.
            </>
          ) : (
            <>Depois da compra, um fechamento diário abaixo do fundo confirmado é “fundo falso”: a estratégia vende tudo e a busca recomeça.</>
          )}{" "}
          A liquidação fica bem abaixo disso, e o corte (a 3ª conta) é a trava dentro da corretora.
        </p>
        <p>
          <strong>O tamanho pela volatilidade (regra 13) foi medido e não entrou.</strong> A fração da compra vezes 60% ao ano (a mediana do BTC desde 2014,
          escolhida antes) ÷ a volatilidade de 60 dias, entre 0,5x e 1,5x: na sem escada, de US$ 0,79 para 1,08 mi desde 12/2018 com as datas aprendidas e
          melhor nas 8 colunas. Mas o ganho é de UMA compra (01/2023, com a volatilidade em 30% ao ano, a posição 1,5x maior); só encolhendo (teto 1x) ela
          perde em quase todas, e com as datas da aba Bitcoin 5 das 9 variações rendem menos que a fração fixa. Na compra de 09/12 a volatilidade estava em
          ~58%: o tamanho seria praticamente o mesmo.
        </p>
        <p>
          <strong>O que não se aplica aqui: a faixa do ao vivo.</strong> A estratégia faz uma compra e uma venda por ciclo — são três ciclos inteiros. O guia
          pede ~1.100 operações para um t de 2 e ~620 para notar uma vantagem sumindo; aqui isso levaria séculos. O juiz é o próximo ciclo inteiro, e a regra
          que vale para ele está registrada antes (<code>docs/preregistro-ciclo.md</code>).
        </p>
      </div>

      <p className={`${NOTA} mt-4 max-w-3xl`}>
        O que isto não é: previsão. As datas aprendidas abriram a busca do topo de 2021 depois da queda, e são três ciclos. Nas 8 colunas medidas (as duas
        agendas, desde 01/2017 e desde 12/2018, o financiamento e o custo em dobro), a sem escada nunca foi liquidada; a versão só com os aportes não foi com o
        custo de verdade, passou a 11% da liquidação desde 2017 e foi liquidada 2 vezes nas duas colunas de financiamento em dobro; o corte a segura nas 8,
        rendendo menos. O alerta também sai pelo Telegram do workflow, de retrato em retrato (~15 a 20 min).
      </p>
    </section>
  );
}

/** O plano: a leitura do pedido, o que ele faz hoje e as ordens no livro. */
export function PlanoHoje({ tela }: { tela: TelaAlavancada }) {
  const pl = tela.plano;
  const pedido = pl.contas.find((c) => c.id === "pedido")!;
  const ultimaVenda = pl.marcas.filter((m) => m.tipo === "venda").at(-1);
  const parada = pedido.amanha.noLivro.find((o) => o.tipo === "compra parada");
  const h = pedido.hipotese;
  const executou = pl.contas.some((c) => c.hoje.length > 0);
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">O seu plano, vela a vela</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        “Entrar igual o algoritmo da página do bitcoin [...] abrir 60% comprado, resto ali fazendo DCA com os 1k mensal guardando para as oportunidades [...] caiu
        10% bota dos 40% que estão parados como margem 5% dele, caiu 15% bota 10%, caiu 20% bota 15% [...] em 1.064 dias por aí, com o algoritmo de venda, vende a
        posição toda e abre um short com 50% do dinheiro.” US$ 10 mil em 01/12/2018 e US$ 1 mil todo mês, no mesmo motor da conta de cima. Onde o pedido deixa
        mais de uma leitura, a escolhida foi esta:
      </p>
      <ul className="mt-2 max-w-3xl list-disc pl-5 space-y-1 text-sm text-black/75 dark:text-white/75">
        <li>
          <strong>A compra do fundo</strong> é a ordem parada da aba Bitcoin, executada dentro da vela: 60% do patrimônio viram margem a 3x, um nocional de 1,8x o
          patrimônio. Os outros 40% são a <strong>reserva</strong> — na margem cruzada ela já segura a posição sem estar nela.
        </li>
        <li>
          <strong>A escada</strong> mede a queda a partir do topo, o maior fechamento desde a compra: −10% põe 5% da reserva como margem a 3x, −15% põe 10%, −20%
          15%, −25% 20% e −30% 25%. Os 5% são da reserva de quando a escada foi armada, “dos 40% que estão parados”; por isso ela para em −30%, com 75% da reserva
          dentro — o degrau seguinte passaria do que existe. Cada degrau é uma limitada que já estava no livro; um fechamento acima do topo rearma tudo.
        </li>
        <li>O US$ 1 mil de cada mês entra na reserva.</li>
        <li>
          <strong>No sinal de topo</strong> do ciclo, a ordem decidida no fechamento vende tudo na abertura seguinte e abre a vendida de 0,5x o patrimônio (“50% do
          dinheiro”), segurada até a compra do fundo seguinte.
        </li>
        <li>
          “Gerenciamento de risco” não tem número no pedido. No plano como escrito, nenhum; ao lado, o <strong>plano com corte</strong>: uma ordem parada a 20% da
          liquidação reduz a posição até ela voltar a 50% do preço — os dois números escolhidos antes de medir.
        </li>
      </ul>

      <div className="mt-4 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75">
        <p>
          <strong>Hoje</strong> o plano está {pedido.estado.fase === "vendido" ? "vendido" : pedido.estado.fase === "comprado" ? "comprado" : "em dólar"}
          {ultimaVenda && pedido.estado.fase !== "comprado" && (
            <>
              {" "}
              desde o sinal de topo de {dia(ultimaVenda.t)} ({usd(ultimaVenda.preco)} na Bitstamp)
            </>
          )}
          .{" "}
          {parada && (
            <>
              A <strong>compra parada de {usd(parada.preco)}</strong> está no livro: é 20% acima do fundo candidato, a menor mínima desde que a busca do fundo abriu
              {pl.candidato && (
                <>
                  {" "}
                  — a de {dia(pl.candidato.t)}, {usd(pl.candidato.preco)} na Bitstamp, e não a mínima do dia: {usd(pl.candidato.preco)} × 1,2 = {usd(pl.candidato.preco * 1.2)}
                </>
              )}
              . Se vier mínima mais baixa, o candidato e a ordem descem juntos no fechamento.
            </>
          )}
        </p>
        {h && parada && (
          <p>
            Se ela executar, o plano como escrito fecha a vendida e compra {btc(h.qtd)} — {usdMil(h.nocional)} de nocional, perto de {usd(h.preco)} com a escorregada
            suposta — e fica com liquidação em <strong>{usd(h.liquidacao)}</strong>, {pct(1 - h.liquidacao / h.preco)} abaixo. A escada fica em{" "}
            {h.escada.map((e) => usd(e.preco)).join(", ")}, a partir do preço da compra (o topo sobe com cada fechamento acima dele).
          </p>
        )}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[56rem] text-sm tabular-nums">
          <thead className={`${SUAVE} text-xs`}>
            <tr className="text-left">
              <th className="py-1 pr-3 font-normal min-w-[14rem]">conta</th>
              <th className="py-1 pr-3 font-normal text-right">patrimônio</th>
              <th className="py-1 pr-3 font-normal">agora</th>
              <th className="py-1 pr-3 font-normal">liquida em</th>
              <th className="py-1 font-normal">se a compra executar, liquida em</th>
            </tr>
          </thead>
          <tbody>
            {pl.contas.map((c) => (
              <tr key={c.id} className="border-t border-black/5 dark:border-white/5 align-top">
                <td className="py-1.5 pr-3">
                  {c.nome}
                  <span className={`block ${NOTA}`}>{regrasEmPalavras(c.regras)}</span>
                </td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  {usd(c.final)}
                  {c.seFecharAgora !== null && Math.abs(c.seFecharAgora - c.final) > 1 && <span className={`block ${NOTA}`}>{usd(c.seFecharAgora)} se fechar agora</span>}
                </td>
                <td className="py-1.5 pr-3 whitespace-nowrap">{posicao(c)}</td>
                <td className="py-1.5 pr-3 whitespace-nowrap">{c.estado.qtd !== 0 ? liquidaEm(c.estado.liquidacao, pl.preco.at(-1)?.v ?? NaN) : "—"}</td>
                <td className="py-1.5 whitespace-nowrap">{c.hipotese ? liquidaEm(c.hipotese.liquidacao, c.hipotese.preco) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {executou && (
        <div className="mt-3 text-sm">
          <p className="font-medium">Já executou na vela de hoje (leitura do servidor):</p>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {pl.contas.flatMap((c) =>
              c.hoje.map((o, j) => (
                <li key={`${c.id}-${j}`}>
                  {c.nome}: {o.tipo} a {usd(o.preco)} — {o.motivo}
                </li>
              )),
            )}
          </ul>
        </div>
      )}
      <p className={`${NOTA} mt-3 max-w-4xl`}>
        A vela de hoje do perpétuo, contra a mesma compra parada, está no quadro do topo da página. As datas do ciclo são as da aba Bitcoin, tiradas dos três ciclos
        que já aconteceram: em 2018 ninguém as tinha. Com as datas que se sabiam em cada dia, as mesmas quatro contas fariam{" "}
        {pl.aprendida.map((a) => `${usdMil(a.final)} (${pl.contas.find((c) => c.id === a.id)!.nome}${a.liquidacoes ? `, liquidada ${a.liquidacoes}x` : ""})`).join(", ")}.
      </p>
    </section>
  );
}

/** O dinheiro das contas desde 12/2018 e a liquidação contra o preço. */
export function PlanoDinheiro({ tela }: { tela: TelaAlavancada }) {
  const pl = tela.plano;
  const conta = (id: ContaPlanoTela["id"]) => pl.contas.find((c) => c.id === id)!;
  const pedido = conta("pedido");
  const corte = conta("corte");
  const semEscada = conta("semEscada");
  const liq = pedido.liquidacoes[0];
  const series = [
    { nome: "com corte", cor: "ad" as const, pontos: corte.curva },
    { nome: "como escrito", cor: "cal" as const, pontos: pedido.curva },
    { nome: "sem a escada", cor: "sc" as const, pontos: semEscada.curva },
    { nome: "à vista todo mês", cor: "seg" as const, pontos: pl.dca.curva },
  ];
  // O que levou à liquidação: a escada de 2019, a liquidação antes da queda e a mínima do dia.
  const escada2019 = pedido.operacoes.filter((o) => o.motivo.startsWith("escada") && (!liq || o.t < liq.t));
  const ultimaAntes = escada2019.at(-1);
  const compra = pedido.operacoes.find((o) => o.tipo === "abre" && (!liq || o.t < liq.t));
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">Quanto o plano teria hoje, começando em 12/2018</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        US$ 10 mil em 01/12/2018 e US$ 1 mil todo dia 1º: {usd(pl.aportadoTotal)} até hoje. A régua é comprar BTC à vista com o mesmo dinheiro, nos mesmos dias.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          rotulo="O plano como escrito"
          valor={usd(pedido.final)}
          sub={liq ? <>liquidado em {dia(liq.t)} a {usd(liq.preco)}; recomeçou com o aporte do mês seguinte</> : "nunca liquidado"}
        />
        <Tile
          rotulo="O plano com corte"
          valor={usd(corte.final)}
          sub={
            <>
              {corte.liquidacoes.length ? `liquidado ${corte.liquidacoes.length}x` : "nunca liquidado"}; {corte.cortes} corte(s); caiu {pct(-corte.queda.queda)} em dinheiro de{" "}
              {mes(corte.queda.de.t)} a {mes(corte.queda.para.t)}
            </>
          }
        />
        <Tile
          rotulo="Sem a escada"
          valor={usd(semEscada.final)}
          sub={
            <>
              {semEscada.liquidacoes.length ? `liquidado ${semEscada.liquidacoes.length}x` : "nunca liquidado"}; caiu {pct(-semEscada.queda.queda)} em dinheiro
            </>
          }
        />
        <Tile rotulo="À vista todo mês" valor={usd(pl.dca.final)} sub={<>caiu {pct(-pl.dca.queda.queda)} em dinheiro</>} />
      </div>
      <div className="mt-4">
        <CurvaCiclo series={series} capital={10_000} rotulo="Patrimônio do plano desde 12/2018, com US$ 1 mil por mês" />
      </div>
      {liq && ultimaAntes && compra && (
        <p className="mt-3 max-w-3xl text-sm text-black/75 dark:text-white/75">
          <strong>Por que o plano como escrito foi liquidado.</strong> Ele comprou o fundo em {dia(compra.t)} a {usd(compra.preco)}, com a liquidação{" "}
          {pct(1 - compra.liquidacao / compra.preco)} abaixo do preço. Em 2019 o BTC subiu a US$ 13 mil e voltou: cada queda de 10% a 30% de um topo novo fez a escada comprar, a 3x, cada vez mais caro — {escada2019.length} degraus até{" "}
          {dia(ultimaAntes.t)}, o último a {usd(ultimaAntes.preco)}, deixando a liquidação em {usd(ultimaAntes.liquidacao)}. O financiamento de cada dia a empurrou
          mais para cima, e em {dia(liq.t)} a marcação passou dela: {usd(liq.preco)}. A conta inteira foi (margem cruzada) e o plano recomeçou com US$ 1 mil — o que
          ele tem hoje veio dali.
        </p>
      )}
      <div className="mt-4">
        <PrecoLiquidacao
          preco={pl.preco}
          robo={corte.liq}
          ingenuo={pedido.liq}
          liquidacoes={pedido.liquidacoes}
          rotulos={{ azul: "o plano com corte", vermelho: "o plano como escrito", desde: "12/2018" }}
        />
      </div>
      <p className={`${NOTA} mt-3 max-w-4xl`}>
        A linha da liquidação só aparece com a comprada: vendido, ela fica acima do preço e longe (hoje, perto de {usdMil(pedido.estado.liquidacao)}). O corte vendeu{" "}
        {corte.operacoes
          .filter((o) => o.tipo === "corte")
          .map((o) => `em ${dia(o.t)} a ${usd(o.preco)}`)
          .join(" e ")}
        {corte.cortes > 0 ? " — vendeu perto do fundo, que é o preço de não ser liquidado." : "."}
      </p>
    </section>
  );
}

/** O que o pedido afirma do 3x de 19/12/2018. */
export function PlanoAfirmacao({ medicao }: { medicao: MedicaoPlano }) {
  const a = (id: string) => medicao.afirmacao.find((x) => x.id === id)!;
  const tudo = a("tudo3x");
  const s60 = a("60-3x");
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">“Abre um 3x em 19/12/2018 e não é liquidado nunca mais”</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        “O preço de liquidação feito correto, com gerenciamento de risco e os 1k de dols por mês, iria para abaixo de 1k.” A mesma compra de 19/12/2018 (US$ 3.833
        na Bitstamp), US$ 10 mil e US$ 1 mil por mês de margem, segurada para sempre e com o financiamento real:
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[50rem] text-sm tabular-nums">
          <thead className={`${SUAVE} text-xs`}>
            <tr className="text-left">
              <th className="py-1 pr-3 font-normal min-w-[12rem]">conta</th>
              <th className="py-1 pr-3 font-normal text-right">liquidação na compra</th>
              <th className="py-1 pr-3 font-normal text-right">a mais baixa</th>
              <th className="py-1 pr-3 font-normal text-right">a mais alta</th>
              <th className="py-1 pr-3 font-normal">liquidado</th>
              <th className="py-1 pr-3 font-normal text-right">financiamento pago</th>
              <th className="py-1 font-normal text-right">hoje</th>
            </tr>
          </thead>
          <tbody>
            {medicao.afirmacao.map((x) => (
              <tr key={x.id} className="border-t border-black/5 dark:border-white/5 align-top">
                <td className="py-1.5 pr-3">{x.nome}</td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">{x.liqEntrada ? usd(x.liqEntrada.liq) : "—"}</td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  {x.liqMinima ? usd(x.liqMinima.liq) : "—"}
                  {x.liqMinima && <span className={`block ${NOTA}`}>{mes(x.liqMinima.t)}</span>}
                </td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  {x.liqMaxima ? usd(x.liqMaxima.liq) : "—"}
                  {x.liqMaxima && <span className={`block ${NOTA}`}>{mes(x.liqMaxima.t)}</span>}
                </td>
                <td className="py-1.5 pr-3">{x.liquidacoes.length ? x.liquidacoes.map((l) => `${dia(l.t)} a ${usd(l.preco)}`).join("; ") : "nunca"}</td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">{usd(x.financiamento)}</td>
                <td className="py-1.5 text-right whitespace-nowrap">{usdMil(x.final)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75">
        <p>
          <strong>Com tudo a 3x</strong>, a liquidação nasce em {usd(tudo.liqEntrada?.liq ?? NaN)} e a mais baixa a que chegou foi {usd(tudo.liqMinima?.liq ?? NaN)}{" "}
          ({mes(tudo.liqMinima?.t ?? 0)}) — nunca abaixo de US$ 1 mil. Depois o financiamento da alta de 2020–2021 a levou a {usd(tudo.liqMaxima?.liq ?? NaN)}, e a
          queda de 2022 a encontrou: {tudo.liquidacoes.map((l) => `${dia(l.t)} a ${usd(l.preco)}`).join(", ")}. Só não é liquidado quem vende no topo do ciclo (a
          última linha).
        </p>
        <p>
          <strong>Com 60% a 3x</strong> (1,8x o patrimônio), o aporte de cada mês leva a liquidação a {usd(s60.liqMinima?.liq ?? NaN)} em {mes(s60.liqMinima?.t ?? 0)} —
          aí sim abaixo de US$ 1 mil. Mas o financiamento a traz de volta: {usd(s60.liqMaxima?.liq ?? NaN)} em {mes(s60.liqMaxima?.t ?? 0)}. A escada é o que muda
          tudo: comprando a 3x a cada queda de 2019, a mesma conta foi liquidada em {a("60-3x-escada").liquidacoes.map((l) => dia(l.t)).join(" e ")}.
        </p>
      </div>
    </section>
  );
}

/** O que a medição diz: as agendas, os inícios, a grade, o corte e os ataques. */
export function PlanoMedido({ medicao }: { medicao: MedicaoPlano }) {
  const semCorte = medicao.plato.find((p) => p.corte === null)!;
  const comCorte = medicao.plato.filter((p) => p.corte !== null);
  const vivas = comCorte.filter((p) => p.colunas.every((c) => c.liquidacoes === 0)).length;
  const colunasLiquidadas = semCorte.colunas.filter((c) => c.liquidacoes > 0).length;
  const g = (agenda: string, inicio: string) => medicao.grades.find((x) => x.agenda === agenda && x.inicio === inicio)!;
  const todas = medicao.inicios.flatMap((i) => i.contas);
  const pedidos = todas.filter((c) => c.id === "pedido");
  const liquidados = pedidos.filter((c) => c.ficha.datas.length > 0);
  const sobreviventes = pedidos.filter((c) => c.ficha.datas.length === 0);
  const folgaMax = Math.max(...sobreviventes.map((c) => c.ficha.perto?.distancia ?? 0));
  const semEscadaLiq = todas.filter((c) => c.id === "semEscada" && c.ficha.datas.length > 0).length;
  const aprendida18 = medicao.inicios[1].contas.find((c) => c.agenda === "aprendida" && c.id === "pedido")!.ficha;
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">O que a medição diz do plano</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        Duas agendas do ciclo — a da aba Bitcoin (datas tiradas dos três ciclos, ou seja, sabendo hoje) e a aprendida (as datas que se sabiam em cada dia) — e dois
        começos. A queda é a do dinheiro, com os aportes dentro.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[56rem] text-sm tabular-nums">
          <thead className={`${SUAVE} text-xs`}>
            <tr className="text-left">
              <th className="py-1 pr-3 font-normal">início · agenda</th>
              <th className="py-1 pr-3 font-normal text-right">entrou</th>
              <th className="py-1 pr-3 font-normal text-right">como escrito</th>
              <th className="py-1 pr-3 font-normal text-right">com corte</th>
              <th className="py-1 pr-3 font-normal text-right">sem a escada</th>
              <th className="py-1 pr-3 font-normal text-right">sem a vendida</th>
              <th className="py-1 font-normal text-right">à vista</th>
            </tr>
          </thead>
          <tbody>
            {medicao.inicios.flatMap((i) =>
              (["publicada", "aprendida"] as const).map((agenda) => (
                <tr key={`${i.id}-${agenda}`} className="border-t border-black/5 dark:border-white/5 align-top">
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    {i.id === "2017" ? "01/2017" : "12/2018"} · {agenda === "publicada" ? "a da aba Bitcoin" : "aprendida"}
                  </td>
                  <td className="py-1.5 pr-3 text-right whitespace-nowrap">{usdMil(i.aportado)}</td>
                  {(["pedido", "corte", "semEscada", "semVendida"] as const).map((id) => {
                    const c = i.contas.find((x) => x.agenda === agenda && x.id === id)!;
                    return (
                      <td key={id} className="py-1.5 pr-3 text-right whitespace-nowrap">
                        {usdMil(c.ficha.final)}
                        <span className={`block ${NOTA}`}>
                          {c.ficha.datas.length ? `liquidado ${c.ficha.datas.map((t) => dia(t)).join(", ")}` : `queda ${pct(c.ficha.emDinheiro.queda)}`}
                        </span>
                      </td>
                    );
                  })}
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {usdMil(i.avista.final)}
                    <span className={`block ${NOTA}`}>queda {pct(i.avista.emDinheiro.queda)}</span>
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75">
        <p>
          <strong>A escada é o que liquida.</strong> Em {liquidados.length} das {pedidos.length} linhas o plano como escrito é liquidado (
          {[...new Set(liquidados.flatMap((c) => c.ficha.datas.map((t) => dia(t))))].join(", ")})
          {sobreviventes.length > 0 ? `; na${sobreviventes.length > 1 ? "s outras" : " outra"}, passa a ${pct(folgaMax, 1)} da liquidação` : ""}. Sem a escada,{" "}
          {semEscadaLiq === 0 ? "nenhuma conta é liquidada" : `${semEscadaLiq} conta(s) liquidada(s)`}. Na grade de {g("publicada", "2018-12").regras} variações (60% a 100%, 2x ou 3x, com e sem escada,
          guarda, corte e vendida), o plano como escrito fica em {g("publicada", "2018-12").posicaoDoPedido}º com a agenda da aba Bitcoin começando em 12/2018, e em{" "}
          {g("aprendida", "2018-12").posicaoDoPedido}º com a aprendida
          {aprendida18.datas.length === 0 && aprendida18.perto
            ? ` — porque, nela, passou a ${pct(aprendida18.perto.distancia, 1)} da liquidação em ${dia(aprendida18.perto.t)} e sobreviveu. Sobreviver por ${pct(aprendida18.perto.distancia)} não é regra`
            : ""}
          .
        </p>
        <p>
          <strong>O corte é seguro e não é de graça.</strong> Das {comCorte.length} combinações de corte (10% a 30% da liquidação) e volta (40% a 60%), {vivas}{" "}
          nunca foram liquidadas em nenhuma das {medicao.colunasDoPlato.length} colunas — as duas agendas, os dois começos, o financiamento e o custo em dobro. Sem
          corte, o plano é liquidado em {colunasLiquidadas} das {medicao.colunasDoPlato.length}. Onde a sorte segurou (a agenda aprendida, desde 12/2018), o corte custa:{" "}
          {usdMil(semCorte.colunas[3].final)} sem ele, de {usdMil(Math.min(...comCorte.map((p) => p.colunas[3].final)))} a{" "}
          {usdMil(Math.max(...comCorte.map((p) => p.colunas[3].final)))} com ele.
        </p>
        <p>
          <strong>A melhor da grade é escolha depois de ver.</strong> Com a agenda da aba Bitcoin desde 12/2018 ela faria {usdMil(g("publicada", "2018-12").melhor.final)} (
          {g("publicada", "2018-12").melhor.nome}) — passando a {pct(g("publicada", "2018-12").melhor.perto?.distancia ?? NaN)} da liquidação. O número que as
          datas de hoje dão desde 01/2017 ({usdMil(medicao.inicios[0].contas.find((c) => c.agenda === "publicada" && c.id === "corte")!.ficha.final)} com corte) é o
          tamanho do que se sabe depois, não do que o plano faria.
        </p>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium">O corte em cada combinação e cada ataque</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[60rem] text-xs tabular-nums">
            <thead className={SUAVE}>
              <tr className="text-left">
                <th className="py-1 pr-2 font-normal">corte · volta</th>
                {medicao.colunasDoPlato.map((c) => (
                  <th key={c} className="py-1 pr-2 font-normal text-right">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {medicao.plato.map((p) => (
                <tr key={`${p.corte}-${p.volta}`} className="border-t border-black/5 dark:border-white/5">
                  <td className="py-1 pr-2 whitespace-nowrap">{p.corte === null ? "sem corte" : `${pct(p.corte)} · ${pct(p.volta)}`}</td>
                  {p.colunas.map((c, i) => (
                    <td key={i} className="py-1 pr-2 text-right whitespace-nowrap">
                      {usdMil(c.final)}
                      {c.liquidacoes > 0 && <span className="font-semibold"> ✕{c.liquidacoes}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={`${NOTA} mt-2`}>✕ = liquidações. Medido em {dia(Date.parse(medicao.geradoEm) / 1000)}, até {dia(medicao.ate)}.</p>
      </details>
    </section>
  );
}

type ColunaFase = NonNullable<MedicaoPlano["fases"]>["janela"][number]["colunas"][number];

/** Uma célula das colunas: o dinheiro final, as liquidações, e a distância mais curta da liquidação. */
function CelulaFase({ c }: { c: ColunaFase }) {
  return (
    <td className="py-1 pr-2 text-right whitespace-nowrap">
      {usdMil(c.final)}
      {c.liquidacoes > 0 ? (
        <span className="font-semibold"> ✕{c.liquidacoes}</span>
      ) : (
        c.perto !== null && <span className={`block ${NOTA}`}>a {pct(c.perto)}</span>
      )}
    </td>
  );
}

const vivas = (cs: ColunaFase[]) => cs.filter((c) => c.liquidacoes === 0).length;

/**
 * As fases (07/12 à noite), a pedido: “anos de acumulação e anos de não fazer
 * nada só deixar o dinheiro lá para diminuir o preço de liquidação [...] o preço
 * médio não poderia subir suficiente para ser liquidado [...] 500 para margem e
 * outros 500 spot”. Cada ideia virou uma peça de `RegrasPlano` e foi medida nas
 * oito colunas do platô do corte.
 */
export function PlanoFases({ medicao }: { medicao: MedicaoPlano }) {
  const f = medicao.fases;
  if (!f) return null;
  const v = (id: string, corte = false) => f.variantes.find((x) => x.id === id && x.corte === corte)!;
  const pedido = v("pedido");
  const acumula = v("acumula");
  const piso = v("piso");
  const semEscada = v("semEscada");
  const aVista = v("aVista");
  const pisoAVista = v("pisoAVista");
  const e19 = f.escada2019;
  const n = medicao.colunasDoPlato.length;
  const curtas = f.janela.filter((j) => !j.piso && j.dias !== null && j.colunas.every((c) => c.liquidacoes === 0));
  const curtaMax = curtas.length ? Math.max(...curtas.map((j) => j.dias!)) : null;
  const primeiraQueFalha = f.janela.filter((j) => !j.piso && j.dias !== null && vivas(j.colunas) < n).map((j) => j.dias!);
  const falha = primeiraQueFalha.length ? Math.min(...primeiraQueFalha) : null;
  const j90 = f.janela.find((j) => j.dias === 90 && !j.piso);
  const pisoLiq = f.piso2020.filter((p) => p.liquidada);
  const comCorte = f.variantes.filter((x) => x.corte);
  // Os degraus de cada ciclo, contados da compra do fundo: é o que a janela curta separa.
  const ciclos = [...new Set((f.degraus ?? []).map((d) => d.compra))].map((compra) => ({ compra, degraus: (f.degraus ?? []).filter((d) => d.compra === compra && d.dias <= 365) }));
  // Os degraus de 2019 depois da janela mais longa que não liquida: os caros, que ela deixa de fora.
  const caros = (ciclos[0]?.degraus ?? []).filter((d) => d.dias > (curtaMax ?? 0));
  const linhas = f.variantes.map((x) => ({ rotulo: x.nome + (x.corte ? " + corte" : ""), colunas: x.colunas, destaque: x.id === "pedido" && !x.corte }));
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">Anos de acumular e anos de só deixar o dinheiro lá</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        “Talvez seja melhor ter metas como anos de acumulação e anos de não fazer nada, só deixar o dinheiro lá para diminuir o preço de liquidação [...] o preço
        médio não poderia subir suficiente para ser liquidado [...] ou 500 para margem e outros 500 spot.” Cada ideia virou uma peça do motor do plano e foi medida
        nas mesmas {n} colunas do corte: as duas agendas, os dois começos, o financiamento e o custo em dobro.
      </p>

      <div className="mt-4 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75">
        <p>
          <strong>Primeiro, o que liquidou em 2020: não foi o US$ 1 mil, foi a reserva.</strong> A reserva crescia com o lucro de 2019, e cada degrau punha uma parte
          dela a 3x, cada vez mais caro: {e19.length} degraus, de {usd(e19[0].preco)} ({dia(e19[0].t)}) a {usd(Math.max(...e19.map((d) => d.preco)))}, levaram a
          liquidação de {usd(e19[0].liquidacao)} a {usd(e19.at(-1)!.liquidacao)}. O financiamento a subiu a {usd(f.vela2020.liquidacao)} e, em {dia(f.vela2020.t)}, a
          mínima negociada foi {usd(f.vela2020.baixa)} — os “3.5k” — e a da marcação, que é a que a Binance usa, {usd(f.vela2020.baixaMarcacao)}: liquidado por{" "}
          {pct(f.vela2020.liquidacao / f.vela2020.baixaMarcacao - 1, 1)}. Sem a escada, a mesma conta tinha a liquidação em {usd(f.semEscada2020)} naquele dia. A
          intuição de deixar o dinheiro parado está certa: na margem cruzada, dinheiro na conta já abaixa a liquidação sem virar posição.
        </p>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[64rem] text-xs tabular-nums">
          <thead className={SUAVE}>
            <tr className="text-left">
              <th className="py-1 pr-2 font-normal min-w-[15rem]">regra</th>
              {medicao.colunasDoPlato.map((c) => (
                <th key={c} className="py-1 pr-2 font-normal text-right">
                  {c}
                </th>
              ))}
              <th className="py-1 font-normal text-right">sem liquidar</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.rotulo} className={`border-t border-black/5 dark:border-white/5 ${l.destaque ? "font-medium" : ""}`}>
                <td className="py-1 pr-2">{l.rotulo}</td>
                {l.colunas.map((c, i) => (
                  <CelulaFase key={i} c={c} />
                ))}
                <td className="py-1 text-right whitespace-nowrap">
                  {vivas(l.colunas)} de {n}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={`${NOTA} mt-1`}>✕ = liquidações; “a x%” = a distância mais curta da liquidação em toda a vida da conta. Corte: ordem parada a 20% da liquidação.</p>

      <div className="mt-4 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75">
        <p>
          <strong>Acumular só no 1º ano depois do fundo não muda nada,</strong> porque os degraus que liquidaram estão todos dentro dele: liquidada em{" "}
          {n - vivas(acumula.colunas)} de {n}, como o plano como escrito ({n - vivas(pedido.colunas)}).
          {ciclos.map((c) => {
            const dias = [...new Set(c.degraus.map((d) => d.dias))];
            return dias.length ? (
              <span key={c.compra}>
                {" "}
                Na compra de {dia(c.compra)}, os degraus do 1º ano vieram nos dias {dias.slice(0, -1).join(", ")}
                {dias.length > 1 ? " e " : ""}
                {dias.at(-1)}.
              </span>
            ) : null;
          })}{" "}
          {caros.length > 0 && (
            <>
              Em 2019 a alta veio no 5º mês, e a escada comprou nela de {usd(Math.min(...caros.map((d) => d.preco)))} a {usd(Math.max(...caros.map((d) => d.preco)))}.
            </>
          )}
          {curtaMax !== null && falha !== null && (
            <>
              {" "}
              <strong>
                Com a escada só nos primeiros {Math.min(...curtas.map((j) => j.dias!))} a {curtaMax} dias depois da compra, nenhuma coluna liquida
              </strong>
              {j90 && (
                <>
                  {" "}
                  (com 90: {j90.colunas.map((c) => usdMil(c.final)).slice(0, 2).join(" e ")} nas duas primeiras colunas
                  {j90.colunas.every((c, i) => c.final > semEscada.colunas[i].final)
                    ? ", acima de sem escada em todas"
                    : `, acima de sem escada em ${j90.colunas.filter((c, i) => c.final > semEscada.colunas[i].final).length} de ${n}`}
                  )
                </>
              )}
              ; com {falha} dias, {n - vivas(f.janela.find((j) => j.dias === falha && !j.piso)!.colunas)} liquidam. Mas a margem é curta — passa a{" "}
              {pct(Math.min(...curtas.flatMap((j) => j.colunas.map((c) => c.perto ?? 1))))} da liquidação numa das colunas — e o corte entre {curtaMax} e {falha} dias
              foi visto em dois ciclos{caros.length > 0 ? `, com os degraus caros de 2019 todos a partir do dia ${Math.min(...caros.map((d) => d.dias))}` : ""}. É uma
              escolha feita olhando, não uma regra demonstrada.
            </>
          )}
        </p>
        <p>
          <strong>O piso do ciclo segura a compra, não o financiamento.</strong> Com ele, nenhuma compra deixa a liquidação acima da menor mínima desde a saída do
          ciclo anterior ({usd(f.piso2020[0].piso)}, a de 12/2018): a escada para antes. Começando em 12/2018, salva o plano ({usdMil(piso.colunas[1].final)} com as
          datas da aba Bitcoin, {usdMil(piso.colunas[3].final)} com as aprendidas). Mas em {pisoLiq.length} de {n} colunas ele ainda é liquidado: depois da última
          compra o financiamento empurra a liquidação para cima — em 11/03/2020 ela estava em{" "}
          {pisoLiq.map((p) => `${usd(p.liquidacao)} (${p.coluna})`).join(", ")}. Começando em 2017, a conta chega ao fundo grande, e o US$ 1 mil do mês, que
          abaixava a liquidação, quase não pesa.
        </p>
        <p>
          <strong>Metade do aporte à vista sobe a liquidação.</strong> BTC à vista fora da conta não segura a posição: os US$ 500 que ficariam de margem é que
          abaixavam a liquidação. Sem o piso, o 1º ano com metade à vista é liquidado em {n - vivas(aVista.colunas)} de {n}; com o piso, nas mesmas{" "}
          {n - vivas(pisoAVista.colunas)} do piso sozinho, e com menos dinheiro em todas as colunas ({usdMil(piso.colunas[1].final)} →{" "}
          {usdMil(pisoAVista.colunas[1].final)} na segunda). O que ele dá é outro: o à vista sobrevive à liquidação da conta. Mais à vista, menos dinheiro, em todas
          ({f.aVista.map((a) => `${pct(a.fracao)}: ${usdMil(a.colunas[1].final)}`).join(", ")} na segunda coluna).
        </p>
        <p>
          <strong>O que não é liquidado em nenhuma coluna:</strong> todas as {comCorte.length} versões com o corte e o plano sem a escada. Entre elas, sem a escada
          ganha da escada com corte em {semEscada.colunas.filter((c, i) => comCorte.every((x) => x.colunas[i].final <= c.final)).length} das {n} colunas — deixar
          o dinheiro lá é a melhor das seguras, e a janela curta é a única coisa medida que fica acima dela, com a ressalva acima.
        </p>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium">A janela de acumulação, com e sem o piso, e a fração à vista</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[64rem] text-xs tabular-nums">
            <thead className={SUAVE}>
              <tr className="text-left">
                <th className="py-1 pr-2 font-normal">escada só nos primeiros</th>
                {medicao.colunasDoPlato.map((c) => (
                  <th key={c} className="py-1 pr-2 font-normal text-right">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {f.janela.map((j) => (
                <tr key={`${j.dias}-${j.piso}`} className="border-t border-black/5 dark:border-white/5">
                  <td className="py-1 pr-2 whitespace-nowrap">
                    {j.dias === null ? "sempre" : `${j.dias} dias`}
                    {j.piso ? " + piso" : ""}
                  </td>
                  {j.colunas.map((c, i) => (
                    <CelulaFase key={i} c={c} />
                  ))}
                </tr>
              ))}
              {f.aVista.map((a) => (
                <tr key={`v${a.fracao}`} className="border-t border-black/5 dark:border-white/5">
                  <td className="py-1 pr-2 whitespace-nowrap">365 dias + piso, {pct(a.fracao)} do aporte à vista</td>
                  {a.colunas.map((c, i) => (
                    <CelulaFase key={i} c={c} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={`${NOTA} mt-2`}>
          Fora da janela, o aporte do mês fica na conta (ou vai à vista, na fração dada) e a escada some do livro; volta na compra do fundo seguinte. Medido em{" "}
          {dia(Date.parse(medicao.geradoEm) / 1000)}, até {dia(medicao.ate)}. <code>npm run medir-plano</code>.
        </p>
      </details>
    </section>
  );
}

/** Cada operação do plano, com o motivo. */
export function PlanoOperacoes({ tela }: { tela: TelaAlavancada }) {
  const contas = tela.plano.contas.filter((c) => c.id === "pedido" || c.id === "corte");
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">Cada operação do plano</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        “Na abertura” é a ordem decidida no fechamento da véspera; “dentro da vela”, a que já estava no livro (a compra parada, os degraus da escada, o corte). O
        aporte do mês não é operação: entra na reserva.
      </p>
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        {contas.map((c) => (
          <div key={c.id} className="min-w-0">
            <p className="text-sm font-medium">
              {c.nome}: {c.operacoes.length} operações
            </p>
            <ListaDeOperacoes ops={c.operacoes} />
          </div>
        ))}
      </div>
    </section>
  );
}

const ROTULO: Record<Operacao["tipo"], string> = { abre: "abre", aumenta: "aumenta", reduz: "reduz", fecha: "fecha", corte: "corte", liquidada: "liquidada" };

function ListaDeOperacoes({ ops }: { ops: Operacao[] }) {
  // Os dias do mais recente ao mais antigo; dentro do dia, na ordem em que executaram.
  const recentes = ops.map((o, i) => ({ o, i })).sort((a, b) => b.o.t - a.o.t || a.i - b.i).map((x) => x.o);
  const linha = (o: Operacao, i: number) => (
    <li key={i} className="border-t border-black/5 dark:border-white/5 py-1.5">
      <span className="tabular-nums">{dia(o.t)}</span> · <span className={o.tipo === "liquidada" || o.tipo === "corte" ? "font-semibold" : ""}>{ROTULO[o.tipo]}</span> a{" "}
      <span className="tabular-nums">{usd(o.preco)}</span>
      <span className={SUAVE}>
        {" "}
        · {o.onde === "abertura" ? "na abertura" : "dentro da vela"} · nocional {usdMil(o.nocional)}
        {Number.isFinite(o.liquidacao) && o.liquidacao > 0 ? ` · liquida em ${usd(o.liquidacao)}` : ""}
      </span>
      <span className={`block ${NOTA}`}>{o.motivo}</span>
    </li>
  );
  return (
    <>
      <ul className="mt-1 text-xs">{recentes.slice(0, 12).map(linha)}</ul>
      {recentes.length > 12 && (
        <details className="mt-1">
          <summary className="cursor-pointer text-xs">as outras {recentes.length - 12}</summary>
          <ul className="text-xs">{recentes.slice(12).map((o, i) => linha(o, i + 12))}</ul>
        </details>
      )}
    </>
  );
}
