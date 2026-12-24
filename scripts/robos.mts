/**
 * Roda os robôs ao vivo (`lib/robos.ts`) e grava `data/robos.json`.
 *
 * Roda a cada retrato do workflow, mas só faz trabalho quando há o que fazer:
 *
 *   - VELA NOVA: para cada posição aberta, as velas de 1 h fechadas desde a
 *     última percorrida e o financiamento do intervalo. Stop, rastro, prazo e
 *     liquidação disparam DENTRO do caminho, na hora em que aconteceram, mesmo
 *     que o workflow tenha ficado horas sem rodar — ordem parada não pisca.
 *   - DIA NOVO (UTC): o ranking da praça inteira (uma vela diária por moeda,
 *     ~530 requisições de peso 1), as saídas por posto e a seleção de cada
 *     robô, abertas e fechadas no preço DE AGORA. A medição entra na abertura
 *     da meia-noite pagando o atraso medido (`CUSTO_ATRASO`); aqui o atraso é
 *     de verdade. E cada entrada nova lê o LIVRO DE OFERTAS da moeda, para o
 *     custo que o modelo cobra ficar ao lado do que a Binance cobraria.
 *
 * O que NÃO acontece: abrir no passado. Um dia inteiro sem retrato vira "dia
 * perdido" e a seleção dele não é feita depois — escolher hoje o que valia
 * ontem seria escolher sabendo o que veio depois.
 *
 * "Não consegui" não vira "não achei" (armadilha nº 2): sem a lista de
 * símbolos ou sem preço, a rodada não grava nada; sem as velas de uma moeda, as
 * posições dela esperam a próxima rodada intactas; com menos de 90% da praça no
 * ranking, a seleção do dia espera a próxima rodada.
 *
 * Rode com: npm run robos
 */

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { comLimite } from "../lib/limite";
import {
  CAPITAL_ROBO,
  DIA,
  HORA,
  JANELA_VOLATILIDADE_DIAS,
  REGRAS_PADRAO,
  ROBOS,
  TAXA,
  casarComPerpetuos,
  decidir,
  desvioDiario,
  fechar,
  lerRegrasDaCorretora,
  marcar,
  novoEstado,
  percorrer,
  proximaVela,
  type ArquivoRobos,
  type Cobranca,
  type DegrausDaCorretora,
  type EstadoRobo,
  type LinhaRanking,
  type PosicaoRobo,
  type SimboloDaCorretora,
  type TradeRobo,
  type VelaRobo,
  velaDaEntrada,
} from "../lib/robos";
import { escapeMarkdown, sendTelegram, telegramFromEnv } from "../lib/telegram";

const BASE = "https://www.binance.com";
const ARQUIVO = "data/robos.json";
const agora = Date.now();

async function pegar<T>(caminho: string, tentativas = 3): Promise<T | null> {
  return comLimite("binance-robos", 16, async () => {
    for (let k = 1; k <= tentativas; k++) {
      try {
        const res = await fetch(`${BASE}${caminho}`, { signal: AbortSignal.timeout(20_000) });
        // 418/429: a Binance pediu para parar. Insistir alonga o banimento e
        // derruba o resto do workflow junto — devolve nulo e a rodada segue.
        if (res.status === 418 || res.status === 429) return null;
        if (res.ok) return (await res.json()) as T;
      } catch {
        // tenta de novo
      }
      await new Promise((r) => setTimeout(r, 500 * k));
    }
    return null;
  });
}

// ------------------------------------------------------------------ o estado

/**
 * ARQUIVO AUSENTE É COMEÇO; ARQUIVO ILEGÍVEL É PARADA. Tratar os dois como
 * "não há estado" faria um JSON truncado recomeçar os três robôs do zero e o
 * `dados.sh gravar` empurrar o recomeço por cima do histórico na branch — a
 * mesma perda silenciosa que o freio de linhas do histórico existe para barrar.
 */
let anterior: ArquivoRobos | null = null;
try {
  anterior = JSON.parse(await readFile(ARQUIVO, "utf8")) as ArquivoRobos;
  if (!Array.isArray(anterior?.robos)) throw new Error("sem a lista de robôs");
} catch (erro) {
  if ((erro as NodeJS.ErrnoException).code !== "ENOENT") {
    console.error(`robôs: ${ARQUIVO} existe e não se lê (${(erro as Error).message}) — nada gravado, para não recomeçar por cima`);
    process.exit(1);
  }
  anterior = null;
}

