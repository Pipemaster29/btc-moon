"use client";

/**
 * A VELA DE HOJE do perpétuo BTCUSDT, ao vivo, contra as ordens que o robô da
 * aba Alavancada tem no livro. Pedido de 07/12: "garantir que as entradas são
 * realistas, principalmente a atual". A compra parada do ciclo executa quando a
 * MÁXIMA do negociado alcança o nível — dentro da vela, sem esperar o
 * fechamento —, e é isso que este quadro vigia.
 *
 * O desenho é o de `components/vivo.ts`, em miniatura: o WebSocket público da
 * Binance (`/market/stream`, o endereço que fala; o `/ws` abre e fica mudo),
 * com um vigia de silêncio; se ele não fala em 10 s, a consulta de 15 s
 * (`/api/perp-hoje`) assume, e a religação espera o dobro a cada falha, de 5 s
 * a 5 min. A aba oculta dorme. Custo para o servidor: zero com o WebSocket de pé.
 *
 * O quadro LÊ e não decide: a conta da página (montada no servidor) é a
 * medida. Ele diz quando a máxima passou do nível — e que a conta de verdade
 * aparece na próxima montagem da página.
 */

import { useEffect, useState } from "react";

export interface OrdemNoLivro {
  rotulo: string;
  preco: number;
  /** "acima": executa quando a máxima chega ao preço (a compra parada); "abaixo": quando a mínima chega (a limitada, o corte, a liquidação). */
  lado: "acima" | "abaixo";
  /** Já executou na leitura do servidor. */
  executada?: boolean;
}

interface Vela {
  t: number;
  abre: number;
  alta: number;
  baixa: number;
  ultimo: number;
  lidaEm: number;
}

type Canal = "websocket" | "consulta" | "parado";

