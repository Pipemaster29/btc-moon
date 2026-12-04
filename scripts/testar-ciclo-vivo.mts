/**
 * A busca do fundo ao vivo, exercitada de ponta a ponta fora do navegador:
 * `components/cicloVivo.ts` com o WebSocket de verdade da Bitstamp e as rotas
 * de verdade da aplicação, e o motor (`cicloAoVivo`) rodando em cima.
 *
 * Existe pelo mesmo motivo de `testar-vivo`: o proxy do ambiente de
 * desenvolvimento não deixa o Chromium abrir WebSocket, e o Node abre. O
 * `document` é falso, para a visibilidade; o resto é o módulo da página.
 *
 * PRECISA DA APLICAÇÃO RODANDO e de rede até a Bitstamp:
 *
 *   npm run dev                                        (noutro terminal)
 *   npm run testar-ciclo-vivo                          (http://localhost:3000)
 *   npm run testar-ciclo-vivo -- http://localhost:3100
 *
 * Sai com código diferente de zero quando algum caso falha.
 */

const BASE = process.argv[2] ?? "http://localhost:3000";

type Ouvinte = () => void;
const ouvintes = new Set<Ouvinte>();
const documento = {
  visibilityState: "visible" as "visible" | "hidden",
  addEventListener: (_: string, f: Ouvinte) => void ouvintes.add(f),
  removeEventListener: (_: string, f: Ouvinte) => void ouvintes.delete(f),
};
(globalThis as unknown as { document: typeof documento }).document = documento;

const fetchOriginal = globalThis.fetch;
let consultas = 0;
globalThis.fetch = ((u: string | URL | Request, o?: RequestInit) => {
  const url = String(u);
  if (url === "/api/vela-hoje") consultas++;
  return fetchOriginal(url.startsWith("/") ? `${BASE}${url}` : url, o);
}) as typeof fetch;

const WsOriginal = globalThis.WebSocket;
const sockets: WebSocket[] = [];
globalThis.WebSocket = class extends WsOriginal {
  constructor(url: string | URL, protocolos?: string | string[]) {
    super(url, protocolos);
    sockets.push(this);
  }
} as typeof WebSocket;

const { assinarCicloVivo, lerCicloVivo } = await import("../components/cicloVivo");
const { cicloAoVivo, diasDasHoras } = await import("../lib/velaDeHoje");

let falhas = 0;
function caso(nome: string, ok: boolean, detalhe: string) {
  if (!ok) falhas++;
  console.log(`  ${nome.padEnd(58)} ${detalhe.padEnd(36)} ${ok ? "ok" : "FALHOU"}`);
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ultimo = () => sockets[sockets.length - 1];
const aberto = (ws: WebSocket | undefined) => ws !== undefined && ws.readyState === WsOriginal.OPEN;
async function ate(cond: () => boolean, prazoMs: number): Promise<boolean> {
  const fim = Date.now() + prazoMs;
  while (Date.now() < fim) {
    if (cond()) return true;
    await espera(250);
  }
  return cond();
}
const DIA = 86_400;
const dataDe = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);

console.log(`\nbusca do fundo ao vivo contra ${BASE}\n`);
let publicacoes = 0;
const sair = assinarCicloVivo(() => {
  publicacoes++;
});

// 1. A consulta: série, financiamento e as horas.
const leu = await ate(() => lerCicloVivo().estado === "ao vivo" && lerCicloVivo().vela !== null, 30_000);
const e0 = lerCicloVivo();
const hoje = Math.floor(Date.now() / 1000 / DIA) * DIA;
caso("a consulta montou a leitura", leu, `estado=${e0.estado}`);
caso("os dias fechados terminam ontem", e0.fechados?.at(-1)?.t === hoje - DIA, e0.fechados ? `${e0.fechados.length} dias, até ${dataDe(e0.fechados.at(-1)!.t)}` : "nenhum");
caso("a vela é a de hoje, aberta", e0.vela?.t === hoje, e0.vela ? dataDe(e0.vela.t) : "nenhuma");
caso("o financiamento veio", e0.taxa !== null, "");
if (!leu) {
  sair();
  process.exit(1);
}

// 2. O WebSocket assume.
const socketDePe = await ate(() => lerCicloVivo().canal === "websocket", 15_000);
caso("o WebSocket da Bitstamp assumiu", socketDePe, `canal=${lerCicloVivo().canal}`);

