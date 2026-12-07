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
