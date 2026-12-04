"use client";

/**
 * A VELA DE HOJE DA BITSTAMP, AO VIVO, para a busca do fundo rodar no navegador
 * (`lib/velaDeHoje.ts`). Pedido de 04/12: "esse gráfico de busca de fundo
 * poderia ser ao vivo? E o algoritmo fazendo ao vivo?"
 *
 * O desenho é o de `components/vivo.ts` (a assinatura única da página, que
 * dorme quando a aba sai de vista), com outra fonte, porque a regra do ciclo
 * roda sobre as velas da BITSTAMP em dólar e não sobre o perpétuo em USDT da
 * Binance: a ordem parada executa quando a máxima da vela da Bitstamp chega no
 * nível, e um preço de outra praça diria "executou" numa vela que não chegou.
 *
 *   - a CONSULTA (`/api/vela-hoje`, as velas de hora de três dias) diz os dois
 *     últimos dias fechados e a vela de hoje até a última hora — de minuto em
 *     minuto com o WebSocket de pé, de 15 em 15 s sem ele;
 *   - o WEBSOCKET público da Bitstamp (`live_trades_btcusd`, sem chave) põe
 *     cada negócio por cima da vela: máxima, mínima e fechamento. Medido em
 *     04/12 no Node: abre em ~0,6 s e entrega ~2,7 negócios por segundo;
 *   - a série diária inteira (`/api/candles`) e o financiamento gravado
 *     (`/api/financiamento-btc`) vêm uma vez: o motor refaz a regra desde 2013
 *     a cada publicação, em 9 a 20 ms medidos no Node, para a conta ser a do
 *     servidor e não uma cópia dela.
 *
 * "Não consegui" não vira "não achei": sem um dia fechado inteiro, sem a vela
 * de hoje ou sem o financiamento, a busca ao vivo não sai, e a tela fica com o
 * gráfico do último fechamento, que é o do servidor.
 */

import { useSyncExternalStore } from "react";
import type { DiaBtc } from "@/lib/cicloBtc";
import { comNegocio, diasDasHoras, fundirVelas, juntarDias, taxaDoArquivo, type VelaHora, type VelaViva } from "@/lib/velaDeHoje";

const DIA = 86_400;

export interface EstadoCicloVivo {
  /** "buscando" antes da primeira leitura inteira, "ao vivo" depois, "sem resposta" quando a última falhou. */
  estado: "buscando" | "ao vivo" | "sem resposta";
  /** Por onde a vela anda: negócio a negócio, ou a consulta de hora em hora. */
  canal: "websocket" | "consulta" | null;
  /** Os dias fechados até ontem, os dois últimos lidos pelas horas. */
  fechados: DiaBtc[] | null;
  /** A vela de hoje, com os negócios por cima. Nula entre a meia-noite e a primeira leitura do dia novo. */
  vela: VelaViva | null;
  taxa: ((t: number) => number) | null;
  /** O último negócio visto: preço em dólares, instante em SEGUNDOS. */
  negocio: { preco: number; t: number } | null;
}

/** Sem o WebSocket, a consulta de 15 em 15 s; o cache da rota é de 15 s, então dez abas fazem uma consulta à Bitstamp. */
const INTERVALO_MS = 15_000;
/** Com ele, só para acertar a vela pelas horas (negócio perdido numa religação): um minuto. */
const INTERVALO_COM_SOCKET_MS = 60_000;
/** A série diária muda uma vez por dia e o cache da rota é de uma hora: lida de novo só quando ela não fecha com as horas. */
const SERIE_DE_NOVO_MS = 60_000;

const ENDERECO = "wss://ws.bitstamp.net";
/**
 * O vigia do silêncio: sem a primeira mensagem em 10 s, ou nada em 45 s, a
 * conexão conta como falha. Minuto sem negócio existe — de madrugada, numa
 * praça em dólar —, e por isso o batimento de 20 em 20 s: a Bitstamp responde
 * `bts:heartbeat` (conferido em 04/12), e a resposta conta como mensagem.
 */
const PRIMEIRA_MENSAGEM_MS = 10_000;
const SILENCIO_MAXIMO_MS = 45_000;
const BATIMENTO_MS = 20_000;
/**
 * A cada publicação o motor roda inteiro e o gráfico redesenha: 9 a 20 ms no
 * Node, mais num celular. Uma vez a cada 1,5 s é o que o olho acompanha numa
 * vela diária.
 */
const PUBLICAR_A_CADA_MS = 1_500;

const INICIAL: EstadoCicloVivo = { estado: "buscando", canal: null, fechados: null, vela: null, taxa: null, negocio: null };
let estado: EstadoCicloVivo = INICIAL;
const inscritos = new Set<() => void>();