const porId = new Map((anterior?.robos ?? []).map((e) => [e.id, e]));
const robos: EstadoRobo[] = ROBOS.map((r) => {
  const e = porId.get(r.id);
  if (!e) return novoEstado(r, agora);
  // As regras de ENTRADA seguem o código; cada posição aberta sai pela regra
  // com que entrou, porque stop, rastro e prazo moram nela.
  e.nome = r.nome;
  e.descricao = r.descricao;
  e.regras = r.regras;
  return e;
});
// Robô que saiu do código continua no arquivo, parado: apagar seria perder o histórico dele em silêncio.
const parados = (anterior?.robos ?? []).filter((e) => !ROBOS.some((r) => r.id === e.id));

// ------------------------------------------------------------------ o mercado

interface Simbolo extends SimboloDaCorretora {
  symbol: string;
  status: string;
  contractType: string;
  quoteAsset: string;
  onboardDate: number;
}
const info = await pegar<{ symbols: Simbolo[] }>("/fapi/v1/exchangeInfo");
if (!info?.symbols?.length) {
  console.log("robôs: a Binance não devolveu a lista de símbolos — nada gravado, a próxima rodada tenta de novo");
  process.exit(0);
}
// As regras da corretora — nocional mínimo, passo da quantidade e os degraus da
// margem de manutenção (tabela pública, sem chave). Sem elas a seleção do dia
// espera: abrir com a régua errada é escolher a liquidação no escuro. As saídas
// não precisam delas, porque cada posição guarda as suas.
const tabelaDeDegraus = await pegar<{ data?: { brackets?: DegrausDaCorretora[] } }>("/bapi/futures/v1/friendly/future/common/brackets");
const regrasDaCorretora = tabelaDeDegraus?.data?.brackets?.length ? lerRegrasDaCorretora(info.symbols, tabelaDeDegraus.data.brackets) : null;
const status = new Map(info.symbols.map((s) => [s.symbol, s.status]));
// Só perpétuo USDT de moeda: os de ação e de metal (`TRADIFI_PERPETUAL`) não entram.
const universo = info.symbols.filter(
  (s) => s.status === "TRADING" && s.contractType === "PERPETUAL" && s.quoteAsset === "USDT",
);

const tickers = await pegar<{ symbol: string; price: string }[]>("/fapi/v1/ticker/price");
const precos = new Map<string, number>();
for (const t of tickers ?? []) {
  const p = Number(t.price);
  if (p > 0 && Number.isFinite(p)) precos.set(t.symbol, p);
}
if (precos.size === 0) {
  console.log("robôs: sem preço da Binance — nada gravado");
  process.exit(0);
}

// As moedas do painel de manipuladas, para marcar as posições delas.
const manipuladas = await readFile("data/panorama.json", "utf8")
  .then((t) => new Set((JSON.parse(t) as { moedas: { symbol: string }[] }).moedas.map((m) => m.symbol)))
  .catch(() => new Set<string>());

// ------------------------------------------------------------------ as saídas

/** A última vela FECHADA que existe agora: a que abriu uma hora antes da hora corrente. */
const ultimaFechada = Math.floor(agora / HORA) * HORA - HORA;

const precisam = new Map<string, { desde: number; fundingDesde: number }>();
for (const e of robos) {
  for (const p of e.abertas) {
    const proxima = proximaVela(p);
    if (proxima > ultimaFechada) continue;
    const atual = precisam.get(p.symbol);
    precisam.set(p.symbol, {
      desde: Math.min(atual?.desde ?? Infinity, proxima),
      fundingDesde: Math.min(atual?.fundingDesde ?? Infinity, p.fundingAte),
    });
    // A metade de hedge anda nas mesmas horas: as velas e o financiamento dela vêm junto.
    if (p.hedge) {
      const h = precisam.get(p.hedge.symbol);
      precisam.set(p.hedge.symbol, {
        desde: Math.min(h?.desde ?? Infinity, proxima),
        fundingDesde: Math.min(h?.fundingDesde ?? Infinity, p.hedge.fundingAte),
      });
    }
  }
}

