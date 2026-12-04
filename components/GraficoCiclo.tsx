"use client";

/**
 * As operações do padrão dos 1.064 / 364 dias desenhadas sobre o preço, para
 * conferir a regra no olho. Pedido de 04/12: "sou uma pessoa mais visual [...]
 * quando ele comprou, quando ele vendeu, quando comprou de novo com o porquê".
 *
 * Dois gráficos. O MAPA, desde 2013 em escala log: o fechamento semanal, a EMA
 * 200, o tempo comprado e o vendido como fundo, e cada operação numerada. E o
 * ZOOM de uma operação (ou de agora), em velas diárias: a menor mínima (ou a
 * maior máxima) que a regra acompanhava desde a abertura da busca, o nível que
 * disparava a ordem, o fechamento que decidiu e onde a ordem saiu — com o
 * porquê escrito embaixo. Nada aqui refaz a regra: o desenho e o texto saem de
 * `montarGraficoCiclo`, que lê o que o motor gravou (`Marca.motivo`,
 * `Resultado.dias[].ref` e `.nivel`).
 *
 * A cor diz a ORDEM que a coisa prepara, e a forma diz o papel: azul (slot 1)
 * é comprar — o tempo comprado, a ordem de compra, a mínima que arma a compra;
 * laranja (slot 2) é vender — o tempo vendido 1x, a venda, a máxima que arma a
 * venda. Linha cheia é o que a regra acompanha; tracejada, o nível que
 * dispara. O cinza é contexto: a EMA 200 e as entradas da zona dos 364 dias,
 * que reprovaram e ficam só para comparar. Validado (`validate_palette.js`): o
 * par azul–laranja passa as cinco checagens, a ΔE 24,7 de daltonismo no claro
 * e 26,8 no escuro. O cinza reprova o piso de croma, e de propósito: é neutro,
 * régua e não série, e tem legenda e tooltip. A identidade não depende da cor:
 * o triângulo para cima é compra e para baixo é venda, e cada um tem número.
 * O texto usa as tintas de texto, nunca a cor da série.
 *
 * O CVDD (04/12) é o aqua (slot 3, #1baf7a / #199e70), só no zoom e só quando
 * passa perto das velas. Com o azul e o laranja, passa as checagens: ΔE 9,2 de
 * daltonismo contra o laranja no claro, 9,4 no escuro. No claro fica a 2,8:1
 * da superfície (o validador avisa), e por isso tem rótulo na ponta, legenda e
 * tooltip.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { DiaZoom, GraficoCiclo as Grafico, OperacaoGrafico, Quadro } from "@/lib/graficoCiclo";
import type { GatilhoZona } from "@/lib/cicloBtc";

const DIA = 86_400;
const TEMA = "[--c-c:#2a78d6] dark:[--c-c:#3987e5] [--c-v:#eb6834] dark:[--c-v:#d95926] [--c-g:#898781] dark:[--c-g:#8f8e88] [--c-cv:#1baf7a] dark:[--c-cv:#199e70]";
const ANEL = "stroke-zinc-50 dark:stroke-black";
const SUPERFICIE = "fill-zinc-50 dark:fill-black";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const usd = (v: number) => `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: v < 1000 ? 2 : 0, maximumFractionDigits: v < 1000 ? 2 : 0 })}`;
const data = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: Math.abs(v) < 0.1 ? 1 : 0 })}%`;
const num = (v: number, casas = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const comprou = (o: { tipo: OperacaoGrafico["tipo"] }) => o.tipo === "compra" || o.tipo === "topo falso";
const cor = (compra: boolean) => (compra ? "var(--c-c)" : "var(--c-v)");

function eixo(v: number, largo: boolean): string {
  const p = largo ? "US$ " : "";
  if (v >= 1e4) return `${p}${num(v / 1e3)} mil`;
  if (v >= 1e3) return `${p}${num(v / 1e3, 1)} mil`;
  return `${p}${num(v)}`;
}

const NOME_CURTO: Record<OperacaoGrafico["tipo"], string> = { compra: "compra", venda: "venda", "topo falso": "recompra", "fundo falso": "venda" };
const NOME_GATILHO: Record<GatilhoZona, string> = {
  medo: "medo extremo",
  queda: "queda de 10% no dia",
  longe: "30% abaixo da EMA 200",
  rompe: "EMA 200 rompida",
  cvdd: "perto do CVDD",
  volume: "volume de capitulação",
  percentil: "percentil baixo",
};

function useLargura(inicial: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Triângulo com o centro em (x, y): para cima é compra, para baixo é venda. */
function triangulo(x: number, y: number, cima: boolean, r = 6.5): string {
  const a = r * 0.95;
  const b = r * 0.6;
  return cima ? `M${x} ${y - r}L${x + a} ${y + b}L${x - a} ${y + b}Z` : `M${x} ${y + r}L${x + a} ${y - b}L${x - a} ${y - b}Z`;
}

