/**
 * A aba ALAVANCADA (pedido de 07/12): US$ 10 mil em 01/01/2017, US$ 1 mil todo
 * mês, o BTC no perpétuo, e um robô que só conhece o passado — escolhe as
 * regras todo 1º de janeiro pelo que tinha funcionado até a véspera e opera
 * vela a vela, sem ver a seguinte. Os números de cima são refeitos a cada
 * montagem (`lib/alavancadoTela.ts`); os de baixo vêm da medição
 * (`data/alavancado-medicao.json`).
 *
 * A ordem da página é a ordem das perguntas: o que ele faz HOJE, quanto ele
 * teria feito, se começar em outro ano muda a resposta, o que acontece com o
 * 3x de quem faz DCA, que regras ele escolheu e por quê, e o que derruba os
 * números. As ressalvas ficam no fim e no topo de cada quadro, nunca de fora.
 */

import type { MedicaoAlavancada, IdRobo, Operacao } from "@/lib/alavancado";
import type { TelaAlavancada, RoboTela } from "@/lib/alavancadoTela";
import CurvaCiclo from "./CurvaCiclo";
import PrecoLiquidacao from "./PrecoLiquidacao";
import VelaPerpAoVivo, { type OrdemNoLivro } from "./VelaPerpAoVivo";

const CARTAO = "rounded-xl border border-black/10 dark:border-white/10 p-5";
const SUAVE = "text-black/55 dark:text-white/55";
const NOTA = "text-xs text-black/45 dark:text-white/45";

const NOMES: Record<IdRobo, { nome: string; curto: string; frase: string }> = {
  pedido: {
    nome: "O robô do pedido",
    curto: "do pedido",
    frase: "o lucro máximo sem ser liquidado: as 5 regras que mais renderam até a véspera, entre as que nunca foram liquidadas",
  },
  freio: {
    nome: "O robô com freio",
    curto: "com freio",
    frase: "o mesmo, só entre as regras que nunca caíram mais de 50% — o freio foi escolhido antes de medir",
  },
};

export const usd = (x: number) => (Number.isFinite(x) ? `US$ ${Math.round(x).toLocaleString("pt-BR")}` : "—");
export const usdMil = (x: number) =>
  !Number.isFinite(x) ? "—" : Math.abs(x) < 500 ? usd(x) : Math.abs(x) >= 1e6 ? `US$ ${(x / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mi` : `US$ ${Math.round(x / 1e3).toLocaleString("pt-BR")} mil`;
const pct = (x: number, casas = 0) => (Number.isFinite(x) ? `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas })}%` : "—");
const dia = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const mes = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC", month: "2-digit", year: "numeric" });

function Tile({ rotulo, valor, sub }: { rotulo: string; valor: string; sub?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-black/10 dark:border-white/10 px-4 py-3">
      <p className={NOTA}>{rotulo}</p>
      <p className="text-xl font-semibold tabular-nums mt-0.5">{valor}</p>
      {sub && <p className={`${NOTA} mt-0.5`}>{sub}</p>}
    </div>
  );
}

function posicao(f: RoboTela["faixas"][number]): string {
  const e = f.estado;
  if (e.qtd === 0) return "em dólar";
  return `${e.qtd > 0 ? "comprado" : "vendido"} ${e.alavancagem.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`;
}

function liquidacaoTexto(liq: number, preco: number): string {
  if (!Number.isFinite(liq) || liq <= 0 || liq < preco * 0.02) return "não liquida (1x)";
  return `${usd(liq)} (${pct(1 - liq / preco)} abaixo)`;
}

