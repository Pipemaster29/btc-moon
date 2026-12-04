"use client";

/**
 * O preço do BTC contra o CVDD, desde 2011, e a regra que compra perto dele.
 * Pedido de 04/12, sobre um post: "o Bitcoin nunca fechou uma hora abaixo do
 * CVDD [...] coloque isso no algoritmo das datas também".
 *
 * O CVDD é calculado aqui (`lib/sinaisDoFundo.ts`) com o CDD dos arquivos
 * públicos da Blockchair, sem chave, e bate com o do post: US$ 49.126 contra
 * 49.120 em 02/12/2026, 15.086 contra 15.100 em 11/2022.
 *
 * Cores: o preço em tinta neutra, o CVDD no aqua (slot 3, #1baf7a / #199e70) e
 * a faixa entre os dois no mesmo aqua a 12%. O aqua fica a 2,74:1 da superfície
 * clara (o validador avisa): por isso o CVDD tem rótulo na ponta, legenda e
 * tooltip. Os pontos das capitulações são neutros, com o número ao lado.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { LeituraDaCapitulacao } from "@/lib/sinaisDoFundo";
import type { ZonaAgora } from "@/lib/cicloBtc";

const TEMA = "[--c-cv:#1baf7a] dark:[--c-cv:#199e70]";
const ANEL = "stroke-zinc-50 dark:stroke-black";

export interface DadosCvdd {
  /** Uma semana por ponto: o fechamento e o CVDD daquele dia (DÓLARES). */
  serie: { t: number; c: number; v: number }[];
  capitulacoes: LeituraDaCapitulacao[];
  /** O último dia fechado. `volume` é o múltiplo da média de 30 dias. */
  hoje: { t: number; fecho: number; cvdd: number; volume: number | null } | null;
  /** O último dia com CDD lido, e quantos vieram ao vivo por cima do arquivo. */
  ate: number;
  aoVivo: number;
  /** A regra com a compra antecipada pelo CVDD (`ZONA_CVDD`). */
  regra: {
    margem: number;
    entradas: { t: number; preco: number }[];
    agora: ZonaAgora | null;
    aVista: number;
    comVendida: number;
  } | null;
}

/** O que `npm run medir-ciclo` gravou da Emenda 6 (`zona.sinais` de `data/ciclo-medicao.json`). */
export interface SinaisMedidos {
  abaixoDoCvdd: { fechos: number; minimas: number; dias: number };
  grade: {
    variacoes: number;
    porFamilia: { familia: string; variacoes: number; passam: number; comPlato: number }[];
  };
}