const caminhos = new Map<string, { velas: VelaRobo[]; cobrancas: Cobranca[] }>();
let semCaminho = 0;
await Promise.all(
  [...precisam.entries()].map(async ([symbol, { desde, fundingDesde }]) => {
    const [kl, fr] = await Promise.all([
      pegar<(string | number)[][]>(`/fapi/v1/klines?symbol=${encodeURIComponent(symbol)}&interval=1h&startTime=${desde}&limit=1000`),
      pegar<{ fundingTime: number; fundingRate: string }[]>(
        `/fapi/v1/fundingRate?symbol=${encodeURIComponent(symbol)}&startTime=${fundingDesde + 1}&limit=1000`,
      ),
    ]);
    // Sem as duas, a posição espera: percorrer sem o financiamento cobraria
    // de menos, e percorrer sem as velas não é percorrer.
    if (!kl || !fr) {
      semCaminho++;
      return;
    }
    const velas = kl
      .filter((k) => Number(k[6]) < agora)
      .map((k) => ({ t: Number(k[0]), o: Number(k[1]), h: Number(k[2]), l: Number(k[3]), c: Number(k[4]) }));
    const cobrancas = fr
      .map((f) => ({ t: Number(f.fundingTime), taxa: Number(f.fundingRate) }))
      .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.taxa));
    caminhos.set(symbol, { velas, cobrancas });
  }),
);

// O resto da hora em que cada posição nova entrou, em velas de 1 minuto
// (`velaDaEntrada`). Nulo é "não consegui ler", e a posição espera a próxima
// rodada; vazio é a entrada no último minuto da hora, que não tem o que andar.
const entradas = new Map<string, VelaRobo[] | null>();
const chaveDaEntrada = (symbol: string, abertaEm: number) => `${symbol}:${abertaEm}`;
const novasComHoraFechada = robos.flatMap((e) => e.abertas).filter((p) => p.ultimaVela === 0 && proximaVela(p) <= ultimaFechada);
await Promise.all(
  [...new Map(novasComHoraFechada.flatMap((p) => [p.symbol, ...(p.hedge ? [p.hedge.symbol] : [])].map((s) => [chaveDaEntrada(s, p.abertaEm), { s, em: p.abertaEm }] as const))).entries()].map(
    async ([chave, { s, em }]) => {
      const fimDaHora = Math.floor(em / HORA) * HORA + HORA;
      const kl = await pegar<(string | number)[][]>(`/fapi/v1/klines?symbol=${encodeURIComponent(s)}&interval=1m&startTime=${em}&endTime=${fimDaHora - 1}&limit=60`);
      if (!kl) return entradas.set(chave, null);
      const v = velaDaEntrada(kl.map((k) => ({ t: Number(k[0]), o: Number(k[1]), h: Number(k[2]), l: Number(k[3]), c: Number(k[4]) })), em);
      entradas.set(chave, v ? [v] : []);
    },
  ),
);

const fechadasAgora = new Map<string, TradeRobo[]>();
for (const e of robos) {
  const lista: TradeRobo[] = [];
  for (const p of [...e.abertas]) {
    const caminho = caminhos.get(p.symbol);
    // Par sem as velas do hedge espera inteiro: andar só a metade vendida deixaria o hedge num preço velho.
    const caminhoHedge = p.hedge ? caminhos.get(p.hedge.symbol) : undefined;
    // A hora da entrada vai na frente das outras; sem conseguir lê-la, a posição inteira espera.
    const nova = p.ultimaVela === 0 && proximaVela(p) <= ultimaFechada;
    const daEntrada = nova ? entradas.get(chaveDaEntrada(p.symbol, p.abertaEm)) : [];
    const daEntradaHedge = nova && p.hedge ? entradas.get(chaveDaEntrada(p.hedge.symbol, p.abertaEm)) : [];
    if (caminho && (!p.hedge || caminhoHedge) && daEntrada && daEntradaHedge) {
      const s = percorrer(
        p,
        [...daEntrada, ...caminho.velas],
        caminho.cobrancas,
        e,
        caminhoHedge && { velas: [...daEntradaHedge, ...caminhoHedge.velas], cobrancas: caminhoHedge.cobrancas },
      );
      if (s) {
        lista.push(fechar(e, p, s));
        continue;
      }
    }
    // Moeda que saiu de negociação: as velas que houve já foram percorridas, e
    // a posição fecha no último preço. Sem isso ela prenderia margem para sempre.
    if (status.get(p.symbol) !== "TRADING") {
      const precoHedge = p.hedge ? precos.get(p.hedge.symbol) : undefined;
      lista.push(fechar(e, p, { preco: precos.get(p.symbol) ?? p.precoAtual, quando: agora, motivo: "sumiu" }, precoHedge));
    }
  }
  fechadasAgora.set(e.id, lista);
}