function losango(x: number, y: number, r = 5): string {
  return `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
}

/** O índice do ponto de `t` mais perto de `alvo`, por busca binária (a lista está em ordem). */
function maisPerto<T extends { t: number }>(s: T[], alvo: number): number {
  if (s.length === 0) return -1;
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (s[m].t <= alvo) lo = m;
    else hi = m;
  }
  return Math.abs(s[lo].t - alvo) <= Math.abs(s[hi].t - alvo) ? lo : hi;
}

function passoBonito(bruto: number): number {
  const p = 10 ** Math.floor(Math.log10(bruto));
  const m = bruto / p;
  return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
}

function Dica({ x, W, children }: { x: number; W: number; children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute top-1 z-10 max-w-[260px] rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50/95 dark:bg-black/95 px-3 py-2 text-xs shadow-sm"
      style={{ left: `${(x / W) * 100}%`, transform: x > W / 2 ? "translateX(-106%)" : "translateX(6%)" }}
    >
      {children}
    </div>
  );
}

function Selo({ o }: { o: OperacaoGrafico }) {
  const c = comprou(o);
  return (
    <span className="inline-flex items-center gap-1 shrink-0 font-semibold tabular-nums align-middle">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
        <path d={triangulo(7, 7.5, c, 6)} fill={cor(c)} />
      </svg>
      nº {o.n}
    </span>
  );
}

// ——— o mapa ———————————————————————————————————————————————————————————————

function Mapa({ g, sel, aoEscolher }: { g: Grafico; sel: Quadro | null; aoEscolher: (id: string) => void }) {
  const [caixa, W] = useLargura(900);
  const svgRef = useRef<SVGSVGElement>(null);
  const [mira, setMira] = useState<number | null>(null);
  const largo = W >= 600;
  const H = largo ? 300 : 240;
  const G = { esq: largo ? 64 : 46, dir: 12, topo: 26, base: 24 };
  const pts = g.geral;
  const t0 = pts[0]?.t ?? 0;
  const t1 = pts.at(-1)?.t ?? 0;
  // Laço e não `Math.min(...)`: a armadilha nº 9.
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts)
    for (const v of [p.c, p.e])
      if (v !== null && v > 0) {
        if (v < y0) y0 = v;
        if (v > y1) y1 = v;
      }
  const largura = W - G.esq - G.dir;
  const altura = H - G.topo - G.base;
  // Folga embaixo para o número da compra do fundo não encostar no eixo.
  const lo = Math.log10(y0) - 0.14;
  const hi = Math.log10(y1) + 0.1;
  const px = useCallback((t: number) => G.esq + (t1 > t0 ? ((t - t0) / (t1 - t0)) * largura : 0), [G.esq, t0, t1, largura]);
  const py = useCallback((v: number) => G.topo + ((hi - Math.log10(v)) / (hi - lo || 1)) * altura, [hi, lo, altura, G.topo]);

  const tempoEm = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    return { x, t: Math.min(Math.max(t0 + ((x - G.esq) / largura) * (t1 - t0), t0), t1) };
  };
  const aoMover = (e: React.PointerEvent<SVGSVGElement>) => setMira(maisPerto(pts, tempoEm(e).t));
  const aoClicar = (e: React.MouseEvent<SVGSVGElement>) => {
    const { x, t } = tempoEm(e);
    // O marcador mais perto (até 20 px) escolhe o quadro dele; fora disso, o quadro que contém a data.
    let melhor: OperacaoGrafico | null = null;
    for (const o of g.operacoes) if (Math.abs(px(o.t) - x) <= 20 && (!melhor || Math.abs(px(o.t) - x) < Math.abs(px(melhor.t) - x))) melhor = o;
    const q = melhor ? g.quadros.find((q) => q.ops.includes(melhor!.n)) : g.quadros.find((q) => t >= q.de && t <= q.ate);
    if (q) aoEscolher(q.id);
  };

  if (!(t1 > t0) || !(y1 > y0)) return null;

  const ticksY: number[] = [];
  for (let e = Math.floor(lo); e <= Math.ceil(hi); e++)
    for (const m of largo ? [1, 3] : [1]) {
      const v = m * 10 ** e;
      if (Math.log10(v) >= lo && Math.log10(v) <= hi) ticksY.push(v);
    }
  const passoAnos = largura < 420 ? 3 : largura < 760 ? 2 : 1;
  const ticksX: number[] = [];
  for (let a = new Date(t0 * 1000).getUTCFullYear() + 1; ; a += passoAnos) {
    const t = Date.UTC(a, 0, 1) / 1000;
    if (t > t1) break;
    ticksX.push(t);
  }

  // Os números das operações sem se atropelar: as que ficam a menos de 16 px dividem um rótulo ("6–8").
  const marcas = g.operacoes.map((o) => ({ o, x: px(o.t), y: py(o.preco) }));
  const grupos: (typeof marcas)[] = [];
  for (const m of marcas) {
    const gr = grupos.at(-1);
    if (gr && m.x - gr.at(-1)!.x < 16) gr.push(m);
    else grupos.push([m]);
  }

  const caminho = (f: (p: (typeof pts)[number]) => number | null) => {
    let d = "";
    let novo = true;
    for (const p of pts) {
      const v = f(p);
      if (v === null || !(v > 0)) {
        novo = true;
        continue;
      }
      d += `${novo ? "M" : "L"}${px(p.t).toFixed(1)} ${py(v).toFixed(1)}`;
      novo = false;
    }
    return d;
  };

  const p = mira !== null ? pts[mira] : null;
  const xMira = p ? px(p.t) : null;
  const faixaDe = (t: number) => g.faixas.find((f) => t >= f.de && t <= f.ate + DIA);
  const perto = p ? g.operacoes.filter((o) => Math.abs(px(o.t) - px(p.t)) <= 10) : [];

  return (
    <div ref={caixa} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-pan-y cursor-pointer"
        role="img"
        aria-label={`O BTC desde ${data(t0)} em escala log, com ${g.operacoes.length} operações: ${g.operacoes.map((o) => `nº ${o.n} ${NOME_CURTO[o.tipo]} em ${data(o.t)} a ${usd(o.preco)}`).join("; ")}`}
        onPointerMove={aoMover}
        onPointerDown={aoMover}
        onPointerLeave={() => setMira(null)}
        onClick={aoClicar}
      >
        {g.faixas.map((f) => (
          <rect
            key={f.de}
            x={px(f.de)}
            y={G.topo}
            width={Math.max(1, px(Math.min(f.ate + DIA, t1)) - px(f.de))}
            height={altura}
            fill={cor(f.pos === 1)}
            opacity={0.12}
          />
        ))}
        {sel && (
          <rect
            x={px(Math.max(sel.de, t0))}
            y={G.topo - 2}
            width={Math.max(4, px(Math.min(sel.ate, t1)) - px(Math.max(sel.de, t0)))}
            height={altura + 4}
            rx={3}
            fill="none"
            className="stroke-black/45 dark:stroke-white/50"
            strokeWidth="1.5"
          />
        )}
        {ticksY.map((v) => (
          <g key={v}>
            <line x1={G.esq} x2={W - G.dir} y1={py(v)} y2={py(v)} className="stroke-black/10 dark:stroke-white/10" strokeWidth="1" />
            <text x={G.esq - 6} y={py(v) + 3.5} textAnchor="end" className="fill-black/45 dark:fill-white/45 tabular-nums" fontSize="10">
              {eixo(v, largo)}
            </text>
          </g>
        ))}
        {ticksX.map((t) => (
          <text key={t} x={px(t)} y={H - 7} textAnchor="middle" className="fill-black/40 dark:fill-white/40 tabular-nums" fontSize="10">
            {new Date(t * 1000).getUTCFullYear()}
          </text>
        ))}
        <path d={caminho((q) => q.e)} fill="none" stroke="var(--c-g)" strokeWidth="1.5" strokeLinejoin="round" />
        <path d={caminho((q) => q.c)} fill="none" className="stroke-black/75 dark:stroke-white/80" strokeWidth="1.5" strokeLinejoin="round" />
        {marcas.map(({ o, x, y }) => (
          <path key={o.n} d={triangulo(x, y, comprou(o))} fill={cor(comprou(o))} className={ANEL} strokeWidth="2" />
        ))}
        {grupos.map((gr) => {
          const x = gr.reduce((s, m) => s + m.x, 0) / gr.length;
          const vende = gr.some((m) => !comprou(m.o));
          let yTopo = Infinity;
          let yBase = -Infinity;
          for (const m of gr) {
            if (m.y < yTopo) yTopo = m.y;
            if (m.y > yBase) yBase = m.y;
          }
          const rotulo = gr.length === 1 ? `${gr[0].o.n}` : `${gr[0].o.n}–${gr.at(-1)!.o.n}`;
          return (
            <text
              key={rotulo}
              x={x}
              y={vende ? yTopo - 11 : yBase + 19}
              textAnchor="middle"
              className="fill-black/80 dark:fill-white/85 tabular-nums"
              fontSize="11"
              fontWeight="600"
            >
              {rotulo}
            </text>
          );
        })}
        {xMira !== null && p && (
          <>
            <line x1={xMira} x2={xMira} y1={G.topo} y2={G.topo + altura} className="stroke-black/30 dark:stroke-white/30" strokeWidth="1" />
            <circle cx={xMira} cy={py(p.c)} r="4" className={`fill-black/75 dark:fill-white/80 ${ANEL}`} strokeWidth="2" />
          </>
        )}
      </svg>
      {xMira !== null && p && (
        <Dica x={xMira} W={W}>
          <p className="text-black/50 dark:text-white/50 tabular-nums">semana de {data(p.t)}</p>
          <p className="mt-0.5">
            <span className="font-semibold tabular-nums">{usd(p.c)}</span> <span className="text-black/50 dark:text-white/50">fechamento</span>
          </p>
          {p.e !== null && (
            <p className="text-black/60 dark:text-white/60 tabular-nums">
              EMA 200: {usd(p.e)} ({pct(p.c / p.e - 1)})
            </p>
          )}
          <p className="text-black/60 dark:text-white/60">
            {(() => {
              const f = faixaDe(p.t);
              return f ? (f.pos === 1 ? "comprado" : "vendido 1x") : "em caixa";
            })()}
          </p>
          {perto.map((o) => (
            <p key={o.n} className="mt-1 flex items-center gap-1.5">
              <Selo o={o} /> {NOME_CURTO[o.tipo]} em {data(o.t)} a {usd(o.preco)}
            </p>
          ))}
          <p className="mt-1 text-black/40 dark:text-white/40">clique para abrir o zoom</p>
        </Dica>
      )}
    </div>
  );
}

// ——— o zoom ———————————————————————————————————————————————————————————————

function Zoom({ q, g }: { q: Quadro; g: Grafico }) {
  const [caixa, W] = useLargura(900);
  const svgRef = useRef<SVGSVGElement>(null);
  const [mira, setMira] = useState<number | null>(null);
  const largo = W >= 600;
  const H = largo ? 340 : 290;
  const G = { esq: largo ? 64 : 46, dir: 12, topo: 36, base: 24 };
  const dias = q.dias;
  const agora = q.id === "agora";
  // No quadro de agora, uma casa a mais à direita: a vela de hoje, aberta, com a ordem que está no livro para ela.
  const casas = dias.length + (agora ? 1 : 0);
  const largura = W - G.esq - G.dir;
  const altura = H - G.topo - G.base;
  const banda = largura / Math.max(1, casas);
  const x0 = (i: number) => G.esq + i * banda;
  const xc = (i: number) => x0(i) + banda / 2;
  const iDe = (t: number) => maisPerto(dias, t);
  const ops = q.ops.map((n) => g.operacoes[n - 1]).filter(Boolean);
  const ordemDeHoje = agora ? (g.agora.parada ?? g.agora.gatilho) : null;

  let y0 = Infinity;
  let y1 = -Infinity;
  const cabe = (v: number | null | undefined) => {
    if (v === null || v === undefined || !(v > 0)) return;
    if (v < y0) y0 = v;
    if (v > y1) y1 = v;
  };
  for (const d of dias) {
    cabe(d.h);
    cabe(d.l);
    cabe(d.ref);
    cabe(d.nivel);
  }
  // O CVDD entra na escala só quando passa perto das velas (até 30% abaixo da menor mínima): perto de um topo ele está
  // 80% abaixo e achataria o quadro. Fora da escala, o recorte o esconde.
  const menorMinima = y0;
  const cvPerto = dias.some((d) => d.cv !== null && d.cv >= menorMinima * 0.7);
  if (cvPerto) for (const d of dias) if (d.cv !== null && d.cv >= menorMinima * 0.7) cabe(d.cv);
  for (const o of ops) {
    cabe(o.preco);
    cabe(o.motivo?.nivel);
    cabe(o.motivo?.fecho);
  }
  for (const z of q.zona) for (const e of z.entradas) cabe(e.preco);
  cabe(ordemDeHoje);
  const folga = (y1 - y0) * 0.07;
  y0 -= folga;
  y1 += folga;
  const py = (v: number) => G.topo + ((y1 - v) / (y1 - y0 || 1)) * altura;

  const aoMover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setMira(Math.min(Math.max(Math.floor((x - G.esq) / banda), 0), casas - 1));
  };

  if (dias.length === 0 || !(y1 > y0)) return null;

  const passo = passoBonito((y1 - y0) / (largo ? 6 : 4));
  const ticksY: number[] = [];
  for (let v = Math.ceil(y0 / passo) * passo; v <= y1; v += passo) ticksY.push(v);
  const meses: number[] = [];
  dias.forEach((d, i) => {
    if (new Date(d.t * 1000).getUTCDate() === 1) meses.push(i);
  });
  const ticksX = largura < 420 && meses.length > 4 ? meses.filter((_, k) => k % 2 === 0) : meses;

  // As faixas de posição, em trechos.
  const faixas: { de: number; ate: number; pos: 1 | -1 }[] = [];
  dias.forEach((d, i) => {
    if (d.pos === 0) return;
    const u = faixas.at(-1);
    if (u && u.pos === d.pos && u.ate === i - 1) u.ate = i;
    else faixas.push({ de: i, ate: i, pos: d.pos });
  });

  // A mínima (ou máxima) que a regra acompanha e o nível que dispara, em degraus de um dia.
  const degraus = (valor: (d: DiaZoom) => number | null) => {
    const out: { procura: "fundo" | "topo"; d: string }[] = [];
    let atual: { procura: "fundo" | "topo"; d: string } | null = null;
    dias.forEach((d, i) => {
      const v = valor(d);
      if (v === null || d.procura === null) {
        atual = null;
        return;
      }
      if (!atual || atual.procura !== d.procura) {
        atual = { procura: d.procura, d: "" };
        out.push(atual);
      }
      atual.d += `${atual.d ? "L" : "M"}${x0(i).toFixed(1)} ${py(v).toFixed(1)}L${(x0(i) + banda).toFixed(1)} ${py(v).toFixed(1)}`;
    });
    return out;
  };
  const refs = degraus((d) => d.ref);
  const niveis = degraus((d) => d.nivel);

  let cvdd = "";
  let iCv = -1;
  if (cvPerto)
    dias.forEach((d, i) => {
      if (d.cv === null) return;
      cvdd += `${iCv < 0 || iCv !== i - 1 ? "M" : "L"}${xc(i).toFixed(1)} ${py(d.cv).toFixed(1)}`;
      iCv = i;
    });

  let ema = "";
  let novo = true;
  dias.forEach((d, i) => {
    if (d.e === null) {
      novo = true;
      return;
    }
    ema += `${novo ? "M" : "L"}${xc(i).toFixed(1)} ${py(d.e).toFixed(1)}`;
    novo = false;
  });

  const corpo = Math.max(1, Math.min(9, banda * 0.62));
  const clipId = `zoom-${q.id}`;
  const dm = mira !== null && mira < dias.length ? dias[mira] : null;
  const naMira = dm ? ops.filter((o) => o.t === dm.t) : [];
  const decididaNaMira = dm ? ops.filter((o) => o.motivo?.fecho != null && o.decidida === dm.t) : [];
  const zonaNaMira = dm ? q.zona.find((z) => z.t === dm.t) : undefined;

  return (
    <div ref={caixa} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-pan-y"
        role="img"
        aria-label={`Velas diárias de ${data(q.de)} a ${data(q.ate)}${ops.length ? `, com ${ops.map((o) => `nº ${o.n} ${NOME_CURTO[o.tipo]} em ${data(o.t)} a ${usd(o.preco)}`).join("; ")}` : ""}. O porquê está escrito abaixo do gráfico.`}
        onPointerMove={aoMover}
        onPointerDown={aoMover}
        onPointerLeave={() => setMira(null)}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={G.esq} y={G.topo} width={largura} height={altura} />
          </clipPath>
        </defs>
        {faixas.map((f) => (
          <rect key={f.de} x={x0(f.de)} y={G.topo} width={(f.ate - f.de + 1) * banda} height={altura} fill={cor(f.pos === 1)} opacity={0.12} />
        ))}
        {ticksY.map((v) => (
          <g key={v}>
            <line x1={G.esq} x2={W - G.dir} y1={py(v)} y2={py(v)} className="stroke-black/10 dark:stroke-white/10" strokeWidth="1" />
            <text x={G.esq - 6} y={py(v) + 3.5} textAnchor="end" className="fill-black/45 dark:fill-white/45 tabular-nums" fontSize="10">
              {eixo(v, largo)}
            </text>
          </g>
        ))}
        {ticksX.map((i) => {
          const d = new Date(dias[i].t * 1000);
          return (
            <text key={i} x={x0(i)} y={H - 7} textAnchor="middle" className="fill-black/40 dark:fill-white/40 tabular-nums" fontSize="10">
              {MESES[d.getUTCMonth()]}/{String(d.getUTCFullYear()).slice(2)}
            </text>
          );
        })}

        {/* As aberturas da busca: a data que a regra espera, e de onde ela foi contada. */}
        {q.aberturas.map((a, k) => {
          const i = iDe(a.t);
          const x = x0(i);
          // O rótulo vai para o lado em que cabe: ~5,8 px por letra no corpo 10.
          const fim = (k === 0 && q.aberturas.length > 1) || x + 150 > W - G.dir;
          const tx = fim ? x - 4 : x + 4;
          return (
            <g key={a.t}>
              <line x1={x} x2={x} y1={G.topo - 4} y2={G.topo + altura} className="stroke-black/40 dark:stroke-white/45" strokeWidth="1" strokeDasharray="3 3" />
              <text x={tx} y={G.topo - 22} textAnchor={fim ? "end" : "start"} className="fill-black/70 dark:fill-white/75" fontSize="10.5" fontWeight="600">
                {a.desde === null ? `a busca do ${a.procura} recomeça` : `abre a busca do ${a.procura}`}
              </text>
              <text x={tx} y={G.topo - 10} textAnchor={fim ? "end" : "start"} className="fill-black/50 dark:fill-white/55 tabular-nums" fontSize="10">
                {a.desde === null
                  ? `no ${a.procura === "fundo" ? "fundo" : "topo"} falso de ${data(a.t)}`
                  : `${a.procura === "fundo" ? "topo" : "fundo"} de ${data(a.desde)} + ${num(a.procura === "fundo" ? g.diasAteFundo : g.diasAteTopo)} d`}
              </text>
            </g>
          );
        })}

        {/* As velas, em cinza: o que importa é onde elas cruzam as linhas da regra. */}
        {dias.map((d, i) => {
          const sobe = d.c >= d.a;
          const yA = py(Math.max(d.a, d.c));
          const yB = py(Math.min(d.a, d.c));
          return (
            <g key={d.t}>
              <line x1={xc(i)} x2={xc(i)} y1={py(d.h)} y2={py(d.l)} className="stroke-black/40 dark:stroke-white/45" strokeWidth="1" />
              <rect
                x={xc(i) - corpo / 2}
                y={yA}
                width={corpo}
                height={Math.max(1, yB - yA)}
                className={sobe ? `${SUPERFICIE} stroke-black/40 dark:stroke-white/45` : "fill-black/40 dark:fill-white/45 stroke-black/40 dark:stroke-white/45"}
                strokeWidth={corpo > 3 ? 1 : 0}
              />
            </g>
          );
        })}

        <path d={ema} fill="none" stroke="var(--c-g)" strokeWidth="1.5" clipPath={`url(#${clipId})`} />
        {cvdd && (
          <>
            <path d={cvdd} fill="none" stroke="var(--c-cv)" strokeWidth="2" strokeLinejoin="round" clipPath={`url(#${clipId})`} />
            <text
              x={xc(iCv) - 4}
              y={py(dias[iCv].cv!) + 14}
              textAnchor="end"
              className={`fill-black/75 dark:fill-white/80 ${ANEL}`}
              strokeWidth="3"
              paintOrder="stroke"
              fontSize="10.5"
              fontWeight="600"
            >
              CVDD
            </text>
          </>
        )}
        {refs.map((s, k) => (
          <path key={`r${k}`} d={s.d} fill="none" stroke={cor(s.procura === "fundo")} strokeWidth="2" strokeLinejoin="round" />
        ))}
        {niveis.map((s, k) => (
          <path key={`n${k}`} d={s.d} fill="none" stroke={cor(s.procura === "fundo")} strokeWidth="1.5" strokeDasharray="5 4" />
        ))}

        {/* Os falsos: o extremo confirmado que um fechamento desfez, tracejado do extremo até a decisão. */}
        {ops
          .filter((o) => o.motivo && (o.tipo === "topo falso" || o.tipo === "fundo falso"))
          .map((o) => (
            <line
              key={`f${o.n}`}
              x1={x0(iDe(o.motivo!.extremo.t))}
              x2={x0(iDe(o.decidida)) + banda}
              y1={py(o.motivo!.nivel)}
              y2={py(o.motivo!.nivel)}
              stroke={cor(comprou(o))}
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
          ))}

        {/* O extremo que a regra achou. */}
        {ops
          .filter((o) => o.motivo && o.tipo !== "topo falso" && o.tipo !== "fundo falso")
          .map((o) => {
            const fundo = comprou(o);
            const x = xc(iDe(o.motivo!.extremo.t));
            const y = py(o.motivo!.extremo.preco);
            return (
              <g key={`x${o.n}`}>
                <circle cx={x} cy={y} r="4" fill={cor(fundo)} className={ANEL} strokeWidth="2" />
                <text x={x} y={fundo ? y + 16 : y - 9} textAnchor="middle" className="fill-black/70 dark:fill-white/75" fontSize="10">
                  {fundo ? "fundo" : "topo"}
                </text>
              </g>
            );
          })}

        {/* A zona dos 364 dias, para comparar: em cinza os gatilhos que reprovaram, em aqua o CVDD, que passou (Emenda 6). */}
        {q.zona.flatMap((z) =>
          z.entradas.map((e) => (
            <path
              key={`z${z.t}${e.gatilho}${e.preco}`}
              d={losango(xc(iDe(z.t)), py(e.preco), e.gatilho === "cvdd" ? 5.5 : 5)}
              className={SUPERFICIE}
              stroke={e.gatilho === "cvdd" ? "var(--c-cv)" : "var(--c-g)"}
              strokeWidth="2"
            />
          )),
        )}

        {/* O fechamento que decidiu, e a ordem. */}
        {ops
          .filter((o) => o.motivo?.fecho != null)
          .map((o) => (
            <circle key={`d${o.n}`} cx={xc(iDe(o.decidida))} cy={py(o.motivo!.fecho!)} r="4.5" className={SUPERFICIE} stroke={cor(comprou(o))} strokeWidth="2" />
          ))}
        {ops.map((o) => {
          const x = xc(iDe(o.t));
          const y = py(o.preco);
          const c = comprou(o);
          return (
            <g key={`o${o.n}`}>
              <path d={triangulo(x, y, c, 7)} fill={cor(c)} className={ANEL} strokeWidth="2" />
              <text x={x} y={c ? y + 21 : y - 12} textAnchor="middle" className="fill-black/85 dark:fill-white/90 tabular-nums" fontSize="11.5" fontWeight="700">
                {o.n}
              </text>
            </g>
          );
        })}

        {/* Hoje: a vela ainda aberta, com a ordem que está no livro para ela. */}
        {agora && ordemDeHoje !== null && (
          <g>
            <rect x={x0(dias.length)} y={G.topo} width={banda} height={altura} className="fill-black/[0.04] dark:fill-white/[0.06]" />
            <line
              x1={x0(dias.length) - banda}
              x2={x0(dias.length) + banda}
              y1={py(ordemDeHoje)}
              y2={py(ordemDeHoje)}
              stroke={cor(g.agora.procura === "fundo")}
              strokeWidth="2"
              strokeDasharray="5 4"
            />
            <text
              x={x0(dias.length) - 4}
              y={py(ordemDeHoje) - 7}
              textAnchor="end"
              className={`fill-black/80 dark:fill-white/85 tabular-nums ${ANEL}`}
              strokeWidth="3"
              paintOrder="stroke"
              fontSize="10.5"
              fontWeight="600"
            >
              {g.agora.parada !== null ? `ordem para hoje: ${g.agora.procura === "fundo" ? "compra" : "venda"} a ${usd(ordemDeHoje)}` : `fechar além de ${usd(ordemDeHoje)}`}
            </text>
          </g>
        )}

        {mira !== null && (
          <line x1={xc(mira)} x2={xc(mira)} y1={G.topo} y2={G.topo + altura} className="stroke-black/30 dark:stroke-white/30" strokeWidth="1" />
        )}
      </svg>
      {mira !== null && (
        <Dica x={xc(mira)} W={W}>
          {dm ? (
            <>
              <p className="text-black/50 dark:text-white/50 tabular-nums">{data(dm.t)}</p>
              <p className="tabular-nums mt-0.5">
                abre {usd(dm.a)} · máx {usd(dm.h)}
                <br />
                mín {usd(dm.l)} · <b>fecha {usd(dm.c)}</b>
              </p>
              {dm.e !== null && <p className="text-black/60 dark:text-white/60 tabular-nums">EMA 200: {usd(dm.e)}</p>}
              {dm.cv !== null && cvPerto && (
                <p className="text-black/60 dark:text-white/60 tabular-nums">
                  CVDD: {usd(dm.cv)} (fechou {pct(dm.c / dm.cv - 1)} dele)
                </p>
              )}
              {dm.ref !== null && dm.procura && (
                <p className="tabular-nums">
                  {dm.procura === "fundo" ? "menor mínima da busca" : "maior máxima da busca"}: {usd(dm.ref)}
                </p>
              )}
              {dm.nivel !== null && dm.procura && (
                <p className="tabular-nums">
                  {dm.procura === "fundo"
                    ? g.naVela
                      ? `compra parada nesta vela: ${usd(dm.nivel)}`
                      : `compra se fechar acima de ${usd(dm.nivel)}`
                    : `vende se fechar abaixo de ${usd(dm.nivel)}`}
                </p>
              )}
              <p className="text-black/60 dark:text-white/60">{dm.pos === 1 ? "comprado" : dm.pos === -1 ? "vendido 1x" : "em caixa"}</p>
              {decididaNaMira.map((o) => (
                <p key={`d${o.n}`} className="mt-1">
                  este fechamento decidiu a nº {o.n}
                </p>
              ))}
              {naMira.map((o) => (
                <p key={o.n} className="mt-1 flex items-center gap-1.5">
                  <Selo o={o} /> {NOME_CURTO[o.tipo]} a {usd(o.preco)}
                </p>
              ))}
              {zonaNaMira?.entradas.map((e) => (
                <p key={`${e.gatilho}${e.preco}`} className="mt-1 text-black/60 dark:text-white/60">
                  zona ({NOME_GATILHO[e.gatilho]}) compraria a {usd(e.preco)}
                </p>
              ))}
            </>
          ) : (
            <>
              <p className="text-black/50 dark:text-white/50">hoje, vela aberta</p>
              {ordemDeHoje !== null && (
                <p className="tabular-nums mt-0.5">
                  {g.agora.parada !== null ? `ordem parada no livro: ${g.agora.procura === "fundo" ? "compra" : "venda"} a ${usd(ordemDeHoje)}` : `decide no fechamento: ${usd(ordemDeHoje)}`}
                </p>
              )}
            </>
          )}
        </Dica>
      )}
    </div>
  );
}