/** O que a regra faz hoje, em palavras, e a vela de hoje contra as ordens. */
export function Agora({ tela }: { tela: TelaAlavancada }) {
  const c = tela.ciclo;
  // As ordens de todas as subcontas, sem repetir o mesmo nível.
  const vistas = new Map<string, OrdemNoLivro>();
  for (const r of tela.robos)
    for (const f of r.faixas)
      for (const o of f.amanha.noLivro) {
        const chave = `${o.tipo}:${Math.round(o.preco)}`;
        if (vistas.has(chave)) continue;
        const tipoOp: Operacao["tipo"][] = o.tipo === "compra parada" ? ["abre", "aumenta"] : o.tipo === "liquidação" ? ["liquidada"] : o.tipo === "corte" ? ["corte"] : ["aumenta"];
        vistas.set(chave, {
          rotulo: o.tipo === "compra parada" ? "a compra parada do ciclo" : o.tipo === "limitada" ? "a limitada do aporte" : o.tipo === "corte" ? "o corte para 1x" : "a liquidação",
          preco: o.preco,
          lado: o.tipo === "compra parada" ? "acima" : "abaixo",
          executada: f.hoje.some((x) => tipoOp.includes(x.tipo) && x.onde === "vela"),
        });
      }
  const ordens = [...vistas.values()].sort((a, b) => b.preco - a.preco);
  const pedido = tela.robos.find((r) => r.id === "pedido");
  const executouHoje = tela.robos.some((r) => r.faixas.some((f) => f.hoje.length > 0));

  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">O que o robô faz hoje</h2>
      <div className="mt-2 max-w-3xl space-y-2 text-sm text-black/75 dark:text-white/75">
        {c.procurando === "fundo" ? (
          <p>
            O regime é o do ciclo dos 1.064 / 364 dias, com as datas que o robô <strong>aprendeu com o passado</strong> — não as de hoje.
            {c.ultimaVenda && (
              <>
                {" "}
                Ele vendeu em {dia(c.ultimaVenda.t)} a {usd(c.ultimaVenda.preco)} e está em dólar desde então.
              </>
            )}{" "}
            A busca do fundo abriu em {dia(c.abre)}
            {c.candidato ? (
              <>
                ; o fundo candidato é a menor mínima desde então — a de {dia(c.candidato.t)}, {usd(c.candidato.preco)} na Bitstamp, e não a mínima de
                hoje. A <strong>compra parada</strong> fica 20% acima dele: {usd(c.candidato.preco)} × 1,2 = {c.parada ? usd(c.parada) : "—"}, e executa dentro
                da vela que a alcançar — sem esperar o fechamento. Se vier mínima nova, o candidato desce e a ordem do dia seguinte desce junto.
              </>
            ) : (
              <>; ainda sem candidato.</>
            )}
          </p>
        ) : (
          <p>
            O regime é de alta desde {c.ultimaCompra ? `${dia(c.ultimaCompra.t)} (${usd(c.ultimaCompra.preco)})` : "—"}. A busca do topo abre em {dia(c.abre)}
            {c.gatilhoVenda ? `; o fechamento que vende hoje é ${usd(c.gatilhoVenda)}` : ""}.
          </p>
        )}
        <p className={SUAVE}>
          A ordem vale para a vela de hoje, armada com o fechamento de ontem ({dia(tela.ultimoDia)}). Quando ela executa, cada subconta vai à alavancagem da
          regra dela no preço da ordem mais 0,2% de escorregada (suposta) — a liquidação que cada uma teria está na tabela.
        </p>
      </div>
      <div className="mt-4">
        <VelaPerpAoVivo inicial={tela.hoje} ordens={ordens} escorregada={0.002} />
      </div>
      {executouHoje && (
        <div className="mt-4 text-sm">
          <p className="font-medium">Já executou na vela de hoje (leitura do servidor, até {tela.hoje ? new Date(tela.hoje.lidaEm * 1000).toISOString().slice(11, 16) : "—"} UTC):</p>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {tela.robos.flatMap((r) =>
              r.faixas.flatMap((f, i) =>
                f.hoje.map((o, j) => (
                  <li key={`${r.id}-${i}-${j}`}>
                    {NOMES[r.id].nome}, subconta {i + 1}: {o.tipo} a {usd(o.preco)} — {o.motivo}
                  </li>
                )),
              ),
            )}
          </ul>
        </div>
      )}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {tela.robos.map((r) => (
          <div key={r.id} className="min-w-0">
            <p className="text-sm font-medium">
              {NOMES[r.id].nome}: {usd(r.final)}
              {r.seFecharAgora !== null && Math.abs(r.seFecharAgora - r.final) > 1 && <span className={SUAVE}> · {usd(r.seFecharAgora)} se a vela fechar agora</span>}
            </p>
            <p className={`${NOTA} mt-0.5`}>{NOMES[r.id].frase}.</p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[34rem] text-xs tabular-nums">
                <thead className={SUAVE}>
                  <tr className="text-left">
                    <th className="py-1 pr-2 font-normal">#</th>
                    <th className="py-1 pr-2 font-normal">regra de {new Date((tela.ultimoDia + 86_400) * 1000).getUTCFullYear()}</th>
                    <th className="py-1 pr-2 font-normal text-right">patrimônio</th>
                    <th className="py-1 pr-2 font-normal">agora</th>
                    <th className="py-1 font-normal">se a compra executar, liquida em</th>
                  </tr>
                </thead>
                <tbody>
                  {r.faixas.map((f, i) => (
                    <tr key={i} className="border-t border-black/5 dark:border-white/5 align-top">
                      <td className="py-1.5 pr-2">{i + 1}</td>
                      <td className="py-1.5 pr-2 whitespace-normal">{f.nome}</td>
                      <td className="py-1.5 pr-2 text-right whitespace-nowrap">{usd(f.estado.patrimonio)}</td>
                      <td className="py-1.5 pr-2 whitespace-nowrap">
                        {posicao(f)}
                        {f.estado.qtd !== 0 && Number.isFinite(f.estado.liquidacao) && f.estado.liquidacao > 0 && (
                          <span className={`block ${NOTA}`}>liquida em {usd(f.estado.liquidacao)}</span>
                        )}
                      </td>
                      <td className="py-1.5 whitespace-nowrap">{f.hipotese ? liquidacaoTexto(f.hipotese.liquidacao, f.hipotese.preco) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
      {pedido && (
        <p className={`${NOTA} mt-3 max-w-4xl`}>
          A ordem sai do candidato da Bitstamp e executa contra a máxima do perpétuo da Binance, como na medição; a
          liquidação é a fórmula da Binance (margem cruzada, a tabela de degraus do BTCUSDT de hoje), testada na mínima do preço de marcação.
          {tela.escolhidoAqui && " As regras deste ano foram escolhidas nesta montagem: a medição gravada não tinha o ano."}
        </p>
      )}
    </section>
  );
}

/** O dinheiro das três contas e o que entrou. */
export function ODinheiro({ tela, medicao }: { tela: TelaAlavancada; medicao: MedicaoAlavancada }) {
  const p = tela.robos.find((r) => r.id === "pedido")!;
  const f = tela.robos.find((r) => r.id === "freio")!;
  const series = [
    { nome: NOMES.pedido.nome.replace("O r", "r"), cor: "ad" as const, pontos: p.curva },
    { nome: NOMES.freio.nome.replace("O r", "r"), cor: "sc" as const, pontos: f.curva },
    { nome: "comprar à vista todo mês", cor: "cal" as const, pontos: tela.dca.curva },
    { nome: "o dinheiro que entrou", cor: "seg" as const, pontos: tela.aportado },
  ];
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">Quanto ele teria hoje, começando em 2017</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        US$ {medicao.capital.toLocaleString("pt-BR")} em 01/01/2017 e US$ {medicao.aporte.toLocaleString("pt-BR")} todo dia 1º: {usd(tela.aportadoTotal)} até hoje.
        A régua é quem compra BTC à vista com o mesmo dinheiro, nos mesmos dias, e segura.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Tile
          rotulo={NOMES.pedido.nome}
          valor={usd(p.final)}
          sub={
            <>
              {p.liquidacoes === 0 ? "nunca liquidado" : `${p.liquidacoes} subconta(s) liquidada(s)`}; caiu {pct(-p.queda.queda)} em dinheiro de {mes(p.queda.de.t)} a{" "}
              {mes(p.queda.para.t)} ({usdMil(p.queda.de.patrimonio)} → {usdMil(p.queda.para.patrimonio)})
            </>
          }
        />
        <Tile
          rotulo={NOMES.freio.nome}
          valor={usd(f.final)}
          sub={
            <>
              caiu {pct(-f.queda.queda)} em dinheiro de {mes(f.queda.de.t)} a {mes(f.queda.para.t)}; escolheu 1x em quase todos os anos
            </>
          }
        />
        <Tile
          rotulo="Comprar à vista todo mês"
          valor={usd(tela.dca.final)}
          sub={
            <>
              caiu {pct(-tela.dca.queda.queda)} em dinheiro de {mes(tela.dca.queda.de.t)} a {mes(tela.dca.queda.para.t)}
            </>
          }
        />
      </div>
      <div className="mt-4">
        <CurvaCiclo series={series} capital={medicao.capital} rotulo={`Patrimônio de US$ 10 mil mais US$ 1 mil por mês desde 2017`} />
      </div>
      <p className={`${NOTA} mt-3 max-w-4xl`}>
        {tela.dca.final > Math.max(p.final, f.final) ? "Desde 2017 o à vista ganhou dos dois robôs." : "Desde 2017 os robôs ganham do à vista."} O robô do pedido
        pagou {usd(p.pago.financiamento)} de financiamento e {usd(p.pago.taxas)} de taxas no caminho
        {p.pago.financiamento > p.aportado ? " — mais do que entrou de dinheiro" : ""}. O que derrubou os dois em 2021 foi o ciclo com as datas aprendidas: a
        busca do topo só abriu em junho, depois de a queda de maio já ter vindo, e de junho a novembro ele vendeu seis vezes e recomprou cinco. A tabela
        abaixo mostra o que acontece começando de outros anos.
      </p>
    </section>
  );
}

/** A mesma regra começando em outros anos. */
export function PorInicio({ medicao }: { medicao: MedicaoAlavancada }) {
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">Começando em outro ano</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        O mesmo dinheiro (US$ 10 mil no 1º de janeiro e US$ 1 mil por mês) e o mesmo robô, que em cada 1º de janeiro só vê o que veio antes. A queda é a do
        dinheiro, do maior patrimônio ao pior depois dele, com os aportes dentro — sem eles, a queda da cota é maior.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[52rem] text-sm tabular-nums">
          <thead className={`${SUAVE} text-xs`}>
            <tr className="text-left">
              <th className="py-1 pr-3 font-normal">início</th>
              <th className="py-1 pr-3 font-normal text-right">entrou</th>
              <th className="py-1 pr-3 font-normal text-right">robô do pedido</th>
              <th className="py-1 pr-3 font-normal text-right">robô com freio</th>
              <th className="py-1 pr-3 font-normal text-right">à vista</th>
              <th className="py-1 pr-3 font-normal text-right">DCA 3x</th>
              <th className="py-1 font-normal text-right">a melhor regra, escolhida depois de ver</th>
            </tr>
          </thead>
          <tbody>
            {medicao.porInicio.map((x) => (
              <tr key={x.ano} className="border-t border-black/5 dark:border-white/5 align-top">
                <td className="py-1.5 pr-3">{x.ano}</td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">{usdMil(x.aportado)}</td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  {usdMil(x.robos.pedido.final)}
                  <span className={`block ${NOTA}`}>queda {pct(x.robos.pedido.emDinheiro.queda)}</span>
                </td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  {usdMil(x.robos.freio.final)}
                  <span className={`block ${NOTA}`}>queda {pct(x.robos.freio.emDinheiro.queda)}</span>
                </td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  {usdMil(x.dca.final)}
                  <span className={`block ${NOTA}`}>queda {pct(x.dca.emDinheiro.queda)}</span>
                </td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  {usdMil(x.ingenuo.final)}
                  <span className={`block ${NOTA}`}>liquidado {x.ingenuo.liquidacoes}x</span>
                </td>
                <td className="py-1.5 text-right">
                  {usdMil(x.melhorDepois.final)}
                  <span className={`block ${NOTA}`}>{x.melhorDepois.nome}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={`${NOTA} mt-3 max-w-4xl`}>
        Dos {medicao.porInicio.length} inícios, os dois robôs ganham do à vista em{" "}
        {medicao.porInicio.filter((x) => Math.min(x.robos.pedido.final, x.robos.freio.final) > x.dca.final).length}
        {medicao.porInicio[0].dca.final > Math.max(medicao.porInicio[0].robos.pedido.final, medicao.porInicio[0].robos.freio.final)
          ? ` — e perdem no de ${medicao.porInicio[0].ano}, o único que pega a alta de 2017 inteira`
          : ""}
        . A última coluna é o teto de quem
        escolhe olhando a resposta: ninguém poderia saber em 2017 qual regra seria a melhor até 2026. Com as datas do ciclo que se conhecem HOJE, a melhor
        regra de 2017 faria {usdMil(medicao.porInicio[0].melhorDatasDeHoje.final)} — é o tamanho do que se aprende depois de ver, e não está à venda.
      </p>
    </section>
  );
}

/** O 3x de quem faz DCA: as 12 variações e o financiamento. */
export function SeuTresX({ tela, medicao }: { tela: TelaAlavancada; medicao: MedicaoAlavancada }) {
  const p = tela.robos.find((r) => r.id === "pedido")!;
  const ultimo = medicao.depoisDeCada.filter((x) => x.liquidada).at(-1);
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">O 3x de quem faz DCA</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        Sempre comprado a 3x, comprando 3x o aporte de cada mês. Desde 2017, com as velas reais do perpétuo de 2019 em diante, ele foi liquidado{" "}
        {tela.ingenuo.liquidacoes.length} vezes: {tela.ingenuo.liquidacoes.map((l) => dia(l.t)).join(", ")}.
        {tela.ingenuo.liquidacoes.length > 0 && tela.ultimoDia - tela.ingenuo.liquidacoes.at(-1)!.t < 30 * 86_400 ? " A última foi há poucos dias." : ""} Em cada uma, a conta inteira vai embora (margem cruzada) e ele recomeça com o aporte do mês seguinte.
      </p>
      {ultimo && (
        <p className="text-sm mt-2 max-w-3xl">
          O que leva a liquidação para perto do preço não é só a queda: é o <strong>financiamento</strong>. De {dia(ultimo.de)} a {dia(ultimo.ate)} entraram{" "}
          {usd(ultimo.aportado)} e o financiamento levou {usd(ultimo.financiamento)}. A 3x, cada 10% ao ano de financiamento custa 30% do patrimônio ao ano, e o
          perpétuo cobrou 17% em 2020, 31% em 2021 e 12% em 2024 — a liquidação sobe sozinha com ele, mesmo com o preço parado.
        </p>
      )}
      <div className="mt-4">
        <PrecoLiquidacao preco={tela.preco} robo={p.liq} ingenuo={tela.ingenuo.liq} liquidacoes={tela.ingenuo.liquidacoes} />
      </div>
      <p className="text-sm font-medium mt-5">As doze maneiras de fazer 3x sempre comprado, desde 2017 ({usd(medicao.porInicio[0].aportado)} entraram)</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm tabular-nums">
          <thead className={`${SUAVE} text-xs`}>
            <tr className="text-left">
              <th className="py-1 pr-3 font-normal">como</th>
              <th className="py-1 pr-3 font-normal text-right">hoje</th>
              <th className="py-1 pr-3 font-normal text-right">financiamento pago</th>
              <th className="py-1 font-normal">liquidado</th>
            </tr>
          </thead>
          <tbody>
            {medicao.sempre3x.map((s) => (
              <tr key={s.nome} className="border-t border-black/5 dark:border-white/5 align-top">
                <td className="py-1.5 pr-3">{s.nome.replace("sempre, 3x, ", "")}</td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">{usd(s.final)}</td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">{usd(s.financiamento)}</td>
                <td className="py-1.5">{s.liquidacoes === 0 ? (s.cortes > 0 ? `nunca (o corte vendeu ${s.cortes}x)` : "nunca") : `${s.liquidacoes}x: ${s.datas.map(dia).join(", ")}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={`${NOTA} mt-3 max-w-4xl`}>
        Comprar só na vela vermelha (a limitada a 5% ou 10% abaixo do fechamento de ontem, e o aporte que não executa fica de margem — o “usar para diminuir o
        preço de liquidação”) e cortar para 1x quando a alavancagem chega a 4,5x evitam a liquidação. A melhor das doze termina em{" "}
        {usd(medicao.sempre3x.reduce((m, s) => Math.max(m, s.final), 0))} de {usd(medicao.porInicio[0].aportado)} que entraram. Sem o regime, o 3x paga
        financiamento o tempo inteiro, inclusive nos anos em que o preço cai.
      </p>
    </section>
  );
}

/** As regras que cada robô escolheu em cada ano, e o ranking que ele tinha na mão. */
export function Escolhas({ medicao }: { medicao: MedicaoAlavancada }) {
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">As regras de cada ano</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        O robô não tem uma lógica: ele tem {medicao.grade.regras} e escolhe. Cada regra é uma conta própria desde 01/01/2014 — o regime (o ciclo, a média de
        200 dias ou sempre comprado), a alavancagem (1x a 3x), como o aporte entra (a mercado, na queda de 5% ou de 10%, ou rebalanceando todo mês), o corte para
        1x e o que fazer na baixa (dólar, comprado 1x ou vendido 1x). {medicao.grade.liquidadas} delas foram liquidadas alguma vez e nunca são escolhidas. Em
        cada 1º de janeiro o robô ordena as outras pelo crescimento da cota até a véspera e divide o dinheiro entre as 5 primeiras, uma por subconta.
      </p>
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        {medicao.publicados.map((pub) => (
          <div key={pub.id} className="min-w-0">
            <p className="text-sm font-medium">{NOMES[pub.id].nome}</p>
            <div className="mt-1 overflow-x-auto">
              <table className="w-full min-w-[30rem] text-xs tabular-nums">
                <thead className={SUAVE}>
                  <tr className="text-left">
                    <th className="py-1 pr-2 font-normal">ano</th>
                    <th className="py-1 pr-2 font-normal">a 1ª do ranking (e as outras 4)</th>
                    <th className="py-1 pr-2 font-normal text-right">cota/ano até ali</th>
                    <th className="py-1 font-normal text-right">pior queda até ali</th>
                  </tr>
                </thead>
                <tbody>
                  {pub.escolhas.map((e) => (
                    <tr key={e.desde} className="border-t border-black/5 dark:border-white/5 align-top">
                      <td className="py-1.5 pr-2">{new Date(e.desde * 1000).getUTCFullYear()}</td>
                      <td className="py-1.5 pr-2">
                        {e.ranking[0]?.nome}
                        <details className={NOTA}>
                          <summary className="cursor-pointer">as outras</summary>
                          <ul className="mt-0.5 space-y-0.5">
                            {e.ranking.slice(1, pub.k).map((x) => (
                              <li key={x.nome}>
                                {x.nome} — {pct(x.cagr)}/ano, queda {pct(x.queda)}
                              </li>
                            ))}
                          </ul>
                        </details>
                      </td>
                      <td className="py-1.5 pr-2 text-right">{pct(e.ranking[0]?.cagr ?? NaN)}</td>
                      <td className="py-1.5 text-right">{pct(e.ranking[0]?.queda ?? NaN)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
      <p className={`${NOTA} mt-3 max-w-4xl`}>
        {(() => {
          const f = medicao.publicados.find((x) => x.id === "freio");
          const fora = f ? f.escolhas.filter((e) => (e.ranking[0]?.queda ?? 0) < -(f.teto ?? 1) - 0.005).map((e) => new Date(e.desde * 1000).getUTCFullYear()) : [];
          const seguidos = fora.every((a, i) => i === 0 || a === fora[i - 1] + 1);
          const quando = seguidos && fora.length > 1 ? `de ${fora[0]} a ${fora.at(-1)}` : `em ${fora.join(", ")}`;
          return fora.length > 0
            ? `O robô com freio fica com regras de 1x: no que já tinha acontecido, toda regra alavancada tinha caído mais de 50%; e ${quando} nenhuma regra, nem as de 1x, estava dentro do teto, e ele ficou com as que tinham caído menos. `
            : "O robô com freio fica com regras de 1x: no que já tinha acontecido, toda regra alavancada tinha caído mais de 50%. ";
        })()}
        Com o freio a
        40%, ele faria {usdMil(medicao.tetos.find((t) => t.teto === 0.4)?.ficha.final ?? NaN)}; a 60%,{" "}
        {usdMil(medicao.tetos.find((t) => t.teto === 0.6)?.ficha.final ?? NaN)}; a 75%, {usdMil(medicao.tetos.find((t) => t.teto === 0.75)?.ficha.final ?? NaN)} —
        sem ordem nem platô, e por isso o publicado continua o de 50%, escolhido antes.
      </p>
    </section>
  );
}

/** O que derruba os números. */
export function Ataques({ medicao }: { medicao: MedicaoAlavancada }) {
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">O que derruba os números</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>Desde 2017, cada linha mudando uma coisa. A queda é a da cota, sem os aportes.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm tabular-nums">
          <thead className={`${SUAVE} text-xs`}>
            <tr className="text-left">
              <th className="py-1 pr-3 font-normal">mudança</th>
              <th className="py-1 pr-3 font-normal text-right">robô do pedido</th>
              <th className="py-1 pr-3 font-normal text-right">liquidações</th>
              <th className="py-1 font-normal text-right">robô com freio</th>
            </tr>
          </thead>
          <tbody>
            {medicao.ataques.map((a) => (
              <tr key={a.nome} className="border-t border-black/5 dark:border-white/5">
                <td className="py-1.5 pr-3">{a.nome}</td>
                <td className="py-1.5 pr-3 text-right">
                  {usdMil(a.pedido.final)} <span className={NOTA}>({pct(a.pedido.queda)})</span>
                </td>
                <td className="py-1.5 pr-3 text-right">{a.pedido.liquidacoes}</td>
                <td className="py-1.5 text-right">
                  {usdMil(a.freio.final)} <span className={NOTA}>({pct(a.freio.queda)})</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={`${NOTA} mt-3 max-w-4xl`}>
        O financiamento em dobro é o que mais pesa no robô alavancado: ele paga financiamento em todos os dias comprados.{" "}
        {(() => {
          const liq = medicao.ataques.filter((a) => a.pedido.liquidacoes > 0).map((a) => a.nome);
          return liq.length > 0 ? `Com ${liq.join("; com ")}, o robô do pedido tem subconta liquidada. ` : "";
        })()}
        {medicao.ataques.some((a) => Math.max(a.pedido.final, a.freio.final) > medicao.porInicio[0].dca.final)
          ? "Alguma linha passa do à vista desde 2017."
          : `Nenhuma linha passa do à vista desde 2017 (${usdMil(medicao.porInicio[0].dca.final)}).`}
      </p>
    </section>
  );
}

/** Quantos dias com operação aparecem abertos; os outros ficam num "ver mais". */
const RECENTES = 20;

const TIPO: Record<Operacao["tipo"], string> = { abre: "abre", aumenta: "aumenta", reduz: "reduz", fecha: "fecha", corte: "corte", liquidada: "liquidada" };

/** As subcontas como texto curto: "#1–#5", "#2, #4". */
function faixasTexto(fs: number[]): string {
  const seguidas = fs.every((f, i) => i === 0 || f === fs[i - 1] + 1);
  return fs.length > 2 && seguidas ? `#${fs[0]}–#${fs.at(-1)}` : fs.map((f) => `#${f}`).join(", ");
}

function ListaDeEventos({ eventos }: { eventos: RoboTela["eventos"] }) {
  return (
    <ol className="mt-2 space-y-2 text-sm">
      {eventos.map((e) => {
        // As subcontas que fizeram a mesma coisa pelo mesmo motivo viram uma linha (os preços diferem pelo impacto de cada ordem).
        const grupos = new Map<string, RoboTela["eventos"][number]["linhas"]>();
        for (const l of e.linhas) {
          const k = `${l.tipo}|${l.onde}|${l.motivo}`;
          grupos.set(k, [...(grupos.get(k) ?? []), l]);
        }
        return (
          <li key={e.t} className="border-t border-black/5 dark:border-white/5 pt-2">
            <p className="tabular-nums">
              <span className="font-medium">{dia(e.t)}</span> <span className={SUAVE}>· patrimônio {usd(e.patrimonio)}</span>
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {[...grupos.values()].map((g, i) => {
                const l = g[0];
                const precos = g.map((x) => x.preco);
                const lo = Math.min(...precos);
                const hi = Math.max(...precos);
                const liqs = g.map((x) => x.liquidacao).filter((x) => Number.isFinite(x) && x > 0.2 * l.preco);
                return (
                  <li key={i} className="text-xs tabular-nums">
                    <span className={SUAVE}>{faixasTexto(g.map((x) => x.faixa))}</span> {TIPO[l.tipo]} a {hi - lo > 0.01 * lo ? `${usd(lo)} a ${usd(hi)}` : usd(l.preco)}
                    {l.onde === "vela" ? " (dentro da vela)" : " (na abertura)"}
                    {liqs.length > 0 ? ` · liquida em ${liqs.length > 1 && Math.max(...liqs) - Math.min(...liqs) > 0.005 * l.preco ? `${usd(Math.min(...liqs))} a ${usd(Math.max(...liqs))}` : usd(liqs[0])}` : ""} — {l.motivo}
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/** Quando comprou, quando vendeu, e por quê. */
export function Operacoes({ tela }: { tela: TelaAlavancada }) {
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">Quando comprou, quando vendeu, e por quê</h2>
      <p className={`${SUAVE} text-sm mt-1 max-w-3xl`}>
        Os dias em que a regra mexeu na posição, do mais novo ao mais antigo, com o motivo que o motor gravou. “Na abertura” é a ordem decidida no fechamento da
        véspera; “dentro da vela”, a que já estava no livro (a compra parada, a limitada, o corte). A rotina — o aporte do mês e a volta à alavancagem da regra
        no dia 1º — fica contada e fora da lista.
      </p>
      {tela.robos.map((r, i) => (
        <details key={r.id} open={i === 0} className="mt-3">
          <summary className="cursor-pointer text-sm font-medium">
            {NOMES[r.id].nome}: {r.eventos.length} dias com operação, mais {r.aportes} ordens de rotina (o aporte do mês e a volta à alavancagem no dia 1º)
          </summary>
          <ListaDeEventos eventos={r.eventos.slice(0, RECENTES)} />
          {r.eventos.length > RECENTES && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-black/55 dark:text-white/55">os {r.eventos.length - RECENTES} dias anteriores, até {dia(r.eventos.at(-1)!.t)}</summary>
              <ListaDeEventos eventos={r.eventos.slice(RECENTES)} />
            </details>
          )}
        </details>
      ))}
    </section>
  );
}

/** O que é real e o que é suposto. */
export function RealESuposto({ medicao, tela }: { medicao: MedicaoAlavancada; tela: TelaAlavancada }) {
  const p = tela.robos.find((r) => r.id === "pedido")!;
  return (
    <section className={CARTAO}>
      <h2 className="text-lg font-semibold">O que é real e o que é suposto</h2>
      <ul className="mt-2 list-disc pl-5 space-y-1.5 text-sm text-black/75 dark:text-white/75 max-w-4xl">
        <li>
          <strong>De {dia(medicao.fontes.binanceDesde)} em diante, as velas são as do perpétuo BTCUSDT da Binance</strong>, o financiamento é o cobrado (a soma
          das três cobranças de cada dia) e a liquidação é testada na mínima do preço de marcação (desde{" "}
          {medicao.fontes.marcacaoDesde ? dia(medicao.fontes.marcacaoDesde) : "—"}). Antes disso, as velas são as da Bitstamp à vista e o financiamento é
          estimado: a média do que a Binance cobrou nos dias com a mesma alta de 30 dias (de {pct(medicao.modelo.medias[0], 3)} a{" "}
          {pct(medicao.modelo.medias.at(-1)!, 3)} ao dia). Na estimativa, a vendida nunca recebe.
        </li>
        <li>
          A liquidação é a fórmula da Binance, margem cruzada, com a tabela de degraus do BTCUSDT de hoje para todo o período — em 2017 a Binance não existia.
          A conta liquidada vai a zero. O mais perto que o robô do pedido chegou:{" "}
          {p.perto ? `${pct(p.perto.distancia, 1)} de folga em ${dia(p.perto.t)}` : "nunca teve posição que liquidasse"}.
        </li>
        <li>
          Taxa de {pct(medicao.custos.taxaMercado, 2)} por ordem a mercado e {pct(medicao.custos.taxaLimitada, 2)} na limitada; escorregada de{" "}
          {pct(medicao.custos.escorregadaMercado, 2)} na abertura e {pct(medicao.custos.escorregadaParada, 1)} na parada, mais o impacto pela raiz do tamanho; a
          limitada só executa se a vela passar {pct(medicao.custos.toqueLimitada, 1)} além do nível. São suposições — o dobro está nos ataques.
        </li>
        <li>
          Só vela fechada decide. A ordem decidida no fechamento sai na abertura seguinte; a que estava no livro executa dentro da vela, no nível; e a mínima da
          vela conta DEPOIS de toda compra do dia, contra a conta. O teste trava que trocar o futuro não muda o passado (<code>npm run testar-alavancado</code>).
        </li>
        <li>
          As datas do ciclo são as que o robô sabia em cada dia: a busca abre no extremo anterior mais a média das durações conhecidas até ali. Com elas, o ciclo
          à vista faria {usdMil(medicao.ciclo.pelosPassado)} desde 2013; com as de hoje, {usdMil(medicao.ciclo.datasDeHoje)}. A diferença é o que se aprende
          olhando para trás.
        </li>
        <li>
          Ninguém pré-registrou esta medição: ela foi feita uma vez, com a grade, os dois robôs e o freio de 50% decididos antes de rodar. O próximo ano é o
          juiz. Só o BTC: HBAR e HYPE não entram (a HYPE tem um ano e pouco de história).
        </li>
      </ul>
      <p className={`${NOTA} mt-3`}>
        Medição de {new Date(medicao.geradoEm).toLocaleDateString("pt-BR", { timeZone: "UTC" })} (<code>npm run medir-alavancado</code>); a conta de cima foi
        refeita nesta montagem com as velas até {dia(tela.ultimoDia)}
        {tela.diasAoVivo > 0 ? `, ${tela.diasAoVivo} dia(s) lidos da Binance além do arquivo` : ""}. Nada aqui é recomendação.
      </p>
    </section>
  );
}