// ------------------------------------------------------------------ a seleção do dia

const hoje = Math.floor(agora / DIA) * DIA;
const queremDecidir = robos.filter((e) => e.ultimaDecisao === null || e.ultimaDecisao < hoje);
const capMinima = Math.min(...queremDecidir.map((e) => e.regras.capMinima ?? Infinity));
const unidadesGrandes = Number.isFinite(capMinima) ? await lerGrandes(capMinima) : null;
// Sem o market cap, o robô das grandes espera a próxima rodada inteiro — a
// seleção e a saída por posto, que leem o mesmo ranking —, e os outros seguem.
const decidem = queremDecidir.filter((e) => e.regras.capMinima === undefined || unidadesGrandes !== null);
let decidiu = false;
const abertasAgora = new Map<string, number>();

/**
 * O MARKET CAP DE HOJE, para o robô das grandes (`RegrasRobo.capMinima`): a
 * lista das 300 maiores da CoinMarketCap pelo endereço público e sem chave que
 * a página deles usa — a mesma fonte dos retratos semanais da medição
 * (`scripts/baixar-grandes.mts`) —, casada com os perpétuos pelo preço de
 * agora (`casarComPerpetuos`). Na linha do ranking entra o número da medição:
 * as unidades que circulam vezes o fechamento de ontem do perpétuo.
 *
 * "Não consegui" não vira "nenhuma é grande": sem a lista, ou com menos de 10
 * grandes casadas — a medição, de 01/2024 a 09/2026, nunca teve menos de 23 num
 * dia —, devolve nulo.
 */
async function lerGrandes(minimo: number): Promise<Map<string, { unidades: number; marketCap: number }> | null> {
  type Bruta = { symbol: string; tags?: string[]; quotes?: { name?: string; price?: number; marketCap?: number }[] };
  const endereco =
    "https://api.coinmarketcap.com/data-api/v3/cryptocurrency/listing?start=1&limit=300&sortBy=market_cap&sortType=desc&convert=USD&cryptoType=all&tagType=all";
  for (let k = 1; k <= 3; k++) {
    try {
      const res = await fetch(endereco, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20_000) });
      if (res.ok) {
        const j = (await res.json()) as { data?: { cryptoCurrencyList?: Bruta[] } };
        const lista = (j.data?.cryptoCurrencyList ?? []).map((d) => {
          const q = d.quotes?.find((x) => x.name === "USD") ?? d.quotes?.[0];
          return { symbol: d.symbol, estavel: (d.tags ?? []).includes("stablecoin"), preco: Number(q?.price), marketCap: Number(q?.marketCap) };
        });
        const casadas = casarComPerpetuos(lista, (s) => precos.get(s));
        const grandes = [...casadas.values()].filter((x) => x.marketCap >= minimo).length;
        if (grandes >= 10) return casadas;
        console.log(`robôs: a lista da CoinMarketCap casou só ${grandes} grandes com perpétuo — o robô das grandes espera a próxima rodada`);
        return null;
      }
    } catch {
      // tenta de novo
    }
    await new Promise((r) => setTimeout(r, 1000 * k));
  }
  console.log("robôs: a CoinMarketCap não devolveu a lista de market cap — o robô das grandes espera a próxima rodada");
  return null;
}

