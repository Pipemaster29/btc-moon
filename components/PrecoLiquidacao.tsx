"use client";

/**
 * O preço do BTC e o PREÇO DE LIQUIDAÇÃO de duas contas, desde 2017, em escala
 * log: o 3x de quem faz DCA (compra 3x o aporte todo mês e nunca reduz) e o
 * robô da aba (a liquidação que chega primeiro entre as subcontas compradas).
 * Pedido de 07/12: "meu preço de liquidação está tão baixo que vou fazendo
 * DCA". O gráfico mostra o que acontece com essa distância ao longo dos anos:
 * o financiamento e as compras no alto a trazem para perto do preço, e a queda
 * seguinte a encontra.
 *
 * Cores: o cinza é o PREÇO, contexto e não série a identificar (o validador o
 * reprova no piso de croma por ser cinza de propósito, como o "comprar e
 * segurar" de `CurvaCiclo`); o azul é o robô, o mesmo azul do gráfico do
 * dinheiro acima; o vermelho é o de estado crítico — a liquidação do DCA 3x, que
 * é um nível de perigo, com o ✕ em cada liquidação e o rótulo escrito. Separação
 * de daltonismo, todos os pares: ΔE 9,1 no claro, 9,7 no escuro. A identidade
 * não depende da cor: legenda em cima, tracejado nas duas liquidações e
 * tooltip.
 */

import { useCallback, useEffect, useRef, useState } from "react";

const TEMA = "[--c-p:#898781] dark:[--c-p:#8f8e88] [--c-r:#2a78d6] dark:[--c-r:#3987e5] [--c-l:#dc3c3d] dark:[--c-l:#dc3c3d]";
const G = { esq: 64, dir: 16, topo: 14, base: 26 };

export type PontoP = { t: number; v: number | null };

