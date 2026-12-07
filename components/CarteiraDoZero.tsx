"use client";

/**
 * A CARTEIRA DO ZERO, ao vivo (07/12, a pedido: "crie um gráfico ao vivo com
 * uma carteira começando do 0 para essa estratégia"). As três contas de
 * `ESTRATEGIA_2026` desde a abertura de 07/12/2026: US$ 10 mil no primeiro dia
 * e US$ 1 mil todo dia 1º, no mesmo motor do resto da aba.
 *
 * Os pontos fechados vêm da montagem (`carteiraDoZero`); o ponto de AGORA é
 * refeito no navegador a cada negócio do perpétuo (`useVelaPerp` →
 * `patrimonioAoVivo`). Se a compra parada executar com a página aberta, o
 * ponto de agora já é o da conta comprada.
 *
 * Cores: as de `CurvaCiclo` (azul, aqua e laranja, validadas no claro e no
 * escuro), com legenda e rótulo — a identidade não depende só da cor. O cinza
 * tracejado é o que entrou, régua e não série. Escala linear: a carteira
 * começa hoje, e meses de US$ 10 mil a US$ 20 mil não pedem log.
 */

import { useEffect, useRef, useState } from "react";
import { patrimonioAoVivo } from "@/lib/alertaEstrategia";
import type { CarteiraDoZeroTela } from "@/lib/alavancadoTela";
import { useVelaPerp, type VelaPerp } from "./velaPerpViva";

const TEMA =
  "[--c-ad:#2a78d6] dark:[--c-ad:#3987e5] [--c-sc:#1baf7a] dark:[--c-sc:#199e70] [--c-cal:#eb6834] dark:[--c-cal:#d95926] [--c-seg:#898781] dark:[--c-seg:#8f8e88]";
const CORES = ["var(--c-ad)", "var(--c-sc)", "var(--c-cal)"];
const A = 220;
const G = { esq: 72, dir: 12, topo: 12, base: 26 };

const usd = (x: number) =>
  `US$ ${x.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
const pct = (x: number) =>
  `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
const dia = (t: number) =>
  new Date(t * 1000).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
  });