if (decidem.length > 0) {
  const janelas = [...new Set(decidem.flatMap((e) => e.regras.pernas.map((p) => p.janelaDias)))];
  const janelasFluxo = [...new Set(decidem.flatMap((e) => e.regras.pernas.filter((p) => p.criterio === "fluxo").map((p) => p.janelaDias)))];
  const comVol = decidem.some((e) => e.regras.pernas.some((p) => p.porVolatilidade));
  const maior = Math.max(...janelas, comVol ? JANELA_VOLATILIDADE_DIAS + 1 : 0);
  const linhas: LinhaRanking[] = [];
  let responderam = 0;
  await Promise.all(
    universo.map(async (s) => {
      const kl = await pegar<(string | number)[][]>(
        `/fapi/v1/klines?symbol=${encodeURIComponent(s.symbol)}&interval=1d&limit=${maior + 5}`,
      );
      if (!kl) return;
      responderam++;
      const porDia = new Map(kl.map((k) => [Number(k[0]), k]));
      // O dia que acabou de fechar. Sem ele a moeda não negociou ontem e não entra.
      const ontem = porDia.get(hoje - DIA);
      if (!ontem) return;
      const c = Number(ontem[4]);
      if (!(c > 0)) return;
      const retorno: Record<number, number | null> = {};
      for (const d of janelas) {
        const antes = porDia.get(hoje - DIA - d * DIA);
        const a = antes ? Number(antes[4]) : NaN;
        retorno[d] = a > 0 ? c / a - 1 : null;
      }
      // O fluxo: a fração do volume em dólar dos últimos d dias que foi compra a
      // mercado (k[10], taker buy, sobre k[7]). Dia que falta anula a janela.
      let fluxo: Record<number, number | null> | undefined;
      if (janelasFluxo.length > 0) {
        fluxo = {};
        for (const d of janelasFluxo) {
          let qv = 0;
          let tb = 0;
          let inteira = true;
          for (let k = 1; k <= d; k++) {
            const dia = porDia.get(hoje - k * DIA);
            if (!dia) {
              inteira = false;
              break;
            }
            qv += Number(dia[7]);
            tb += Number(dia[10]);
          }
          fluxo[d] = inteira && qv > 0 && Number.isFinite(tb) ? tb / qv : null;
        }
      }
      // O desvio da `Perna.porVolatilidade`: os fechamentos diários até ontem, os
      // mesmos que a medição lê de 24 em 24 h. Dia que falta entra como NaN.
      let vol: number | null | undefined;
      if (comVol) {
        const fechamentos: number[] = [];
        for (let k = JANELA_VOLATILIDADE_DIAS + 1; k >= 1; k--) {
          const dia = porDia.get(hoje - k * DIA);
          fechamentos.push(dia ? Number(dia[4]) : NaN);
        }
        vol = desvioDiario(fechamentos);
      }
      linhas.push({
        symbol: s.symbol,
        retorno,
        volume: Number(ontem[7]),
        idadeDias: s.onboardDate > 0 ? (hoje - HORA - s.onboardDate) / DIA : null,
        ...(fluxo ? { fluxo } : {}),
        ...(vol !== undefined ? { vol } : {}),
        ...(regrasDaCorretora ? { corretora: regrasDaCorretora.get(s.symbol) ?? REGRAS_PADRAO } : {}),
        ...(unidadesGrandes ? { marketCap: unidadesGrandes.has(s.symbol) ? unidadesGrandes.get(s.symbol)!.unidades * c : null } : {}),
      });
    }),
  );
  if (responderam < 0.9 * universo.length) {
    console.log(`robôs: só ${responderam} de ${universo.length} moedas responderam ao ranking — a seleção do dia espera a próxima rodada`);
  } else if (!regrasDaCorretora) {
    console.log("robôs: a Binance não devolveu a tabela de degraus de margem — a seleção do dia espera a próxima rodada");
  } else {
    linhas.sort((a, b) => a.symbol.localeCompare(b.symbol));
    const novas: PosicaoRobo[] = [];
    const niveis = await niveisDeDesligar();
    for (const e of decidem) {
      if (e.ultimaDecisao !== null) e.diasPerdidos += Math.max(0, Math.round((hoje - e.ultimaDecisao) / DIA) - 1);
      const nivel = niveis.get(e.id);
      if (e.desligadoEm === undefined && nivel !== undefined && e.quedaMaxima <= nivel) {
        e.desligadoEm = agora;
        console.log(`robôs: ${e.nome} DESLIGADO — queda máxima ${(e.quedaMaxima * 100).toFixed(1)}% passou do nível ${(nivel * 100).toFixed(1)}%; não abre posição nova`);
      }
      const abertas = decidir(e, linhas, (s) => precos.get(s), agora, manipuladas);
      abertasAgora.set(e.id, abertas.length);
      novas.push(...abertas);
    }
    decidiu = true;
    await medirLivro(novas);
  }
}

