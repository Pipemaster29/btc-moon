"use client";

/**
 * A assinatura da vela de hoje do perpétuo BTCUSDT, dividida entre o quadro das
 * ordens (`VelaPerpAoVivo`) e o alerta da estratégia (`AlertaDaEstrategia`).
 * O desenho é o de `components/vivo.ts`, em miniatura: o WebSocket público da
 * Binance (`/market/stream`, o endereço que fala; o `/ws` abre e fica mudo),
 * com um vigia de silêncio; se ele não fala em 10 s, a consulta de 15 s
 * (`/api/perp-hoje`) assume, e a religação espera o dobro a cada falha, de 5 s
 * a 5 min. A aba oculta dorme.
 */

import { useEffect, useState } from "react";

export interface VelaPerp {
  t: number;
  abre: number;
  alta: number;
  baixa: number;
  ultimo: number;
  lidaEm: number;
}

export type CanalPerp = "websocket" | "consulta" | "parado";

const ENDERECO = "wss://fstream.binance.com/market/stream?streams=btcusdt@kline_1d";

export function useVelaPerp(inicial: VelaPerp | null): { vela: VelaPerp | null; canal: CanalPerp } {
  const [vela, setVela] = useState<VelaPerp | null>(inicial);
  const [canal, setCanal] = useState<CanalPerp>("parado");

  useEffect(() => {
    let ws: WebSocket | null = null;
    let vigia: ReturnType<typeof setTimeout> | null = null;
    let religar: ReturnType<typeof setTimeout> | null = null;
    let consulta: ReturnType<typeof setInterval> | null = null;
    let espera = 5_000;
    let vivo = true;

    const juntar = (v: VelaPerp) =>
      setVela((a) => (a && a.t === v.t ? { ...v, alta: Math.max(a.alta, v.alta), baixa: Math.min(a.baixa, v.baixa) } : v));
    const consultar = async () => {
      try {
        const r = await fetch("/api/perp-hoje", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as VelaPerp & { erro?: string };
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


  return { vela, canal };
}