// ——— o porquê ————————————————————————————————————————————————————————————

/** De onde a busca abriu, em uma frase. */
function fraseDaAbertura(o: OperacaoGrafico, g: Grafico): string {
  const a = o.abertura;
  if (!a) return "";
  if (a.desde === null) return `A busca do ${a.procura} recomeçou em ${data(a.t)}, no ${a.procura === "fundo" ? "fundo" : "topo"} falso (sem esperar data).`;
  const dias = a.procura === "fundo" ? g.diasAteFundo : g.diasAteTopo;
  return `A busca do ${a.procura} abriu em ${data(a.t)}: o ${a.procura === "fundo" ? "topo" : "fundo"} de ${data(a.desde)} + ${num(dias)} dias.`;
}

function porque(o: OperacaoGrafico, g: Grafico, ultimoFecho: number): string[] {
  const m = o.motivo;
  const v = o.vendida;
  const frases: string[] = [];
  if (!m) return [`${NOME_CURTO[o.tipo]} em ${data(o.t)} a ${usd(o.preco)}.`];
  const seguinte = o.seguinte;
  if (o.tipo === "compra") {
    frases.push(`Compra em ${data(o.t)} a ${usd(o.preco)}.`);
    frases.push(fraseDaAbertura(o, g));
    frases.push(`A menor mínima desde então foi ${usd(m.extremo.preco)}, em ${data(m.extremo.t)}.`);
    if (m.fecho === null)
      frases.push(
        `A ordem parada fica ${num(g.subida * 100)}% acima dela, em ${usd(m.nivel)} — armada no fechamento de ${data(o.decidida)} — e a vela de ${data(o.t)} chegou lá: a compra saiu a ${usd(o.preco)}, o nível mais ${num(g.escorregada * 100, 1)}% de escorregada.`,
      );
    else
      frases.push(
        `O fechamento de ${data(o.decidida)}, ${usd(m.fecho)}, passou de ${usd(m.nivel)} (a mínima × ${num(1 + g.subida, 1)}): a compra saiu na abertura de ${data(o.t)}, a ${usd(o.preco)}.`,
      );
    if (v && v.ate === o.t) frases.push(`Na mesma ordem fechou a vendida aberta em ${data(v.de)} a ${usd(v.entrada)}: ${pct(v.retorno)}${v.liquidada ? " (liquidada)" : ""}, com o financiamento.`);
    frases.push(
      seguinte
        ? `Ficou comprada até a nº ${seguinte.n}, em ${data(seguinte.t)}, a ${usd(seguinte.preco)}: ${pct(seguinte.preco / o.preco - 1)} de preço.`
        : `Segue comprada: ${pct(ultimoFecho / o.preco - 1)} até o último fechamento.`,
    );
  } else if (o.tipo === "venda") {
    frases.push(`Venda em ${data(o.t)} a ${usd(o.preco)}.`);
    frases.push(fraseDaAbertura(o, g));
    const porQueda = m.extremo.preco * (1 - g.queda);
    frases.push(
      `A maior máxima desde então foi ${usd(m.extremo.preco)}, em ${data(m.extremo.t)}. A venda é o primeiro fechamento abaixo de ${usd(porQueda)} (${num(g.queda * 100)}% abaixo dela) ou da EMA 200${Number.isFinite(m.ema) ? `, que estava em ${usd(m.ema)}` : ""}.`,
    );
    if (m.fecho !== null)
      frases.push(
        m.regra === "queda"
          ? `O fechamento de ${data(o.decidida)} foi ${usd(m.fecho)}: ${pct(m.fecho / m.extremo.preco - 1)} da máxima${Number.isFinite(m.ema) ? (m.fecho < m.ema ? ", e também abaixo da EMA" : ", ainda acima da EMA") : ""}.`
          : `O fechamento de ${data(o.decidida)} foi ${usd(m.fecho)}: abaixo da EMA 200 antes de cair ${num(g.queda * 100)}% — estava ${pct(m.fecho / m.extremo.preco - 1)} da máxima.`,
      );
    frases.push(`Vende na abertura de ${data(o.t)}, a ${usd(o.preco)}${v && v.de === o.t ? ", e abre a vendida 1x no mesmo preço" : ""}.`);
    if (v && v.de === o.t)
      frases.push(
        v.ate === null
          ? `A vendida segue aberta: ${pct(v.retorno)} até o último fechamento, com o financiamento.`
          : `A vendida ficou aberta até a nº ${seguinte?.n ?? "seguinte"}, em ${data(v.ate)}: ${pct(v.retorno)}${v.liquidada ? " (liquidada)" : ""}, com o financiamento.`,
      );
  } else if (o.tipo === "topo falso") {
    frases.push(`Recompra em ${data(o.t)} a ${usd(o.preco)}.`);
    frases.push(
      `Depois da venda, o fechamento de ${data(o.decidida)} (${m.fecho !== null ? usd(m.fecho) : "—"}) passou acima do topo confirmado de ${usd(m.extremo.preco)}, de ${data(m.extremo.t)}: o topo era falso.`,
    );
    frases.push(`Recompra na abertura de ${data(o.t)}${v && v.ate === o.t ? `, fecha a vendida (${pct(v.retorno)})` : ""}, e a busca do topo recomeça daí, sem esperar data.`);
    if (seguinte) frases.push(`Ficou comprada até a nº ${seguinte.n}, em ${data(seguinte.t)}: ${pct(seguinte.preco / o.preco - 1)} de preço.`);
  } else {
    frases.push(`Venda em ${data(o.t)} a ${usd(o.preco)}.`);
    frases.push(
      `Comprada, o fechamento de ${data(o.decidida)} (${m.fecho !== null ? usd(m.fecho) : "—"}) perdeu o fundo confirmado de ${usd(m.extremo.preco)}, de ${data(m.extremo.t)}: o fundo era falso.`,
    );
    frases.push(`Vende na abertura de ${data(o.t)}${v && v.de === o.t ? " e abre a vendida" : ""}, e a busca do fundo recomeça daí, sem esperar data.`);
  }
  return frases.filter(Boolean);
}