/**
 * O nível de desligar de cada robô (`EstadoRobo.desligadoEm`): a ponta de baixo
 * do intervalo de 95% da queda máxima no bootstrap de `data/robos-medicao.json`,
 * que mora no `main` e vem no checkout. Sem o arquivo ou sem a ficha, o robô
 * não tem nível — "não li" não desliga ninguém.
 */
async function niveisDeDesligar(): Promise<Map<string, number>> {
  const niveis = new Map<string, number>();
  try {
    const m = JSON.parse(await readFile("data/robos-medicao.json", "utf8"));
    for (const f of m?.quant?.fichas ?? []) {
      const q = f?.intervalo?.queda?.[0];
      if (typeof f?.id === "string" && Number.isFinite(q) && q < 0) niveis.set(f.id, q);
    }
  } catch {
    console.log("robôs: sem data/robos-medicao.json — nenhum robô tem nível de desligar nesta rodada");
  }
  return niveis;
}

/**
 * O LIVRO DE OFERTAS na hora da entrada. A régua de custo do motor
 * (`custoPorLado`) é uma estimativa por faixa de volume; medida em 08/10 à
 * tarde nos 271 perpétuos com US$ 3 mi+ por dia, uma ordem a mercado de US$ 30
 * a US$ 1.000 custava, por lado, sem a taxa:
 *
 *   faixa de volume   régua    livro (mediana · p90)
 *   ≥ US$ 50 mi       0,05%    0,007–0,015% · 0,02–0,04%
 *   US$ 10–50 mi      0,10%    0,013–0,031% · 0,03–0,06%
 *   US$ 3–10 mi       0,20%    0,021–0,051% · 0,04–0,08%
 *
 * A régua cobra de 3 a 7 vezes o livro daquela tarde. Ela fica como está até
 * haver amostra na hora em que o robô de fato entra, logo depois da meia-noite
 * UTC — e é isto que junta essa amostra: a posição nova guarda o custo do
 * livro para o tamanho dela (`PosicaoRobo.livro`), sem mexer na conta. Livro
 * que não respondeu ou não cobre a ordem fica sem leitura, e não vira zero.
 */
async function medirLivro(novas: PosicaoRobo[]): Promise<void> {
  type Livro = { bids: [string, string][]; asks: [string, string][] };
  const livros = new Map<string, Livro | null>();
  await Promise.all(
    [...new Set(novas.map((p) => p.symbol))].map(async (s) => {
      livros.set(s, await pegar<Livro>(`/fapi/v1/depth?symbol=${encodeURIComponent(s)}&limit=50`));
    }),
  );
  for (const p of novas) {
    const custo = custoNoLivro(livros.get(p.symbol) ?? null, p.lado === "long", p.nocional);
    if (custo !== null) p.livro = custo;
  }
  const lidas = novas.filter((p) => p.livro !== undefined);
  if (lidas.length > 0) {
    const mediana = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    console.log(
      `livro de ofertas: ${lidas.length} de ${novas.length} entrada(s) lidas · custo por lado mediano ` +
        `${(mediana(lidas.map((p) => p.livro as number)) * 100).toFixed(3)}%, contra ` +
        `${(mediana(lidas.map((p) => p.custoLado - TAXA)) * 100).toFixed(3)}% da régua (sem a taxa)`,
    );
  }
}

/** Meio spread mais o impacto de uma ordem a mercado de `nocional` dólares, em fração do meio do spread; nulo sem leitura. */
function custoNoLivro(
  livro: { bids: [string, string][]; asks: [string, string][] } | null,
  compra: boolean,
  nocional: number,
): number | null {
  if (!livro?.bids?.length || !livro.asks?.length || !(nocional > 0)) return null;
  const bid = Number(livro.bids[0][0]);
  const ask = Number(livro.asks[0][0]);
  if (!(bid > 0) || !(ask >= bid)) return null;
  const meio = (bid + ask) / 2;
  let resta = nocional;
  let quantidade = 0;
  let gasto = 0;
  for (const [p, q] of compra ? livro.asks : livro.bids) {
    const preco = Number(p);
    const quant = Number(q);
    if (!(preco > 0) || !(quant > 0)) continue;
    const valor = preco * quant;
    if (valor >= resta) {
      quantidade += resta / preco;
      gasto += resta;
      resta = 0;
      break;
    }
    quantidade += quant;
    gasto += valor;
    resta -= valor;
  }
  if (resta > 0 || !(quantidade > 0)) return null;
  const medio = gasto / quantidade;
  const custo = compra ? medio / meio - 1 : 1 - medio / meio;
  return Number.isFinite(custo) ? custo : null;
}

