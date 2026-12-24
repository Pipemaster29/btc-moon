"use client";

/**
 * Pede a página de novo quando ela chegou velha da Vercel, ou envelheceu numa
 * aba que ficou aberta e voltou a ser vista (`lib/frescor.ts`). Não desenha nada
 * enquanto está fresca; velha, diz a idade até a nova chegar.
 */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { esperaParaRefazer } from "@/lib/frescor";

export default function Frescor({ montadaEm, validade }: { montadaEm: number; validade: number }) {
  const router = useRouter();
  const tentativas = useRef(0);
  const [estado, setEstado] = useState<"fresca" | "buscando" | "velha">("fresca");

  useEffect(() => {
    let relogio: ReturnType<typeof setTimeout> | undefined;
    tentativas.current = 0;
    const confere = () => {
      clearTimeout(relogio);
      if (document.hidden) return;
      const espera = esperaParaRefazer(montadaEm, Date.now(), validade, tentativas.current);
      const fresca = esperaParaRefazer(montadaEm, Date.now(), validade, 0) === null;
      setEstado(fresca ? "fresca" : espera !== null ? "buscando" : "velha");
      if (espera === null) return;
      relogio = setTimeout(() => {
        tentativas.current++;
        router.refresh();
        confere();
      }, espera);
    };
    // Voltar para a aba recomeça a conta: entre uma visita e outra passaram horas.
    const voltou = () => {
      if (!document.hidden) tentativas.current = 0;
      confere();
    };
    const primeira = setTimeout(confere, 0);
    document.addEventListener("visibilitychange", voltou);
    return () => {
      clearTimeout(primeira);
      clearTimeout(relogio);
      document.removeEventListener("visibilitychange", voltou);
    };
  }, [montadaEm, validade, router]);

  if (estado === "fresca") return null;
  return (
    <p role="status" className="text-xs text-black/50 dark:text-white/50">
      Esta página foi montada em{" "}
      {new Date(montadaEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC.{" "}
      {estado === "buscando" ? "Buscando a versão de agora…" : "A versão de agora não chegou: recarregue a página."}
    </p>
  );
}