// O que a leitura guarda entre as consultas.
let serie: DiaBtc[] | null = null;
let serieLidaEm = 0;
let serieVelha = false;
let taxa: ((t: number) => number) | null = null;
let fechados: DiaBtc[] | null = null;
let vela: VelaViva | null = null;
let negocio: { preco: number; t: number } | null = null;

let relogio: ReturnType<typeof setInterval> | null = null;
let buscando = false;
let ultimaConsulta = 0;
let socket: WebSocket | null = null;
let socketVivo = false;
let ultimaMensagem = 0;
let vigia: ReturnType<typeof setTimeout> | null = null;
let batimento: ReturnType<typeof setInterval> | null = null;
let religar: ReturnType<typeof setTimeout> | null = null;
let falhasSeguidas = 0;
let pendente: ReturnType<typeof setTimeout> | null = null;

function publicar(parcial: Partial<EstadoCicloVivo> = {}) {
  estado = { ...estado, fechados, vela, taxa, negocio, canal: socketVivo ? "websocket" : estado.canal === null ? null : "consulta", ...parcial };
  for (const avisar of inscritos) avisar();
}

function agendarPublicacao() {
  if (pendente) return;
  pendente = setTimeout(() => {
    pendente = null;
    publicar();
  }, PUBLICAR_A_CADA_MS);
}

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

async function lerSerie() {
  const corpo = await json<{ candles?: { time: number; open: number; high: number; low: number; close: number; volume: number }[] }>("/api/candles?tf=1d");
  if (!Array.isArray(corpo.candles) || corpo.candles.length === 0) throw new Error("série vazia");
  serie = corpo.candles.map((v) => ({ t: v.time, abre: v.open, alta: v.high, baixa: v.low, fecho: v.close, volume: v.volume }));
  serieLidaEm = Date.now();
  serieVelha = false;
}

async function buscar() {
  // Sem chamadas empilhadas: numa rede lenta o relógio dispararia por cima da resposta anterior.
  if (buscando) return;
  buscando = true;
  ultimaConsulta = Date.now();
  try {
    const pedidos: Promise<unknown>[] = [];
    if (!taxa) pedidos.push(json<{ antes: number; dias: [number, number][] }>("/api/financiamento-btc").then((f) => (taxa = taxaDoArquivo(f))));
    if (!serie || (serieVelha && Date.now() - serieLidaEm > SERIE_DE_NOVO_MS)) pedidos.push(lerSerie());
    const horasP = json<{ horas?: VelaHora[]; agora?: number }>("/api/vela-hoje");
    await Promise.all(pedidos);
    const corpo = await horasP;
    if (!Array.isArray(corpo.horas) || typeof corpo.agora !== "number") throw new Error("resposta sem horas");
    const h = diasDasHoras(corpo.horas, corpo.agora);
    const juntos = serie ? juntarDias(serie, h.fechados, corpo.agora) : null;
    // O cache da série diária foi lido há dois dias ou mais: a próxima consulta pede de novo, e esta não lê.
    if (!juntos) serieVelha = true;
    if (!juntos || !h.hoje || !taxa) throw new Error("leitura incompleta");
    fechados = juntos;
    // A vela das horas com o que os negócios formaram enquanto a consulta ia e vinha.
    vela = fundirVelas(h.hoje, vela);
    publicar({ estado: "ao vivo", canal: socketVivo ? "websocket" : "consulta" });
    abrirSocket();
  } catch {
    // O que já estava na tela fica: uma consulta perdida não volta o gráfico para trás.
    if (!socketVivo || !vela) publicar({ estado: "sem resposta" });
  } finally {
    buscando = false;
  }
}

// ---------------------------------------------------------------------------
// O WebSocket.
// ---------------------------------------------------------------------------

/** O que a Bitstamp manda, tudo `unknown` porque vem de fora. */
interface Mensagem {
  event?: unknown;
  data?: { price?: unknown; timestamp?: unknown; microtimestamp?: unknown };
}

function aoReceber(ev: MessageEvent) {
  ultimaMensagem = Date.now();
  let m: Mensagem;
  try {
    m = JSON.parse(String(ev.data)) as Mensagem;
  } catch {
    return;
  }
  if (m.event === "bts:request_reconnect") {
    // A Bitstamp pede para religar antes de uma manutenção: não é falha, e religa na hora.
    fecharSocket();
    abrirSocket();
    return;
  }
  if (!socketVivo && (m.event === "bts:subscription_succeeded" || m.event === "trade")) {
    socketVivo = true;
    falhasSeguidas = 0;
    publicar({ canal: "websocket" });
  }
  if (m.event !== "trade" || !m.data) return;
  const preco = Number(m.data.price);
  // O microssegundo ordena negócios do mesmo segundo; sem ele, o segundo.
  const micro = Number(m.data.microtimestamp);
  const t = Number.isFinite(micro) ? micro / 1e6 : Number(m.data.timestamp);
  if (!Number.isFinite(preco) || !(preco > 0) || !Number.isFinite(t)) return;
  if (!negocio || t >= negocio.t) negocio = { preco, t };
  if (vela && t >= vela.t + DIA) {
    // Virou o dia: a vela de ontem fechou, e o fechamento dela é o das horas, não o deste negócio.
    vela = null;
    publicar();
    void buscar();
    return;
  }
  if (vela) vela = comNegocio(vela, preco, t);
  agendarPublicacao();
}