// ------------------------------------------------------------------ a marcação

for (const e of robos) {
  for (const p of e.abertas) {
    const preco = precos.get(p.symbol);
    // O mesmo freio de lixo da carteira: dez vezes de um retrato para o outro não é mercado.
    if (preco !== undefined && preco / p.precoAtual < 10 && p.precoAtual / preco < 10) p.precoAtual = preco;
    if (p.hedge && p.hedge.liquidadaEm === undefined) {
      const ph = precos.get(p.hedge.symbol);
      if (ph !== undefined && ph / p.hedge.precoAtual < 10 && p.hedge.precoAtual / ph < 10) p.hedge.precoAtual = ph;
    }
  }
  marcar(e, agora);
}

// ------------------------------------------------------------------ o relatório

const usd = (v: number) => `US$ ${v.toFixed(2)}`;
const pct = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
console.log(`\nrobôs · ${new Date(agora).toISOString().slice(0, 16).replace("T", " ")} UTC`);
if (semCaminho > 0) console.log(`${semCaminho} moeda(s) sem velas ou financiamento nesta rodada — as posições delas esperam a próxima`);
for (const e of robos) {
  const f = [...(fechadasAgora.get(e.id) ?? []), ...e.fechadas.filter((t) => t.motivo === "posto" && t.fechadaEm === agora)];
  const compradas = e.abertas.filter((p) => p.lado === "long").length;
  console.log(
    `${e.nome.padEnd(15)} ${usd(e.patrimonio).padStart(12)} (${pct(e.patrimonio / CAPITAL_ROBO - 1)}) · ` +
      `queda máx ${pct(e.quedaMaxima)} · ${compradas} comprada(s), ${e.abertas.length - compradas} vendida(s) · ` +
      `${e.fechadas.length} encerrada(s)` +
      (abertasAgora.has(e.id) ? ` · abriu ${abertasAgora.get(e.id)} hoje` : "") +
      (f.length ? ` · fechou ${f.length} agora (${f.map((t) => `${t.symbol.replace(/USDT$/, "")} ${t.motivo} ${usd(t.resultado)}`).join(", ")})` : "") +
      (e.diasPerdidos ? ` · ${e.diasPerdidos} dia(s) perdido(s)` : ""),
  );
}

// ------------------------------------------------------------------ o Telegram

/**
 * UM resumo por dia, depois da seleção, e não um aviso por trade: os três
 * robôs abrem até 13 posições por dia e fecham outras tantas, e trinta
 * notificações diárias no celular fariam o canal inteiro ser silenciado —
 * inclusive os alertas do monitor. A memória do último dia resumido viaja no
 * próprio arquivo, e só é gravada quando o Telegram aceitou.
 */
let resumidoAte = anterior?.resumidoAte;
const telegram = telegramFromEnv();
if (decidiu && telegram && (resumidoAte === undefined || resumidoAte < hoje)) {
  const dia = new Date(hoje).toISOString().slice(0, 10).split("-").reverse().join("/");
  const linhasMsg = robos.map((e) => {
    const n = abertasAgora.get(e.id) ?? 0;
    const ontem = e.fechadas.filter((t) => t.fechadaEm > hoje - DIA);
    const ganho = ontem.reduce((a, t) => a + t.resultado, 0);
    return (
      `${e.nome}: ${usd(e.patrimonio)} (${pct(e.patrimonio / CAPITAL_ROBO - 1)}) · ${e.abertas.length} abertas · ` +
      `abriu ${n} · fechou ${ontem.length} nas últimas 24 h (${usd(ganho)})`
    );
  });
  const texto = [`🤖 Robôs · ${dia}`, "carteiras fictícias · não é recomendação", "", ...linhasMsg].join("\n");
  if (await sendTelegram(telegram, escapeMarkdown(texto))) resumidoAte = hoje;
}

const saida: ArquivoRobos = {
  geradoEm: agora,
  robos: [...robos, ...parados],
  ...(resumidoAte !== undefined ? { resumidoAte } : {}),
};
await mkdir("data", { recursive: true });
await writeFile(ARQUIVO, `${JSON.stringify(saida)}\n`);
console.log(`\n${ARQUIVO} gravado`);