const hora = (t: number) =>
  new Date(t * 1000).toLocaleTimeString("pt-BR", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function CarteiraDoZero({
  zero,
  inicial,
}: {
  zero: CarteiraDoZeroTela;
  inicial: VelaPerp | null;
}) {
  const { vela, canal } = useVelaPerp(inicial);
  const [foco, setFoco] = useState<number | null>(null);
  // O desenho na largura real do cartão: com um viewBox fixo, a letra encolhia a 5 px no celular e crescia a 16 px no largo.
  const caixa = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(640);
  useEffect(() => {
    const el = caixa.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) =>
      setL(Math.max(280, Math.round(e.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const diaDaPagina = inicial?.t ?? null;
  const outroDia =
    vela !== null && diaDaPagina !== null && vela.t > diaDaPagina;
  const agoraT = vela?.lidaEm ?? zero.inicio;

  // Cada conta: os dias fechados e, por cima, o ponto de agora.
  const linhas = zero.contas.map((c) => {
    const vivo = outroDia ? null : patrimonioAoVivo(c, zero.nivel, vela);
    const pontos = c.pontos.map((p) => ({ t: p.t, v: p.v }));
    if (vivo)
      pontos.push({
        t: Math.max(agoraT, (pontos.at(-1)?.t ?? 0) + 1),
        v: vivo.v,
      });
    return { c, vivo, pontos };
  });
  const aportado =
    zero.contas[0]?.pontos.map((p) => ({ t: p.t, v: p.aportado })) ?? [];
  const aportadoAgora = zero.contas[0]?.aportado ?? 0;
  if (aportadoAgora > 0)
    aportado.push({
      t: Math.max(agoraT, (aportado.at(-1)?.t ?? 0) + 1),
      v: aportadoAgora,
    });

  const todos = [...linhas.flatMap((l) => l.pontos), ...aportado];
  if (!todos.length) {
    return (
      <p className="text-sm text-black/45 dark:text-white/45">
        A carteira começa na abertura de {dia(zero.inicio)}; a vela de hoje não
        respondeu ainda.
      </p>
    );
  }
  const t0 = zero.inicio;
  const t1 = Math.max(...todos.map((p) => p.t), t0 + 86_400);
  let vMin = Math.min(...todos.map((p) => p.v));
  let vMax = Math.max(...todos.map((p) => p.v));
  const folga = Math.max((vMax - vMin) * 0.15, vMax * 0.02);
  vMin -= folga;
  vMax += folga;
  const x = (t: number) => G.esq + ((t - t0) / (t1 - t0)) * (L - G.esq - G.dir);
  const y = (v: number) =>
    G.topo + (1 - (v - vMin) / (vMax - vMin)) * (A - G.topo - G.base);
  const caminho = (ps: { t: number; v: number }[]) =>
    ps
      .map(
        (p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`,
      )
      .join("");
  // Em 1/6, 1/2 e 5/6 da faixa: com as três contas no mesmo valor (o dia 1), as marcas não coincidem.
  const marcas = [1 / 6, 1 / 2, 5 / 6].map((f) => vMin + f * (vMax - vMin));
  const pontoNoFoco = (ps: { t: number; v: number }[]) =>
    foco === null
      ? null
      : ps.reduce(
          (m, p) => (Math.abs(p.t - foco) < Math.abs(m.t - foco) ? p : m),
          ps[0],
        );

  return (
    <div
      className={`${TEMA} rounded-xl border border-black/10 dark:border-white/15 p-4`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">
          A carteira do zero, desde {dia(zero.inicio)}
        </p>
        <p className="text-xs text-black/45 dark:text-white/45">
          {outroDia
            ? "a vela da página fechou: recarregue para o dia novo"
            : canal === "websocket"
              ? "ao vivo, pelo WebSocket da Binance"
              : canal === "consulta"
                ? "pela consulta de 15 s"
                : vela
                  ? `lida às ${hora(vela.lidaEm)} UTC`
                  : "sem a vela de hoje"}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
        {linhas.map(({ c, vivo }, i) => (
          <div
            key={c.id}
            className="rounded-lg border border-black/10 dark:border-white/10 px-3 py-2"
          >
            <p className="text-xs text-black/55 dark:text-white/55 flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4 rounded"
                style={{ background: CORES[i] }}
              />
              {c.nome}
            </p>
            <p className="text-lg font-semibold tabular-nums">
              {vivo ? usd(vivo.v) : "—"}
            </p>
            <p className="text-xs text-black/45 dark:text-white/45 tabular-nums">
              {vivo && c.aportado > 0
                ? `${pct(vivo.v / c.aportado - 1)} sobre ${usd(c.aportado)} que entraram`
                : ""}
              {vivo?.comprou
                ? " · comprou hoje"
                : c.agora && c.agora.qtd > 0
                  ? " · comprado"
                  : " · em dólar, esperando a compra"}
            </p>
          </div>
        ))}
      </div>

      <div ref={caixa} className="mt-3 w-full">
        <svg
          width={L}
          height={A}
          viewBox={`0 0 ${L} ${A}`}
          className="block"
          role="img"
          aria-label="Patrimônio das três contas da carteira do zero e o que entrou"
          onMouseMove={(e) => {
            const r = (
              e.currentTarget as SVGSVGElement
            ).getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * L;
            setFoco(t0 + ((px - G.esq) / (L - G.esq - G.dir)) * (t1 - t0));
          }}
          onMouseLeave={() => setFoco(null)}
        >
          {marcas.map((m, i) => (
            <g key={i}>
              <line
                x1={G.esq}
                x2={L - G.dir}
                y1={y(m)}
                y2={y(m)}
                className="stroke-black/10 dark:stroke-white/10"
              />
              <text
                x={G.esq - 6}
                y={y(m) + 4}
                textAnchor="end"
                className="fill-black/45 dark:fill-white/45 text-[11px] tabular-nums"
              >
                {usd(m)}
              </text>
            </g>
          ))}
          <text
            x={G.esq}
            y={A - 6}
            className="fill-black/45 dark:fill-white/45 text-[11px]"
          >
            {dia(t0)}
          </text>
          <text
            x={L - G.dir}
            y={A - 6}
            textAnchor="end"
            className="fill-black/45 dark:fill-white/45 text-[11px]"
          >
            agora
          </text>
          {aportado.length > 0 && (
            <path
              d={caminho(aportado)}
              fill="none"
              stroke="var(--c-seg)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
          )}
          {linhas.map(({ c, pontos }, i) => (
            <g key={c.id}>
              {pontos.length > 1 && (
                <path
                  d={caminho(pontos)}
                  fill="none"
                  stroke={CORES[i]}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              )}
              {pontos.length > 0 && (
                <circle
                  cx={x(pontos.at(-1)!.t)}
                  cy={y(pontos.at(-1)!.v)}
                  r={9 - 3 * i}
                  fill={CORES[i]}
                  className="stroke-white dark:stroke-neutral-950"
                  strokeWidth={1.5}
                />
              )}
            </g>
          ))}
          {foco !== null && (
            <line
              x1={x(Math.min(Math.max(foco, t0), t1))}
              x2={x(Math.min(Math.max(foco, t0), t1))}
              y1={G.topo}
              y2={A - G.base}
              className="stroke-black/25 dark:stroke-white/25"
            />
          )}
        </svg>
      </div>
      {foco !== null && (
        <p className="text-xs tabular-nums text-black/60 dark:text-white/60">
          {linhas
            .map(({ c, pontos }) => {
              const p = pontoNoFoco(pontos);
              return p ? `${c.nome}: ${usd(p.v)}` : null;
            })
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <p className="mt-2 text-xs text-black/45 dark:text-white/45">
        Linhas: o patrimônio de cada conta no fechamento de cada dia e, na
        ponta, o de agora pelo último negócio do perpétuo. Tracejado cinza: o
        que entrou (US$ 10 mil e US$ 1 mil todo dia 1º). O financiamento de
        dentro do dia entra no fechamento. Até a compra as três contas são
        iguais, e os pontos ficam um dentro do outro.
      </p>
    </div>
  );
}