function usdCurto(v: number): string {
  if (v >= 1e6) return `US$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (v >= 1e3) return `US$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: v >= 1e4 ? 0 : 1 })} mil`;
  return `US$ ${Math.round(v)}`;
}

/** O caminho com buracos: cada trecho sem nulo vira um `M…L…`. */
function caminho(pts: PontoP[], px: (t: number) => number, py: (v: number) => number): string {
  let d = "";
  let novo = true;
  for (const p of pts) {
    if (p.v === null || !(p.v > 0)) {
      novo = true;
      continue;
    }
    d += `${novo ? "M" : "L"}${px(p.t).toFixed(1)} ${py(p.v).toFixed(1)} `;
    novo = false;
  }
  return d;
}

function indicePerto(s: PontoP[], t: number): number {
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (s[m].t <= t) lo = m;
    else hi = m;
  }
  return Math.abs(s[lo].t - t) <= Math.abs(s[hi].t - t) ? lo : hi;
}

export default function PrecoLiquidacao({
  preco,
  robo,
  ingenuo,
  liquidacoes,
  rotulos,
}: {
  preco: PontoP[];
  robo: PontoP[];
  ingenuo: PontoP[];
  liquidacoes: { t: number; preco: number }[];
  /** Os nomes das duas linhas (o azul e o vermelho); o padrão é o do robô e do DCA 3x. */
  rotulos?: { azul: string; vermelho: string; desde: string };
}) {
  const nomes = rotulos ?? { azul: "o robô", vermelho: "o DCA 3x", desde: "2017" };
  const svgRef = useRef<SVGSVGElement>(null);
  const caixaRef = useRef<HTMLDivElement>(null);
  const [alvo, setAlvo] = useState<number | null>(null);
  const [W, setW] = useState(900);
  useEffect(() => {
    const el = caixaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 600 ? 240 : 300;

  // Laço e não `Math.min(...)`: a armadilha nº 9.
  let t0 = Infinity;
  let t1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const s of [preco, robo, ingenuo])
    for (const p of s) {
      if (p.v === null || !(p.v > 0)) continue;
      if (p.t < t0) t0 = p.t;
      if (p.t > t1) t1 = p.t;
      if (p.v < y0) y0 = p.v;
      if (p.v > y1) y1 = p.v;
    }
  const largura = W - G.esq - G.dir;
  const altura = H - G.topo - G.base;
  // A escala vai do menor ao maior valor com folga de 5% de década, e não até a década cheia: com o BTC a US$ 126 mil, ir a US$ 1 mi deixava um terço do gráfico vazio.
  const lo = Math.log10(y0 > 0 ? y0 : 1) - 0.05;
  const hi = Math.log10(y1 > 0 ? y1 : 10) + 0.05;
  // Arredondados a um décimo de pixel: o `Math.log10` do servidor e o do navegador diferem na 15ª casa, e o SVG sem arredondar não hidrata igual.
  const px = useCallback((t: number) => Math.round((G.esq + (t1 > t0 ? ((t - t0) / (t1 - t0)) * largura : 0)) * 10) / 10, [t0, t1, largura]);
  const py = useCallback((v: number) => Math.round((G.topo + ((hi - Math.log10(v)) / (hi - lo || 1)) * altura) * 10) / 10, [hi, lo, altura]);

  const aoMover = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const svg = svgRef.current;
      if (!svg || !(t1 > t0)) return;
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W;
      setAlvo(Math.min(Math.max(t0 + ((x - G.esq) / largura) * (t1 - t0), t0), t1));
    },
    [t0, t1, largura, W],
  );
  if (!(t1 > t0) || preco.length === 0) return null;

  const ticksY: number[] = [];
  for (let e = Math.floor(lo); e <= Math.ceil(hi); e++) for (const m of [1, 3]) if (m * 10 ** e >= 10 ** lo && m * 10 ** e <= 10 ** hi) ticksY.push(m * 10 ** e);
  const ticksX: number[] = [];
  for (let a = new Date(t0 * 1000).getUTCFullYear() + 1; ; a += largura < 420 ? 2 : 1) {
    const t = Date.UTC(a, 0, 1) / 1000;
    if (t > t1) break;
    ticksX.push(t);
  }
  const i = alvo === null ? null : indicePerto(preco, alvo);
  const naMira = i === null ? null : { t: preco[i].t, p: preco[i].v, r: robo[indicePerto(robo, preco[i].t)]?.v ?? null, l: ingenuo[indicePerto(ingenuo, preco[i].t)]?.v ?? null };

  return (
    <div className={TEMA}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-black/55 dark:text-white/55">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 rounded" style={{ background: "var(--c-p)" }} />
          preço do BTC
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="16" height="4" aria-hidden>
            <line x1="0" x2="16" y1="2" y2="2" stroke="var(--c-r)" strokeWidth="2" strokeDasharray="4 3" />
          </svg>
          {rotulos ? `liquidação · ${nomes.azul}` : "liquidação do robô (a mais alta das subcontas)"}
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="16" height="4" aria-hidden>
            <line x1="0" x2="16" y1="2" y2="2" stroke="var(--c-l)" strokeWidth="2" strokeDasharray="4 3" />
          </svg>
          {rotulos ? `liquidação · ${nomes.vermelho}` : "liquidação do DCA 3x"} · ✕ liquidado
        </span>
        <span className="text-black/35 dark:text-white/35">escala log</span>
      </div>
      <div ref={caixaRef} className="relative mt-1">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto touch-none"
          role="img"
          aria-label={`O preço do BTC desde ${nomes.desde} e o preço de liquidação: ${nomes.vermelho}, liquidado ${liquidacoes.length} vez(es), e ${nomes.azul}`}
          onPointerMove={aoMover}
          onPointerLeave={() => setAlvo(null)}
        >
          {ticksY.map((v) => (
            <g key={v}>
              <line x1={G.esq} x2={W - G.dir} y1={py(v)} y2={py(v)} className="stroke-black/10 dark:stroke-white/10" strokeWidth="1" />
              <text x={G.esq - 8} y={py(v) + 3.5} textAnchor="end" className="fill-black/40 dark:fill-white/40 tabular-nums" fontSize="10">
                {usdCurto(v)}
              </text>
            </g>
          ))}
          {ticksX.map((t) => (
            <text key={t} x={px(t)} y={H - 8} textAnchor="middle" className="fill-black/35 dark:fill-white/35 tabular-nums" fontSize="10">
              {new Date(t * 1000).getUTCFullYear()}
            </text>
          ))}
          <path d={caminho(preco, px, py)} fill="none" stroke="var(--c-p)" strokeWidth="2" strokeLinejoin="round" />
          <path d={caminho(robo, px, py)} fill="none" stroke="var(--c-r)" strokeWidth="2" strokeDasharray="5 3" strokeLinejoin="round" />
          <path d={caminho(ingenuo, px, py)} fill="none" stroke="var(--c-l)" strokeWidth="2" strokeDasharray="5 3" strokeLinejoin="round" />
          {liquidacoes.map((l) => {
            const x = px(l.t);
            const y = py(l.preco);
            return (
              <g key={l.t} stroke="var(--c-l)" strokeWidth="2.5" strokeLinecap="round">
                <circle cx={x} cy={y} r="7" className="fill-white dark:fill-[#191919]" strokeWidth="1.5" />
                <line x1={x - 3.5} x2={x + 3.5} y1={y - 3.5} y2={y + 3.5} />
                <line x1={x - 3.5} x2={x + 3.5} y1={y + 3.5} y2={y - 3.5} />
              </g>
            );
          })}
          {naMira && (
            <line x1={px(naMira.t)} x2={px(naMira.t)} y1={G.topo} y2={G.topo + altura} className="stroke-black/30 dark:stroke-white/30" strokeWidth="1" />
          )}
        </svg>
        {naMira && naMira.p !== null && (
          <div
            className="pointer-events-none absolute top-1 rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50/95 dark:bg-black/95 px-3 py-2 text-xs shadow-sm"
            style={{ left: `${(px(naMira.t) / W) * 100}%`, transform: px(naMira.t) > W / 2 ? "translateX(-108%)" : "translateX(8%)" }}
          >
            <p className="text-black/50 dark:text-white/50 tabular-nums">{new Date(naMira.t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</p>
            <p className="mt-0.5 tabular-nums">
              <span className="font-semibold">{usdCurto(naMira.p)}</span> <span className="text-black/45 dark:text-white/45">o BTC</span>
            </p>
            <p className="mt-0.5 tabular-nums">
              {naMira.r !== null ? (
                <>
                  <span className="font-semibold">{usdCurto(naMira.r)}</span>{" "}
                  <span className="text-black/45 dark:text-white/45">liquida {nomes.azul} ({Math.round((1 - naMira.r / naMira.p) * 100)}% abaixo)</span>
                </>
              ) : (
                <span className="text-black/45 dark:text-white/45">{nomes.azul}: sem comprada que liquide</span>
              )}
            </p>
            <p className="mt-0.5 tabular-nums">
              {naMira.l !== null ? (
                <>
                  <span className="font-semibold">{usdCurto(naMira.l)}</span>{" "}
                  <span className="text-black/45 dark:text-white/45">liquida {nomes.vermelho} ({Math.round((1 - naMira.l / naMira.p) * 100)}% abaixo)</span>
                </>
              ) : (
                <span className="text-black/45 dark:text-white/45">{rotulos ? `${nomes.vermelho}: sem comprada que liquide` : "o DCA 3x sem posição (liquidado)"}</span>
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