function abrirSocket() {
  if (socket || religar || !relogio) return;
  if (typeof WebSocket === "undefined" || typeof document === "undefined") return;
  if (document.visibilityState !== "visible") return;
  let ws: WebSocket;
  try {
    ws = new WebSocket(ENDERECO);
  } catch {
    falhou();
    return;
  }
  socket = ws;
  ultimaMensagem = 0;
  ws.onopen = () => {
    ws.send(JSON.stringify({ event: "bts:subscribe", data: { channel: "live_trades_btcusd" } }));
  };
  ws.onmessage = aoReceber;
  ws.onclose = () => {
    if (socket === ws) falhou();
  };
  const aberto = Date.now();
  vigiar(aberto);
  batimento = setInterval(() => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ event: "bts:heartbeat" }));
  }, BATIMENTO_MS);
}

function vigiar(aberto: number) {
  if (vigia) clearTimeout(vigia);
  vigia = setTimeout(() => {
    vigia = null;
    if (!socket) return;
    const agora = Date.now();
    const mudo = ultimaMensagem === 0 ? agora - aberto > PRIMEIRA_MENSAGEM_MS : agora - ultimaMensagem > SILENCIO_MAXIMO_MS;
    if (mudo) {
      falhou();
      return;
    }
    vigiar(aberto);
  }, 5_000);
}

function fecharSocket() {
  if (vigia) clearTimeout(vigia);
  vigia = null;
  if (batimento) clearInterval(batimento);
  batimento = null;
  const ws = socket;
  socket = null;
  socketVivo = false;
  if (ws) {
    ws.onclose = null;
    ws.onmessage = null;
    ws.close();
  }
}

/** Caiu, não abriu ou ficou mudo: a consulta assume, e a religação espera o dobro a cada falha seguida, de 5 s a 5 min. */
function falhou() {
  fecharSocket();
  if (estado.canal === "websocket") publicar({ canal: "consulta" });
  falhasSeguidas += 1;
  if (religar || !relogio) return;
  religar = setTimeout(() => {
    religar = null;
    abrirSocket();
  }, Math.min(5_000 * 2 ** (falhasSeguidas - 1), 300_000));
}

// ---------------------------------------------------------------------------
// O relógio e a visibilidade.
// ---------------------------------------------------------------------------

function tique() {
  if (document.visibilityState !== "visible") return;
  // A meia-noite sem negócio nenhum depois dela: a vela de ontem ainda estaria na tela como "hoje".
  if (vela && Date.now() / 1000 >= vela.t + DIA) {
    vela = null;
    publicar();
  }
  const intervalo = socketVivo && vela ? INTERVALO_COM_SOCKET_MS : vela ? INTERVALO_MS : 5_000;
  if (Date.now() - ultimaConsulta >= intervalo - 1_000) void buscar();
}

function acordar() {
  if (relogio || typeof document === "undefined") return;
  relogio = setInterval(tique, 5_000);
  document.addEventListener("visibilitychange", aoMudarVista);
  void buscar();
}

function dormir() {
  if (relogio) clearInterval(relogio);
  relogio = null;
  if (religar) clearTimeout(religar);
  religar = null;
  if (pendente) clearTimeout(pendente);
  pendente = null;
  fecharSocket();
  if (typeof document !== "undefined") document.removeEventListener("visibilitychange", aoMudarVista);
}

function aoMudarVista() {
  if (document.visibilityState === "visible") {
    // Voltar para a aba lê na hora: horas de negócios perdidos estão nas velas de hora, não no WebSocket.
    falhasSeguidas = 0;
    void buscar();
  } else {
    if (religar) clearTimeout(religar);
    religar = null;
    fecharSocket();
    if (estado.canal === "websocket") publicar({ canal: "consulta" });
  }
}

function inscrever(avisar: () => void): () => void {
  inscritos.add(avisar);
  if (inscritos.size === 1) acordar();
  return () => {
    inscritos.delete(avisar);
    if (inscritos.size === 0) dormir();
  };
}

const ler = () => estado;
/** O mesmo objeto a cada chamada: `useSyncExternalStore` compara por identidade. */
const lerNoServidor = () => INICIAL;

export function useCicloVivo(): EstadoCicloVivo {
  return useSyncExternalStore(inscrever, ler, lerNoServidor);
}

/** A mesma assinatura sem React, para `npm run testar-ciclo-vivo` exercitar o WebSocket no Node. */
export { inscrever as assinarCicloVivo, ler as lerCicloVivo };