function TextoDeAgora({ g }: { g: Grafico }) {
  const a = g.agora;
  const fundo = a.procura === "fundo";
  const ordem = a.parada ?? a.gatilho;
  return (
    <div className="text-sm flex flex-col gap-1.5">
      <p>
        <b>A regra está procurando o {a.procura}.</b>{" "}
        {a.abre > a.ultimoDia
          ? `A busca abre em ${data(a.abre)}.`
          : `A busca abriu em ${data(a.abre)}: o ${fundo ? "topo" : "fundo"} confirmado + ${num(fundo ? g.diasAteFundo : g.diasAteTopo)} dias.`}{" "}
        {a.candidato && `A ${fundo ? "menor mínima" : "maior máxima"} desde então: ${usd(a.candidato.preco)}, em ${data(a.candidato.t)}.`}
      </p>
      {ordem !== null && (
        <p>
          {a.parada !== null
            ? `A ordem parada de ${fundo ? "compra" : "venda"} está no livro para a vela de hoje a ${usd(a.parada)} — a ${fundo ? "mínima" : "máxima"} × ${num(fundo ? 1 + g.subida : 1 - g.queda, 1)}. Se o preço chegar lá dentro da vela, ela executa${fundo ? " e fecha a vendida" : ""}; se a vela fizer ${fundo ? "mínima nova" : "máxima nova"}, o nível ${fundo ? "baixa" : "sobe"} no fechamento.`
            : `${fundo ? "Compra" : "Vende"} no fechamento ${fundo ? "acima" : "abaixo"} de ${usd(ordem)}, na abertura seguinte.`}{" "}
          {`Do último fechamento (${usd(a.ultimoFecho)}) até a ordem: ${pct(ordem / a.ultimoFecho - 1)}.`}
        </p>
      )}
      {a.vendida && (
        <p>
          Vendido 1x desde {data(a.vendida.de)}, a {usd(a.vendida.entrada)}: {pct(1 - a.ultimoFecho / a.vendida.entrada)} de preço a favor no último fechamento.
        </p>
      )}
      <p className="text-xs text-black/55 dark:text-white/55">
        Os losangos são onde a zona dos 364 dias teria comprado, para comparar com a ordem parada: em cinza o medo, a queda de 10%, a EMA 200,
        o volume e o percentil, que reprovaram na medição; em aqua a limitada no CVDD + 10%, a única que passou.
      </p>
    </div>
  );
}