const ENDERECO = "wss://fstream.binance.com/market/stream?streams=btcusdt@kline_1d";
const usd = (x: number) => `US$ ${x.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
const pct = (x: number) => `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
const hora = (t: number) => new Date(t * 1000).toLocaleTimeString("pt-BR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });

export default function VelaPerpAoVivo({ inicial, ordens, escorregada }: { inicial: Vela | null; ordens: OrdemNoLivro[]; escorregada: number }) {
  const [vela, setVela] = useState<Vela | null>(inicial);
  const [canal, setCanal] = useState<Canal>("parado");
  // O dia da vela em que as ordens da página valem: o da leitura do servidor.
  const diaDaPagina = inicial?.t ?? null;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let vigia: ReturnType<typeof setTimeout> | null = null;
    let religar: ReturnType<typeof setTimeout> | null = null;
    let consulta: ReturnType<typeof setInterval> | null = null;
    let espera = 5_000;
    let vivo = true;

    const juntar = (v: Vela) =>
      setVela((a) => (a && a.t === v.t ? { ...v, alta: Math.max(a.alta, v.alta), baixa: Math.min(a.baixa, v.baixa) } : v));
    const consultar = async () => {
      try {
        const r = await fetch("/api/perp-hoje", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as Vela & { erro?: string };
        if (!j.erro && Number.isFinite(j.alta)) juntar(j);
      } catch {
        /* a próxima tenta de novo */
      }
    };
    const pararConsulta = () => {
      if (consulta) clearInterval(consulta);
      consulta = null;
    };
    const iniciarConsulta = () => {
      if (consulta) return;
      setCanal("consulta");
      void consultar();
      consulta = setInterval(consultar, 15_000);
    };
    const fechar = () => {
      if (vigia) clearTimeout(vigia);
      if (religar) clearTimeout(religar);
      vigia = religar = null;
      if (ws) {
        ws.onclose = null;
        ws.onmessage = null;
        ws.close();
      }
      ws = null;
    };
    const falhou = () => {
      fechar();
      iniciarConsulta();
      if (!vivo) return;
      religar = setTimeout(abrir, espera);
      espera = Math.min(espera * 2, 300_000);
    };
    const armarVigia = (ms: number) => {
      if (vigia) clearTimeout(vigia);
      vigia = setTimeout(falhou, ms);
    };
    function abrir() {
      if (!vivo || typeof WebSocket === "undefined") return iniciarConsulta();
      try {
        ws = new WebSocket(ENDERECO);
      } catch {
        return falhou();
      }
      armarVigia(10_000);
      ws.onmessage = (e) => {
        try {
          const k = JSON.parse(String(e.data))?.data?.k;
          if (!k) return;
          juntar({ t: k.t / 1000, abre: Number(k.o), alta: Number(k.h), baixa: Number(k.l), ultimo: Number(k.c), lidaEm: Math.floor(Date.now() / 1000) });
          espera = 5_000;
          pararConsulta();
          setCanal("websocket");
          armarVigia(30_000);
        } catch {
          /* mensagem que não é vela */
        }
      };
      ws.onclose = falhou;
      ws.onerror = falhou;
    }
    const aoMudarVisibilidade = () => {
      if (document.hidden) {
        fechar();
        pararConsulta();
        setCanal("parado");
      } else if (!ws) abrir();
    };
    abrir();
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    return () => {
      vivo = false;
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
      fechar();
      pararConsulta();
    };
  }, []);

  if (!vela) return <p className="text-sm text-black/45 dark:text-white/45">A vela de hoje do perpétuo não respondeu.</p>;
  const outroDia = diaDaPagina !== null && vela.t > diaDaPagina;

  return (
    <div className="rounded-xl border border-black/10 dark:border-white/15 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">A vela de hoje do perpétuo BTCUSDT</p>
        <p className="text-xs text-black/45 dark:text-white/45">
          {canal === "websocket" ? "ao vivo, pelo WebSocket da Binance" : canal === "consulta" ? "pela consulta de 15 s" : `lida às ${hora(vela.lidaEm)} UTC`}
        </p>
      </div>
      <dl className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-sm tabular-nums">
        <div>
          <dt className="text-xs text-black/45 dark:text-white/45">abertura (00h UTC)</dt>
          <dd>{usd(vela.abre)}</dd>
        </div>
        <div>
          <dt className="text-xs text-black/45 dark:text-white/45">máxima</dt>
          <dd>{usd(vela.alta)}</dd>
        </div>
        <div>
          <dt className="text-xs text-black/45 dark:text-white/45">mínima</dt>
          <dd>{usd(vela.baixa)}</dd>
        </div>
        <div>
          <dt className="text-xs text-black/45 dark:text-white/45">agora</dt>
          <dd className="font-semibold">{usd(vela.ultimo)}</dd>
        </div>
      </dl>
      {outroDia ? (
        <p className="mt-3 text-sm text-black/60 dark:text-white/60">A vela em que estas ordens valiam fechou. Recarregue a página para as ordens do dia novo.</p>
      ) : (
        <ul className="mt-3 space-y-1.5 text-sm">
          {ordens.map((o) => {
            const passou = o.executada || (o.lado === "acima" ? vela.alta >= o.preco : vela.baixa <= o.preco);
            const falta = o.lado === "acima" ? o.preco / vela.ultimo - 1 : 1 - o.preco / vela.ultimo;
            const extremo = o.lado === "acima" ? vela.alta : vela.baixa;
            return (
              <li key={o.rotulo + o.preco} className="flex flex-wrap gap-x-2">
                <span className={passou ? "font-semibold" : ""}>
                  {passou ? "✓ " : ""}
                  {o.rotulo} a {usd(o.preco)}
                </span>
                <span className="text-black/55 dark:text-white/55">
                  {passou
                    ? o.lado === "acima"
                      ? `a máxima de hoje passou do nível: a ordem executou, perto de ${usd(o.preco * (1 + escorregada))} com a escorregada suposta. A conta da página entra na próxima montagem.`
                      : "a mínima de hoje chegou ao nível: a ordem executou."
                    : `${o.lado === "acima" ? "o preço precisa subir" : "o preço precisa cair"} ${pct(falta)} do último negócio; ${o.lado === "acima" ? "a máxima" : "a mínima"} de hoje chegou a ${usd(extremo)}, a ${pct(Math.abs(o.preco / extremo - 1))} do nível.`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