const usd = (v: number) => `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 })}`;
const usdCurto = (v: number) => (v >= 1e6 ? `US$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : usd(v));
const data = (t: number) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const vezes = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`;

function eixo(v: number): string {
  if (v >= 1e3) return `${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
}

function Grafico({ d }: { d: DadosCvdd }) {
  const caixa = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(900);
  const [mira, setMira] = useState<number | null>(null);
  useEffect(() => {
    const el = caixa.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const largo = W >= 600;
  const H = largo ? 320 : 250;
  const G = { esq: largo ? 68 : 44, dir: largo ? 52 : 40, topo: 16, base: 24 };
  const s = d.serie;
  const t0 = s[0]?.t ?? 0;
  const t1 = s.at(-1)?.t ?? 0;
  // Laço e não `Math.min(...)`: a armadilha nº 9.
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of s)
    for (const v of [p.c, p.v])
      if (v > 0) {
        if (v < y0) y0 = v;
        if (v > y1) y1 = v;
      }
  const largura = W - G.esq - G.dir;
  const altura = H - G.topo - G.base;
  const lo = Math.log10(y0) - 0.15;
  const hi = Math.log10(y1) + 0.12;
  const px = useCallback((t: number) => G.esq + (t1 > t0 ? ((t - t0) / (t1 - t0)) * largura : 0), [G.esq, t0, t1, largura]);
  const py = useCallback((v: number) => G.topo + ((hi - Math.log10(v)) / (hi - lo || 1)) * altura, [G.topo, hi, lo, altura]);
  if (!(t1 > t0) || !(y1 > y0)) return null;

  const linha = (f: (p: (typeof s)[number]) => number) => s.map((p, i) => `${i ? "L" : "M"}${px(p.t).toFixed(1)} ${py(f(p)).toFixed(1)}`).join("");
  const faixa = `${linha((p) => p.c)}${[...s].reverse().map((p) => `L${px(p.t).toFixed(1)} ${py(p.v).toFixed(1)}`).join("")}Z`;
  const ticksY: number[] = [];
  for (let e = Math.ceil(lo); e <= Math.floor(hi); e++) ticksY.push(10 ** e);
  const passo = largura < 420 ? 4 : 2;
  const ticksX: number[] = [];
  for (let a = new Date(t0 * 1000).getUTCFullYear() + 1; ; a += passo) {
    const t = Date.UTC(a, 0, 1) / 1000;
    if (t > t1) break;
    ticksX.push(t);
  }
  const pontos = d.capitulacoes.filter((c) => c.fecho && c.fecho.t >= t0);
  const ultimaCap = pontos.at(-1);
  // O rótulo vai embaixo do ponto, a não ser que encoste no eixo ou no rótulo anterior (no celular, 2018 e 2020
  // ficam a 30 px um do outro): aí vai em cima.
  const acima: boolean[] = [];
  pontos.forEach((c, k) => {
    const x = px(c.fecho!.t);
    const y = py(c.fecho!.preco);
    const ant = k > 0 ? px(pontos[k - 1].fecho!.t) : -Infinity;
    acima.push(y + 34 > H - G.base || (x - ant < 52 && !acima[k - 1]));
  });

  const aoMover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const t = t0 + ((x - G.esq) / largura) * (t1 - t0);
    let lo2 = 0;
    let hi2 = s.length - 1;
    while (hi2 - lo2 > 1) {
      const m = (lo2 + hi2) >> 1;
      if (s[m].t <= t) lo2 = m;
      else hi2 = m;
    }
    setMira(Math.abs(s[lo2].t - t) <= Math.abs(s[hi2].t - t) ? lo2 : hi2);
  };
  const p = mira !== null ? s[mira] : null;
  const xm = p ? px(p.t) : null;

  return (
    <div ref={caixa} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-pan-y"
        role="img"
        aria-label={`O fechamento do BTC e o CVDD desde ${data(t0)}, em escala log. A menor distância de cada capitulação: ${pontos.map((c) => `${c.nome} ${pct(c.fecho!.dist)}`).join(", ")}.`}
        onPointerMove={aoMover}
        onPointerDown={aoMover}
        onPointerLeave={() => setMira(null)}
      >
        {ticksY.map((v) => (
          <g key={v}>
            <line x1={G.esq} x2={W - G.dir} y1={py(v)} y2={py(v)} className="stroke-black/10 dark:stroke-white/10" strokeWidth="1" />
            <text x={G.esq - 6} y={py(v) + 3.5} textAnchor="end" className="fill-black/45 dark:fill-white/45 tabular-nums" fontSize="10">
              {largo ? "US$ " : ""}
              {eixo(v)}
            </text>
          </g>
        ))}
        {ticksX.map((t) => (
          <text key={t} x={px(t)} y={H - 7} textAnchor="middle" className="fill-black/40 dark:fill-white/40 tabular-nums" fontSize="10">
            {new Date(t * 1000).getUTCFullYear()}
          </text>
        ))}
        <path d={faixa} fill="var(--c-cv)" opacity={0.12} />
        <path d={linha((q) => q.v)} fill="none" stroke="var(--c-cv)" strokeWidth="2" strokeLinejoin="round" />
        <path d={linha((q) => q.c)} fill="none" className="stroke-black/75 dark:stroke-white/80" strokeWidth="1.25" strokeLinejoin="round" />
        <text x={px(t1) + 6} y={py(s.at(-1)!.v) + 4} className="fill-black/70 dark:fill-white/75" fontSize="11" fontWeight="600">
          CVDD
        </text>
        {pontos.map((c, k) => {
          const x = px(c.fecho!.t);
          const y = py(c.fecho!.preco);
          const destaque = c === ultimaCap;
          const rotulo = pct(c.fecho!.dist);
          const ladoEsq = x > W - G.dir - 40;
          const cima = acima[k];
          // A linha-guia e o texto: 16 px para o lado escolhido; a base do texto fica 13 px além da ponta da guia.
          const yGuia = cima ? y - 16 : y + 16;
          const yTexto = cima ? y - 21 : y + 30;
          return (
            <g key={c.nome}>
              <line x1={x} x2={x} y1={y} y2={yGuia} className="stroke-black/40 dark:stroke-white/45" strokeWidth="1" />
              <circle cx={x} cy={y} r="4.5" className={`fill-black/85 dark:fill-white/90 ${ANEL}`} strokeWidth="2" />
              {destaque && (
                <rect x={ladoEsq ? x - 54 : x - 26} y={yTexto - 13} width="52" height="17" rx="4" fill="var(--c-cv)" opacity={0.22} />
              )}
              <text
                x={ladoEsq ? x - 28 : x}
                y={yTexto}
                textAnchor="middle"
                className={`fill-black/85 dark:fill-white/90 tabular-nums ${ANEL}`}
                strokeWidth="3"
                paintOrder="stroke"
                fontSize="11"
                fontWeight="700"
              >
                {rotulo}
              </text>
            </g>
          );
        })}
        {xm !== null && p && (
          <>
            <line x1={xm} x2={xm} y1={G.topo} y2={G.topo + altura} className="stroke-black/30 dark:stroke-white/30" strokeWidth="1" />
            <circle cx={xm} cy={py(p.v)} r="4" fill="var(--c-cv)" className={ANEL} strokeWidth="2" />
            <circle cx={xm} cy={py(p.c)} r="4" className={`fill-black/75 dark:fill-white/80 ${ANEL}`} strokeWidth="2" />
          </>
        )}
      </svg>
      {xm !== null && p && (
        <div
          className="pointer-events-none absolute top-1 whitespace-nowrap rounded-lg border border-black/10 dark:border-white/15 bg-zinc-50/95 dark:bg-black/95 px-3 py-2 text-xs shadow-sm"
          style={{ left: `${(xm / W) * 100}%`, transform: xm > W / 2 ? "translateX(-106%)" : "translateX(6%)" }}
        >
          <p className="text-black/50 dark:text-white/50 tabular-nums">semana de {data(p.t)}</p>
          <p className="tabular-nums mt-0.5">
            fechamento <b>{usd(p.c)}</b>
          </p>
          <p className="tabular-nums">CVDD {usd(p.v)}</p>
          <p className="tabular-nums text-black/60 dark:text-white/60">o preço {pct(p.c / p.v - 1)} acima</p>
        </div>
      )}
    </div>
  );
}

export default function CvddPanel({ d, publicada, sinais }: { d: DadosCvdd; publicada: { aVista: number; comVendida: number }; sinais: SinaisMedidos | null }) {
  const h = d.hoje;
  const r = d.regra;
  const fam = (f: string) => sinais?.grade.porFamilia.find((x) => x.familia === f);
  const c2015 = d.capitulacoes.find((c) => c.nome === "jan/2015");
  const c2018 = d.capitulacoes.find((c) => c.nome === "dez/2018");
  const c2022 = d.capitulacoes.find((c) => c.nome === "nov/2022");
  const ordemCvdd = r?.agora?.ordens.find((o) => o.gatilho === "cvdd");
  // Os fundos de ciclo de 2015 em diante: em 2011 a lei de potência tem um ano e pouco de dado.
  const ps = d.capitulacoes.filter((c) => c.fundoDoCiclo && c.centro >= Date.UTC(2014, 0, 1) / 1000 && c.percentil).map((c) => Math.round(c.percentil!.p * 100));
  const faixaPercentil = ps.length ? `${Math.min(...ps)} a ${Math.max(...ps)}` : null;
  return (
    <div className={`${TEMA} flex flex-col gap-3`}>
      <div>
        <h3 className="font-semibold text-sm">O piso do CVDD: os fundos chegam perto dele, e a regra pode comprar lá</h3>
        <p className="text-xs text-black/55 dark:text-white/55 mt-1 max-w-3xl">
          O CVDD soma cada bitcoin que já se moveu, pesado pelos dias que ficou parado e pelo preço do dia, e divide pela idade do mercado × 6
          milhões. Sobe devagar e nunca volta. Calculado aqui com os arquivos públicos da Blockchair, sem chave — e bate com o do post: US$ 49.126
          contra 49.120 em 02/12/2026, 15.086 contra 15.100 em 11/2022. Em {sinais ? `${sinais.abaixoDoCvdd.dias.toLocaleString("pt-BR")}` : "todos os"} dias
          da Bitstamp, o fechamento diário ficou abaixo dele {sinais ? `${sinais.abaixoDoCvdd.fechos} vezes` : "nenhuma vez"}; a mínima furou{" "}
          {sinais ? `${sinais.abaixoDoCvdd.minimas} vezes` : "duas vezes"}, em 01/2015 e 03/2020.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-black/60 dark:text-white/60">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 rounded bg-black/75 dark:bg-white/80" />
          fechamento (Bitstamp)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 rounded" style={{ background: "var(--c-cv)" }} />
          CVDD
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-black/85 dark:bg-white/90" />o fechamento mais perto, em cada capitulação
        </span>
        <span className="text-black/35 dark:text-white/35">escala log · CVDD até {data(d.ate)}</span>
      </div>
      <Grafico d={d} />

      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm whitespace-nowrap">
          <thead>
            <tr className="text-left text-xs text-black/45 dark:text-white/45">
              <th className="py-1.5 pr-3 font-normal">capitulação</th>
              <th className="py-1.5 pr-3 font-normal text-right">fechamento mais perto do CVDD</th>
              <th className="py-1.5 pr-3 font-normal text-right">mínima mais perto</th>
              <th className="py-1.5 pr-3 font-normal text-right">CVDD</th>
              <th className="py-1.5 font-normal text-right">maior volume (× 30 dias)</th>
            </tr>
          </thead>
          <tbody>
            {d.capitulacoes.map((c) => (
              <tr key={c.nome} className="border-t border-black/5 dark:border-white/10">
                <td className="py-1.5 pr-3">
                  {c.nome}
                  {!c.fundoDoCiclo && <span className="text-black/45 dark:text-white/45"> (não é fundo de ciclo)</span>}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{c.fecho ? `${pct(c.fecho.dist)} em ${data(c.fecho.t)}` : "—"}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{c.minima ? `${pct(c.minima.dist)} em ${data(c.minima.t)}` : "—"}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{c.fecho ? usd(c.fecho.cvdd) : "—"}</td>
                <td className="py-1.5 text-right tabular-nums">{c.volume ? `${vezes(c.volume.multiplo)} em ${data(c.volume.t)}` : "sem leitura"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-black/50 dark:text-white/50 -mt-1">
        Em fechamento DIÁRIO da Bitstamp, de 45 dias antes a 15 depois de cada fundo; o post usa o fechamento de cada hora, que chega mais perto (2,0%
        em 03/2020, 4,5% agora), e a Mt.Gox em 2011. O volume é só da Bitstamp, uma das cinco corretoras do post e a única com o dia inteiro desde 2011;
        em 01/2015 ela ficou fora do ar cinco dias (o hack), e os dias do fundo, logo depois, ficam sem a média de 30 dias — o 4,3x é da véspera
        do hack.
      </p>

      {r && (
        <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-4 text-sm flex flex-col gap-2">
          <p className="text-[10px] tracking-widest uppercase text-black/45 dark:text-white/45">No algoritmo das datas: comprar perto do CVDD</p>
          <p>
            Dentro da zona dos 364 dias, uma <b>ordem limitada no CVDD da véspera + {Math.round(r.margem * 100)}%</b> compra tudo (e fecha a vendida) e
            segura até a regra publicada confirmar o fundo. Foi a única entrada da zona que passou no critério escrito antes de medir (Emenda 6):
            não perde da publicada em nenhum dos três fundos fechados, ganha nos três, e os vizinhos (3% e 5%) também passam.
          </p>
          <ul className="flex flex-col gap-1 pl-4 list-disc">
            {r.entradas.map((e) => {
              const cap = [c2015, c2018, c2022].find((c) => c && Math.abs(c.centro - e.t) < 60 * 86_400);
              return (
                <li key={e.t} className="tabular-nums">
                  comprou em {data(e.t)} a {usd(e.preco)}
                  {cap?.minima ? ` — o fundo foi ${usd(cap.minima.preco)} em ${data(cap.minima.t)}` : ""}
                </li>
              );
            })}
          </ul>
          <p>
            A carteira de US$ 10 mil desde 2013 com essa compra: <b>{usdCurto(r.aVista)}</b> à vista e <b>{usdCurto(r.comVendida)}</b> com a vendida,
            contra {usdCurto(publicada.aVista)} e {usdCurto(publicada.comVendida)} da publicada.
          </p>
          <p>
            {r.agora?.entrada ? (
              <>
                <b>
                  Agora: comprou em {data(r.agora.entrada.t)} a {usd(r.agora.entrada.preco)}
                </b>
                {h ? `, e o último fechamento (${usd(h.fecho)}) está ${pct(h.fecho / r.agora.entrada.preco - 1)} dela.` : "."} A publicada ainda espera
                a compra parada; a diferença entre as duas só se fecha quando a publicada comprar.
              </>
            ) : ordemCvdd?.nivel ? (
              <>
                <b>Agora: ordem limitada a {usd(ordemCvdd.nivel)}</b> para a vela de hoje (o CVDD de ontem × {(1 + r.margem).toLocaleString("pt-BR")}).
              </>
            ) : r.agora?.aberta === false ? (
              <>A zona abre em {data(r.agora.abre)}: até lá, nenhuma ordem.</>
            ) : (
              <>Sem ordem agora: a busca do fundo não está aberta.</>
            )}
          </p>
          <p className="text-xs text-black/55 dark:text-white/55">
            Por que isso ainda não prova muito: em 2018 e 2022 ela comprou no primeiro dia da zona, porque o preço já estava a menos de 10% do CVDD
            quando a data chegou — o ganho ali é da data, como o de todos os gatilhos medidos antes. O mérito próprio dela é 2015, quando esperou até o
            dia do fundo, e agora, quando esperou os US$ 54 mil enquanto o medo comprou a 68. E o CVDD foi calibrado pelo autor olhando os fundos que
            já tinham acontecido (os 6 milhões são a escala que faz o gráfico encostar neles): 2015 e 2018 estão dentro da amostra dele. São três
            fundos e uma regra só; o juiz é o próximo.
          </p>
        </div>
      )}

      <div className="text-xs text-black/55 dark:text-white/55 flex flex-col gap-1 max-w-3xl">
        <p>
          <b>O volume e o percentil, os outros dois do post, reprovaram.</b> O volume de 5 vezes a média não comprou em nenhum fundo dentro da zona:
          em 2018 e 2022 o pico da Bitstamp veio {c2018?.volume ? `em ${data(c2018.volume.t)}` : "antes"} e{" "}
          {c2022?.volume ? `em ${data(c2022.volume.t)}` : "antes"}, antes de a data chegar, com o preço ainda longe do fundo — o post diz o mesmo
          (o pânico de volume veio antes do fundo nos dois); na grade, {fam("volume")?.passam ?? "—"} de {fam("volume")?.variacoes ?? "—"} variações
          passam, por +0,7% num fundo só. O modelo de percentil do post é próprio (âncora pelos fundos de cada ciclo e faixas que encolhem, com
          parâmetros ajustados sobre toda a história); a versão que se reproduz sem ele — a lei de potência ajustada só com o passado — põe os
          fundos nos percentis {faixaPercentil ?? "do meio"},
          não no 1, e não comprou nunca ({fam("percentil")?.passam ?? 0} de {fam("percentil")?.variacoes ?? "—"}). Sem ele, “os três no mesmo dia”
          também não se testa: {fam("os três juntos")?.passam ?? 0} de {fam("os três juntos")?.variacoes ?? "—"}.
          {h?.volume != null ? ` O volume de ${data(h.t)} foi ${vezes(h.volume)} a média de 30 dias.` : ""}
        </p>
      </div>
    </div>
  );
}