function rotuloDoQuadro(q: Quadro, g: Grafico): string {
  if (q.id === "agora") return `agora · busca do ${g.agora.procura}`;
  const ops = q.ops.map((n) => g.operacoes[n - 1]);
  const nums = ops.length > 1 ? `nº ${ops[0].n}–${ops.at(-1)!.n}` : `nº ${ops[0].n}`;
  const d = new Date(ops[0].t * 1000);
  return `${nums} · ${ops.map((o) => NOME_CURTO[o.tipo]).join(", ")} · ${MESES[d.getUTCMonth()]}/${d.getUTCFullYear()}`;
}

function Legenda({ g }: { g: Grafico }) {
  const item = "flex items-center gap-1.5";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-black/60 dark:text-white/60">
      <span className={item}>
        <svg width="14" height="14" aria-hidden>
          <path d={triangulo(7, 7.5, true, 6)} fill="var(--c-c)" />
        </svg>
        compra
      </span>
      <span className={item}>
        <svg width="14" height="14" aria-hidden>
          <path d={triangulo(7, 6.5, false, 6)} fill="var(--c-v)" />
        </svg>
        venda
      </span>
      <span className={item}>
        <span className="inline-block w-4 h-3 rounded-sm" style={{ background: "var(--c-c)", opacity: 0.2 }} />
        comprado
      </span>
      <span className={item}>
        <span className="inline-block w-4 h-3 rounded-sm" style={{ background: "var(--c-v)", opacity: 0.2 }} />
        vendido 1x
      </span>
      <span className={item}>
        <svg width="18" height="10" aria-hidden>
          <line x1="0" x2="18" y1="5" y2="5" stroke="var(--c-c)" strokeWidth="2" />
        </svg>
        menor mínima (busca do fundo)
      </span>
      <span className={item}>
        <svg width="18" height="10" aria-hidden>
          <line x1="0" x2="18" y1="5" y2="5" stroke="var(--c-v)" strokeWidth="2" />
        </svg>
        maior máxima (busca do topo)
      </span>
      <span className={item}>
        <svg width="18" height="10" aria-hidden>
          <line x1="0" x2="18" y1="5" y2="5" className="stroke-black/60 dark:stroke-white/60" strokeWidth="1.5" strokeDasharray="5 4" />
        </svg>
        nível que dispara a ordem {g.naVela ? "(a compra é parada, dentro da vela)" : ""}
      </span>
      <span className={item}>
        <svg width="12" height="12" aria-hidden>
          <circle cx="6" cy="6" r="4" fill="none" className="stroke-black/60 dark:stroke-white/60" strokeWidth="2" />
        </svg>
        fechamento que decidiu
      </span>
      <span className={item}>
        <svg width="18" height="10" aria-hidden>
          <line x1="0" x2="18" y1="5" y2="5" stroke="var(--c-g)" strokeWidth="1.5" />
        </svg>
        EMA 200
      </span>
      <span className={item}>
        <svg width="18" height="10" aria-hidden>
          <line x1="0" x2="18" y1="5" y2="5" stroke="var(--c-cv)" strokeWidth="2" />
        </svg>
        CVDD (perto dos fundos)
      </span>
      <span className={item}>
        <svg width="12" height="12" aria-hidden>
          <path d={losango(6, 6, 4.5)} fill="none" stroke="var(--c-g)" strokeWidth="2" />
        </svg>
        zona dos 364 dias (reprovada)
      </span>
      <span className={item}>
        <svg width="12" height="12" aria-hidden>
          <path d={losango(6, 6, 4.5)} fill="none" stroke="var(--c-cv)" strokeWidth="2" />
        </svg>
        zona pelo CVDD (passou)
      </span>
    </div>
  );
}