// 3. Vinte segundos de negócios.
const pub0 = publicacoes;
const consultas0 = consultas;
const ate0 = lerCicloVivo().vela?.ate ?? 0;
await espera(20_000);
const e1 = lerCicloVivo();
const idade = e1.negocio ? Date.now() / 1000 - e1.negocio.t : Infinity;
caso("negócio mais novo com menos de 15 s", idade < 15, `${idade.toFixed(1)} s, US$ ${e1.negocio?.preco}`);
caso("a vela andou com os negócios", (e1.vela?.ate ?? 0) > ate0, `+${((e1.vela?.ate ?? 0) - ate0).toFixed(1)} s`);
caso(
  "o negócio está dentro da vela, e o fechamento é ele",
  !!e1.vela && !!e1.negocio && e1.vela.baixa <= e1.negocio.preco && e1.negocio.preco <= e1.vela.alta && e1.vela.fecho === e1.negocio.preco,
  e1.vela ? `${e1.vela.baixa} ≤ ${e1.vela.fecho} ≤ ${e1.vela.alta}` : "",
);
caso("no máximo uma publicação a cada 1,5 s", publicacoes - pub0 <= 15, `${publicacoes - pub0} em 20 s`);
caso("a consulta desacelera com o socket de pé", consultas - consultas0 <= 1, `${consultas - consultas0} em 20 s`);

// 4. A vela ao vivo bate com as horas lidas agora, e o motor roda em cima dela.
const conf = (await (await fetchOriginal(`${BASE}/api/vela-hoje`)).json()) as { horas: { time: number; open: number; high: number; low: number; close: number; volume: number }[]; agora: number };
const horasHoje = diasDasHoras(conf.horas, conf.agora).hoje;
const e2 = lerCicloVivo();
caso(
  "abertura igual e mínima a menos de 0,2% das horas",
  !!horasHoje && !!e2.vela && horasHoje.abre === e2.vela.abre && Math.abs(horasHoje.baixa / e2.vela.baixa - 1) < 0.002,
  horasHoje && e2.vela ? `${e2.vela.baixa} × ${horasHoje.baixa}` : "",
);
const t0 = performance.now();
const vivo = e2.fechados && e2.vela && e2.taxa ? cicloAoVivo(e2.fechados, e2.vela, e2.taxa) : null;
const ms = performance.now() - t0;
caso("o motor roda sobre a vela aberta", vivo !== null && vivo.grafico.agora.aoVivo?.t === hoje, `${ms.toFixed(0)} ms, procura ${vivo?.leitura.procura}`);
if (vivo) {
  const l = vivo.leitura;
  console.log(
    `     ordem de hoje ${l.ordemDeHoje ? `${l.ordemDeHoje.tipo} a ${l.ordemDeHoje.nivel.toFixed(0)}` : "—"} · executou ${l.executou ? `${l.executou.tipo} a ${l.executou.preco}` : "não"} · candidato ${l.candidatoOntem?.preco} → ${l.candidatoAgora?.preco} · amanhã ${l.ordemDeAmanha?.toFixed(0) ?? "—"}`,
  );
}

// 5. A Bitstamp pede para religar: religa na hora, sem contar como falha.
const antes = sockets.length;
ultimo().onmessage?.(new MessageEvent("message", { data: JSON.stringify({ event: "bts:request_reconnect", channel: "", data: {} }) }));
const religouJa = await ate(() => sockets.length > antes && lerCicloVivo().canal === "websocket", 10_000);
caso("pedido de religar: religa na hora", religouJa, `${sockets.length - antes} socket(s) novo(s)`);

// 6. Derrubado: cai para a consulta e religa sozinho.
const antes2 = sockets.length;
ultimo().close();
const caiu = await ate(() => lerCicloVivo().canal === "consulta", 10_000);
caso("derrubado, cai para a consulta", caiu, `canal=${lerCicloVivo().canal}`);
const religou = await ate(() => sockets.length > antes2 && lerCicloVivo().canal === "websocket", 30_000);
caso("religa sozinho", religou, `${sockets.length - antes2} socket(s) novo(s)`);

// 7. A aba some e volta.
documento.visibilityState = "hidden";
for (const f of ouvintes) f();
caso("aba oculta fecha o socket", await ate(() => !aberto(ultimo()), 5_000), `canal=${lerCicloVivo().canal}`);
documento.visibilityState = "visible";
for (const f of ouvintes) f();
caso("aba de volta reabre", await ate(() => aberto(ultimo()) && lerCicloVivo().canal === "websocket", 20_000), `canal=${lerCicloVivo().canal}`);

// 8. Um negócio de amanhã (falso): a vela de hoje sai da tela até as horas a lerem de novo.
const velaAntes = lerCicloVivo().vela!;
ultimo().onmessage?.(
  new MessageEvent("message", { data: JSON.stringify({ event: "trade", data: { price: velaAntes.fecho, timestamp: String(velaAntes.t + DIA + 1), microtimestamp: String((velaAntes.t + DIA + 1) * 1e6) } }) }),
);
caso("negócio do dia seguinte não entra na vela de hoje", lerCicloVivo().vela === null, "vela fora até a consulta");
caso("e a consulta a devolve (aqui, o mesmo dia)", await ate(() => lerCicloVivo().vela?.t === velaAntes.t, 15_000), lerCicloVivo().vela ? dataDe(lerCicloVivo().vela!.t) : "nenhuma");

// 9. Ninguém mais escuta: tudo dorme.
sair();
caso("sem inscritos, o socket fecha", await ate(() => !aberto(ultimo()), 5_000), `aberto=${aberto(ultimo())}`);

console.log(falhas === 0 ? "\ntudo passou" : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
