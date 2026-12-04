"use client";

/**
 * O botão do tema, na barra de cima: claro, escuro ou automático (o do
 * aparelho). A regra e o porquê estão em `lib/tema.ts`.
 *
 * Um botão com menu, e não três botões lado a lado: no celular a barra já rola
 * de lado com as sete abas, e cada pixel que o tema toma sai delas. E não um
 * botão que gira entre os três: do escuro para o automático, num aparelho
 * escuro, o clique não mudaria nada na tela, e parece quebrado.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { aplicarTema, escolherTema, temaSalvo, type Tema } from "@/lib/tema";

const OPCOES: { tema: Tema; rotulo: string; dica: string }[] = [
  { tema: "claro", rotulo: "Claro", dica: "fundo branco" },
  { tema: "escuro", rotulo: "Escuro", dica: "fundo preto" },
  { tema: "auto", rotulo: "Automático", dica: "o do aparelho" },
];

function assinarEscolha(avisar: () => void): () => void {
  // "storage" é a escolha feita noutra aba; "tema", nesta.
  const daOutraAba = (e: StorageEvent) => {
    if (e.key === null || e.key === "tema") {
      aplicarTema();
      avisar();
    }
  };
  window.addEventListener("tema", avisar);
  window.addEventListener("storage", daOutraAba);
  return () => {
    window.removeEventListener("tema", avisar);
    window.removeEventListener("storage", daOutraAba);
  };
}

/** A classe `dark` do `<html>`, que o script do `<head>`, o botão e o aparelho (no automático) mudam. */
function assinarClasse(avisar: () => void): () => void {
  const obs = new MutationObserver(avisar);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => obs.disconnect();
}

/**
 * Se a tela está escura AGORA — para quem pinta cor por JavaScript, como o
 * gráfico de velas. No servidor não se sabe, e a primeira pintura é a clara do
 * HTML; o React acerta logo depois de hidratar.
 */
export function useEscuro(): boolean {
  return useSyncExternalStore(
    assinarClasse,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

function Icone({ tema }: { tema: Tema }) {
  const comum = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (tema === "claro")
    return (
      <svg {...comum}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
    );
  if (tema === "escuro")
    return (
      <svg {...comum}>
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    );
  return (
    <svg {...comum}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
    </svg>
  );
}

export function BotaoDoTema() {
  const tema = useSyncExternalStore(assinarEscolha, temaSalvo, () => "auto" as Tema);
  const escuro = useEscuro();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  // Fecha com um toque fora ou com Esc, como todo menu.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  const atual = OPCOES.find((o) => o.tema === tema)!;
  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Tema: ${atual.rotulo.toLowerCase()}${tema === "auto" ? ` (agora ${escuro ? "escuro" : "claro"})` : ""}. Trocar`}
        title="Trocar o tema: claro, escuro ou o do aparelho"
        className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-black/65 dark:text-white/65 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
      >
        <Icone tema={tema} />
        <span className="hidden md:inline">{atual.rotulo}</span>
      </button>
      {aberto && (
        <div
          role="menu"
          aria-label="Tema"
          className="absolute right-0 mt-1 w-52 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50 dark:bg-zinc-950 p-1 shadow-lg z-40"
        >
          {OPCOES.map((o) => (
            <button
              key={o.tema}
              type="button"
              role="menuitemradio"
              aria-checked={o.tema === tema}
              onClick={() => {
                escolherTema(o.tema);
                setAberto(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                o.tema === tema ? "bg-black/[0.06] dark:bg-white/[0.1] font-medium" : "hover:bg-black/5 dark:hover:bg-white/10"
              }`}
            >
              <Icone tema={o.tema} />
              <span className="flex-1">
                {o.rotulo}
                <span className="block text-xs font-normal text-black/50 dark:text-white/50">{o.dica}</span>
              </span>
              {o.tema === tema && <span aria-hidden>✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