export default function GraficoCiclo({ g }: { g: Grafico }) {
  const [selId, setSelId] = useState(g.quadros.at(-1)?.id ?? "");
  const sel = g.quadros.find((q) => q.id === selId) ?? g.quadros.at(-1) ?? null;
  const zoomRef = useRef<HTMLDivElement>(null);
  const escolher = (id: string) => {
    setSelId(id);
    zoomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  if (g.geral.length === 0) return null;

  return (
    <div className={`${TEMA} flex flex-col gap-3`}>
      <div>
        <h3 className="font-semibold text-sm">Onde comprou, onde vendeu, e por quê</h3>
        <p className="text-xs text-black/55 dark:text-white/55 mt-1 max-w-3xl">
          O BTC desde 2013 em escala log, com o tempo comprado em azul e o vendido 1x em laranja. Cada triângulo é uma ordem que a regra executou,
          numerada. Clique num número — ou num dos botões — para ver a operação de perto, vela a vela: onde a busca abriu, a mínima (ou máxima)
          que a regra acompanhava, o nível que disparava a ordem e onde ela saiu. O porquê vem escrito embaixo, com as contas.
        </p>
      </div>
      <Mapa g={g} sel={sel} aoEscolher={escolher} />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Escolha a operação">
        {g.quadros.map((q) => (
          <button
            key={q.id}
            type="button"
            onClick={() => setSelId(q.id)}
            aria-pressed={sel?.id === q.id}
            className={`rounded-full border px-2.5 py-1 text-xs tabular-nums transition-colors ${
              sel?.id === q.id
                ? "border-black/60 dark:border-white/70 bg-black/[0.06] dark:bg-white/[0.1] font-semibold"
                : "border-black/15 dark:border-white/20 text-black/65 dark:text-white/65 hover:border-black/40 dark:hover:border-white/45"
            }`}
          >
            {rotuloDoQuadro(q, g)}
          </button>
        ))}
      </div>
      {sel && (
        <div ref={zoomRef} id={sel.id} className="rounded-lg border border-black/10 dark:border-white/10 p-3 flex flex-col gap-3 scroll-mt-20">
          <Legenda g={g} />
          <Zoom key={sel.id} q={sel} g={g} />
          {sel.id === "agora" ? (
            <TextoDeAgora g={g} />
          ) : (
            <ol className="flex flex-col gap-2.5 text-sm">
              {sel.ops.map((n) => {
                const o = g.operacoes[n - 1];
                const [titulo, ...resto] = porque(o, g, g.agora.ultimoFecho);
                return (
                  <li key={n}>
                    <Selo o={o} /> <b>{titulo}</b> {resto.join(" ")}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
