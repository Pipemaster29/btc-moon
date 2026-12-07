/**
 * O padrão dos 1.064 / 364 dias do BTC — o post do 4chan de 12/12/2023 —, na
 * versão literal e numa versão que se corrige pelo preço. Pedido em 24/11/2026:
 * "coloque esse padrão no algoritmo [...] crie um que vai ajustando essas datas
 * [...] uma carteira ficcional lá do começo comprar e vender nessas datas".
 *
 * O post:   fundo 2015 → topo 2017 = 1.064 d;  topo 2017 → fundo 2018 = 364 d;
 *           fundo 2018 → topo 2021 = 1.064 d;  topo 2021 → fundo 2022 = 364 d;
 *           "o padrão imprime o topo deste ciclo em 06/10/2025".
 *
 * Conferido na Bitstamp (fechamentos e extremos diários), o padrão é melhor E
 * pior do que o post diz:
 *
 * - a previsão de 2023 acertou: o topo foi em 06/10/2025, a US$ 126.272. Pelos
 *   extremos reais, o fundo de 21/11/2022 + 1.064 dava 20/10/2025 — catorze
 *   dias de erro, dois anos antes;
 * - os números do post são arredondados: 2015→2017 foram 1.068 dias,
 *   2018→2021, 1.061, e 2021→2022 foram 376, não 364;
 * - o post começa em 2015 de propósito. O ciclo de 2011–2013 não cabe (fundo de
 *   11/2011 ao topo de 11/2013 são ~740 dias), e o urso de 2013–2015 durou 410;
 * - e o 364 de 2025 errou: 06/10/2026 fechou a US$ 85.554, e o fundo até
 *   aqui é o de 21/11/2026, a US$ 55.081 — 411 dias depois do topo.
 *
 * SÃO TRÊS CICLOS. Três compras e três vendas não demonstram nada, por melhor
 * que seja o resultado, e o padrão foi escrito depois de ver dois deles. O que
 * isto faz é pôr a ideia na tela de um jeito que não olha o futuro — cada
 * decisão só com os fechamentos até aquele dia — e com a carteira ao lado do
 * "comprar e segurar" no mesmo dia e com o mesmo dinheiro.
 *
 * A VERSÃO QUE SE CORRIGE, e o que ela faz com a data:
 *
 * - depois de um topo, a busca do fundo ABRE em topo + 364 dias. Daí em diante
 *   o fundo candidato é a menor mínima desde a abertura — ele anda para frente
 *   cada vez que o preço faz mínima nova, que é o "não era ali, fomos para
 *   novembro" do pedido;
 * - o fundo só é CONFIRMADO quando o fechamento sobe `subidaConfirma` acima
 *   dele. A compra é nesse fechamento, não no fundo: ninguém sabe que era o
 *   fundo no dia do fundo;
 * - comprado, se o fechamento perde o fundo confirmado, o fundo era falso: a
 *   carteira vende e a busca recomeça daquele dia;
 * - depois de um fundo, a busca do topo ABRE em fundo + 1.064 dias, e é o
 *   espelho: o topo candidato é a maior máxima desde a abertura, a venda é o
 *   fechamento `quedaConfirma` abaixo dele, e o fechamento acima do topo
 *   confirmado recompra.
 *
 * A data de cada ciclo é a do extremo CONFIRMADO do anterior, e não a do
 * calendário: o erro de um ciclo não se soma ao do seguinte.
 *
 * COMO UM TRADER DE VERDADE (03/12, a pedido: "não pode escolher uma entrada
 * que já passou"). Duas regras valem em todas as funções daqui:
 *
 * - **só vela FECHADA decide** (`diasDasVelas` tira a do dia corrente). Até
 *   03/12 a página entregava ao motor a vela de hoje, ainda aberta, como se
 *   fosse um fechamento: às 18h42 UTC de 03/12 o "fechamento" era o preço
 *   daquela hora, e uma compra ou venda podia aparecer e sumir no mesmo dia;
 * - **a ordem decidida no fechamento sai na ABERTURA seguinte** (`abertura`).
 *   O fechamento só é conhecido quando o dia acaba, e o primeiro preço que se
 *   consegue depois dele é o da vela seguinte. Na Bitstamp, desde 2011, a
 *   diferença entre um e outro tem mediana de 0,015%, mas p99 de 4,2% (e 43%
 *   no pior dia, um buraco de 2011). A decisão do último dia fechado vira
 *   ORDEM PENDENTE (`EstadoAtual.pendente`), não operação: a carteira não
 *   anda até a abertura chegar. E tudo o que a carteira segura num dia — a
 *   comprada e a vendida — foi decidido até o fechamento da véspera.
 *
 * - **ordem parada executa DENTRO da vela** (04/12): a compra que confirma o
 *   fundo fica no livro desde o fechamento anterior, no nível que ele já
 *   define, e sai na vela em que o preço o alcança (`RegrasCiclo.naVela`).
 *   Isso não olha o futuro: o nível existe antes de a vela abrir, e a vela
 *   diária basta para saber se ele foi tocado — não para saber a ordem dos
 *   preços dentro dela, e por isso nada aqui depende dessa ordem.
 *
 * Unidades: `t` em SEGUNDOS desde 1970 (UTC), como as velas da Bitstamp;
 * preços em DÓLARES; `subidaConfirma`, `quedaConfirma` e `custo` são frações
 * (do PREÇO os dois primeiros, do VALOR negociado por lado o último); dias são
 * DIAS de calendário.
 */

export interface DiaBtc {
  /** Início do dia, em segundos desde 1970, UTC. */
  t: number;
  /**
   * O primeiro preço do dia: onde sai a ordem decidida no fechamento da
   * véspera. Opcional para séries sem abertura; nelas vale o fechamento da
   * véspera (`abertura`).
   */
  abre?: number;
  alta: number;
  baixa: number;
  fecho: number;
  /** O volume do dia em BTC, quando a fonte dá: o gatilho de volume da zona (`RegrasZona.volume`). */
  volume?: number;
}

export interface RegrasCiclo {
  /** Do topo até a busca do fundo abrir. O post: 364. */
  diasAteFundo: number;
  /** Do fundo até a busca do topo abrir. O post: 1.064. */
  diasAteTopo: number;
  /** Quanto antes da data a busca abre. 0 é a data do post, sem folga. */
  antecedencia: number;
  /** Fração do PREÇO acima do fundo candidato que o confirma (e compra). */
  subidaConfirma: number;
  /** Fração do PREÇO abaixo do topo candidato que o confirma (e vende). */
  quedaConfirma: number;
  /** Fração do valor negociado, por lado. */
  custo: number;
  /** Dias da média exponencial dos fechamentos. */
  emaDias: number;
  /**
   * O que confirma o fundo: o fechamento `subidaConfirma` acima dele
   * ("subida"), o fechamento acima da EMA ("media") ou os dois juntos.
   */
  compra: "subida" | "media" | "ambos";
  /**
   * O que confirma o topo: a queda de `quedaConfirma` ("queda"), o fechamento
   * abaixo da EMA ("media") ou o PRIMEIRO dos dois.
   */
  venda: "queda" | "media" | "primeiro";
  /**
   * NA VELA (04/12): a confirmação do fundo vira ORDEM PARADA no livro. A
   * compra parada fica `subidaConfirma` acima do fundo candidato do último
   * fechamento e executa na vela em que a máxima a alcança, no nível (ou na
   * abertura, se a vela já abre acima dele). O fechamento continua confirmando
   * quando a vela faz mínima nova E fecha `subidaConfirma` acima dela no mesmo
   * dia. Só vale com `compra: "subida"`; a VENDA continua no fechamento — a
   * venda parada reprovou (ver `REGRAS_CICLO`).
   */
  naVela?: boolean;
  /**
   * A VENDA PARADA, o espelho: a `quedaConfirma` abaixo do topo candidato do
   * último fechamento, executando na vela que a alcança. DESLIGADA: reprovou
   * (ver `REGRAS_CICLO`). Fica para a medição poder ser refeita.
   */
  vendaParada?: boolean;
  /**
   * O quanto a compra parada executa ACIMA do nível, em fração do PREÇO, sem
   * passar da máxima da vela. Suposição, não medição: ver `REGRAS_CICLO`.
   */
  escorregada?: number;
  /**
   * A CAPITULAÇÃO (03/12, a pedido: "uma queda muito brusca" como fundo):
   * dentro da busca do fundo, compra também quando o fechamento fica `queda`
   * (fração do PREÇO) abaixo do maior fechamento dos `janela` dias anteriores.
   * DESLIGADA na publicada: reprovou (ver `REGRAS_CICLO`).
   */
  capitulacao?: { queda: number; janela: number };
  /**
   * AS DATAS PELO PASSADO (07/12, a pedido: "na hora da simulação ele tem que
   * iniciar como se não conhecesse o passado [...] as datas dos 1.064 e 364
   * dias podem ser pontos de referência"). Os 1.064 e 364 da publicada foram
   * tirados dos três ciclos que ela opera: em 2015 ninguém os sabia. Com esta
   * opção, cada busca abre em extremo + a MÉDIA das durações conhecidas até
   * ali — as de antes da semente (`altas`, `baixas`, em DIAS) e as que a
   * própria regra confirmou na corrida — e `diasAteFundo`/`diasAteTopo` só
   * valem enquanto não há duração nenhuma daquele lado. O extremo desfeito
   * ("falso") sai da conta junto com ele. Ver `DATAS_ANTES_DE_2013`.
   */
  datasPeloPassado?: { altas: number[]; baixas: number[] };
}

/**
 * O que se sabia dos ciclos no dia da semente (30/11/2013), para a regra que
 * aprende as datas com o passado: a alta de 18/11/2011 (mínima diária de US$ 2
 * na Bitstamp) ao topo de 30/11/2013, 743 dias; e a queda do topo de
 * 08/06/2011 (US$ 32 na Mt. Gox, antes de a Bitstamp existir) a 18/11/2011,
 * 163 dias. É o registro público da época, não medição deste repositório.
 */
export const DATAS_ANTES_DE_2013 = { altas: [743], baixas: [163] };

/**
 * As regras publicadas.
 *
 * Até a tarde de 24/11 eram 20% nas duas pontas. O pedido seguinte foi "tem que
 * pegar a EMA de 200, candle, variação %, para replicar no presente", e a
 * medição (`npm run medir-ciclo`, seção das médias) deu isto, com US$ 10 mil
 * em 30/11/2013:
 *
 *   compra 20%, venda 20%                          US$ 43,4 mi  (2013–19 130x, 2020–26 33x)
 *   compra 20%, venda: 20% OU abaixo da EMA 200    US$ 50,7 mi  (130x, 39x)
 *   EMA 200 nas duas pontas, dentro do calendário  US$ 15,2 mi  (48x, 32x), 12 operações
 *   EMA 200 sozinha, sem calendário                US$ 0,9 mi   (13x, 7x — o segurar fez 8x)
 *
 * Entrou a segunda. A compra pela média reprova por um motivo visível: a EMA
 * anda devagar, e quando a busca do fundo abre o preço costuma estar em cima
 * dela — em out–nov/2026 foram três compras e três "fundos falsos" seguidos.
 * Na venda é o contrário: o preço que despenca do topo cruza a média antes de
 * cair 20%. TODO o ganho é UMA decisão, a venda de 2025 (US$ 107.595 em
 * 22/10/2025 contra US$ 92.102 em 17/11/2025), e a regra foi escolhida
 * depois de vê-la: essa venda deixa de ser fora da amostra. A média de 200 é
 * a convenção de mercado, não a melhor da grade (a de 50 dá US$ 52 mi).
 *
 * Os números acima são de 24/11, com a ordem no fechamento que a decidia. Com
 * a ordem na abertura seguinte (03/12, ver o topo do arquivo), refeitos sobre
 * as velas até 02/12: a publicada US$ 47,8 mi → US$ 47,9 mi, com a vendida
 * US$ 184,9 mi → US$ 184,3 mi, a 4ª de 64 da grade como antes. O BTC quase
 * não salta entre um fechamento e a abertura seguinte; o que mudou foi o que a
 * regra pode afirmar.
 *
 * A CAPITULAÇÃO reprovou (03/12, no dia em que o BTC caiu 11,9% no fechamento
 * e a regra moveu o candidato para a mínima de US$ 50.713, sem confirmar).
 * Comprar também na queda brusca dentro da busca do fundo, 16 combinações
 * (10–25% em 1, 3, 7 e 14 dias, `npm run medir-ciclo`, já com a ordem na
 * abertura seguinte): de US$ 34,2 mi a US$ 59,6 mi contra os US$ 47,9 mi da
 * publicada, sem platô (20% em 7 dias faz US$ 36,2 mi; 25%, US$ 58,7 mi). Todo ganho é UMA compra, a de 01/2015
 * (US$ 171 contra US$ 211); de 2020 em diante nenhuma passa dos 36,8x da
 * publicada, e as de janela longa somam até 8 fundos falsos, a maioria em
 * 11/2026. A queda de hoje cabe no mesmo papel: é o candidato, e o fundo só
 * vale quando o preço SAI dele.
 *
 * A COMPRA PARADA NA VELA entrou (04/12, a pedido: "vc tá usando só candle
 * fechada? [...] tinha que ter algum parâmetro melhor para conseguir entrar na
 * candle"). O nível da confirmação é conhecido no fechamento anterior — o
 * candidato × 1,2 —, então a ordem pode ficar no livro e executar quando o
 * preço chega, sem esperar o fechamento e a abertura seguinte. Com 0,5% de
 * escorregada além do nível (suposição: o BTC tem livro fundo, e nada aqui a
 * mediu), sobre as velas até 03/12:
 *
 *   compra no fechamento, ordem na abertura seguinte   US$ 47,9 mi   com a vendida US$ 191 mi
 *   compra parada na vela                              US$ 58,9 mi   com a vendida US$ 238 mi
 *
 * As três compras saem mais baratas — US$ 184 contra 211 (2015), 3.833 contra
 * 4.074 (2018), 18.668 contra 18.852 (2023) — porque o fechamento que
 * confirma já passou do nível, e a abertura seguinte costuma estar mais alta
 * ainda. Na grade de 64 (antecedência × subida × queda), a compra parada ganha
 * da de fechamento em 64 sem escorregada (mediana +13%), 60 com 0,5% (+11%; a
 * pior, −2%) e 48 com 2% (+6,5%). É execução, não vantagem nova: as datas são
 * as mesmas, e o ganho é não pagar o repique do dia da confirmação.
 *
 * A VENDA PARADA reprovou, e por isso a venda segue no fechamento. A −20% do
 * topo candidato no livro, ela renderia mais na publicada (US$ 63,5 mi, +8%:
 * vende 2021 a US$ 52.844 em vez de 49.241) e ganha em 52 de 64 — mas onde
 * perde é penhasco, não platô: as 12 que perdem são todas com a queda de 20% da
 * publicada e a busca do topo aberta 30, 60 ou 90 dias antes, de 0,51x a 0,65x. As
 * altas têm pavios de −20% dentro do dia que fecham longe dele, e a ordem
 * parada vende no pavio; os fundos não têm o espelho disso. A compra parada,
 * na mesma grade, perde em 4 de 64 e a pior é 0,98x.
 *
 * Refeita com a compra parada, a CAPITULAÇÃO segue reprovada: de US$ 42,0 a
 * 63,0 mi contra 58,9. Passam 4 de 16 (20–25% em 1 a 7 dias, todas com US$ 63,0
 * mi), todas pelo mesmo ganho de antes de 2020; de 2020 em diante fazem 37,2x,
 * como a publicada. E 20% em 7 dias, no meio delas, faz 44,6.
 *
 * A ZONA DOS 364 DIAS reprovou (04/12, a pedido: "fear index, notícia ruim, ema
 * 200 sendo rompida, ou todos juntos no período perto do algoritmo de 364 dias
 * [...] não precisa acertar o fundo e sim próximo dele"). `simularZona` compra
 * antes desta regra, por ordens que existiam antes da vela, e segura até ela
 * comprar. Em 288 variações (os quatro gatilhos sozinhos, juntos em
 * "qualquer" e em "todos" dentro de 14 ou 30 dias, a zona abrindo 0, 15 ou 30
 * dias antes da data), à vista, contra a publicada:
 *
 *   fundo de 2015      3 ganham,  72 perdem (pior −52%)   o fundo veio 46 dias depois da data
 *   fundo de 2018     45 ganham, 135 perdem (pior −31%)   a data caiu 1 dia depois do fundo
 *   fundo de 2022    104 ganham,  36 perdem (pior −6%)    7 dias antes
 *   fundo de 2026     21 ganham, 144 perdem (pior −23%)   aberto: o medo comprou a US$ 68 mil
 *
 * Quando ela ganha é a data, não o gatilho: perto do fundo, qualquer compra
 * ganha da confirmação de 20%. As que não perdem em nenhum fundo fechado e
 * ganham em algum são 49 de 288, e 27 também não perdem no de agora — escolher
 * entre elas é escolher depois de ver três fundos. A notícia ruim em si não
 * entra: no passado, escolher quais notícias contam é escolher depois; a queda
 * de 10% no dia e o medo são o rastro dela no preço e no humor. A zona fica no
 * painel como leitura, desligada da carteira.
 */
export const REGRAS_CICLO: RegrasCiclo = {
  diasAteFundo: 364,
  diasAteTopo: 1064,
  antecedencia: 0,
  subidaConfirma: 0.2,
  quedaConfirma: 0.2,
  custo: 0.001,
  emaDias: 200,
  compra: "subida",
  venda: "primeiro",
  naVela: true,
  escorregada: 0.005,
};

/**
 * A média exponencial dos fechamentos, dia a dia, só com o passado: o valor do
 * dia i usa os fechamentos até i. Semeada pela média simples dos primeiros
 * `n`; antes disso, NaN — e NaN não confirma nada (a comparação dá falso).
 */
/**
 * O preço em que sai, no dia `i`, a ordem decidida no fechamento anterior: a
 * abertura dele; sem abertura lida, o último fechamento válido antes dele (o
 * BTC negocia sem parar, e a mediana da diferença é 0,015%).
 */
export function abertura(dias: DiaBtc[], i: number): number {
  const a = dias[i].abre;
  if (a !== undefined && Number.isFinite(a) && a > 0) return a;
  for (let k = i - 1; k >= 0; k--) if (Number.isFinite(dias[k].fecho) && dias[k].fecho > 0) return dias[k].fecho;
  return dias[i].fecho;
}

export function emaDiaria(dias: DiaBtc[], n: number): number[] {
  const k = 2 / (n + 1);
  const saida: number[] = new Array(dias.length).fill(NaN);
  let e = NaN;
  let soma = 0;
  let validos = 0;
  for (let i = 0; i < dias.length; i++) {
    const f = dias[i].fecho;
    if (!Number.isFinite(f) || f <= 0) {
      saida[i] = e;
      continue;
    }
    if (validos < n) {
      soma += f;
      validos++;
      if (validos === n) e = soma / n;
    } else {
      e = f * k + e * (1 - k);
    }
    saida[i] = e;
  }
  return saida;
}

/**
 * A semente: o topo de 30/11/2013 (máxima diária de US$ 1.163 na Bitstamp).
 * Escolhida à mão, e é a única coisa escolhida à mão: daí em diante cada data
 * sai da regra. Começar no fundo de 2015, como o post, daria ao algoritmo a
 * primeira compra perfeita de graça.
 */
export const SEMENTE = { t: Date.UTC(2013, 10, 30) / 1000, preco: 1163 };

export const CAPITAL_INICIAL = 10_000;

const DIA = 86_400;

export type TipoMarca = "compra" | "venda" | "fundo falso" | "topo falso";

/**
 * Por que a regra operou, com os números que ela leu — para a tela desenhar a
 * conta e qualquer um conferir no gráfico diário. Gravado na hora da decisão,
 * e não deduzido depois: a tela não refaz a regra.
 *
 * Unidades: preços em DÓLARES; `t` e `abriu`, SEGUNDOS.
 */
export interface MotivoMarca {
  /**
   * A regra que disparou: `subida` (o fundo confirmado pela volta de 20%),
   * `queda` (o topo confirmado por 20% abaixo da máxima), `media` (o fechamento
   * do outro lado da EMA), `capitulacao`, ou o extremo confirmado que um
   * fechamento desfez (`fundo falso`, `topo falso`).
   */
  regra: "subida" | "queda" | "media" | "capitulacao" | "fundo falso" | "topo falso";
  /** O extremo de referência: o candidato que a regra confirmou, ou o confirmado que foi desfeito. */
  extremo: { t: number; preco: number };
  /** O preço cruzado: o nível da ordem parada, o do fechamento (extremo × 1,2 ou × 0,8), a EMA, ou o próprio extremo nos falsos. */
  nivel: number;
  /** O fechamento que decidiu; nulo na ordem parada, que não espera fechamento. */
  fecho: number | null;
  /** A EMA no fechamento da decisão (na ordem parada, na véspera). NaN sem dias bastantes. */
  ema: number;
  /** Quando a busca que achou este extremo abriu; nulo nos falsos, que não esperam data. */
  abriu: number | null;
}

export interface Marca {
  /** O dia em que a ordem SAIU (na abertura dele). */
  t: number;
  /**
   * O dia em cujo fechamento a ordem foi decidida — ou, na ordem parada, ARMADA
   * (o nível dela saiu daquele fechamento). A véspera de `t`, salvo buraco na série.
   */
  decidida: number;
  tipo: TipoMarca;
  /** O preço em que a carteira operou: a abertura de `t`, ou o nível da ordem parada. */
  preco: number;
  /** Verdadeiro quando foi uma ordem parada que executou DENTRO da vela de `t` (`naVela`). */
  parada?: boolean;
  /** Patrimônio depois da operação, em dólares. */
  patrimonio: number;
  /** Por que operou. */
  motivo?: MotivoMarca;
}

export interface Extremo {
  tipo: "fundo" | "topo";
  /** O dia do extremo (mínima ou máxima diária). */
  t: number;
  preco: number;
  /** O dia em que a regra o confirmou. */
  confirmadoEm: number;
  /** Quantos dias depois do extremo anterior. */
  dias: number;
  /** A data que o calendário do post dava para este extremo. */
  previsto: number;
}

export interface EstadoAtual {
  /** O que a regra procura agora. */
  procurando: "fundo" | "topo";
  comprado: boolean;
  /** O extremo confirmado de que a contagem parte. */
  ancora: { t: number; preco: number; tipo: "fundo" | "topo" };
  /** Quando a busca abre (ou abriu). */
  abre: number;
  /** O candidato desde a abertura, ou nulo se a busca ainda não abriu. */
  candidato: { t: number; preco: number } | null;
  /** O fechamento que confirma o candidato, ou nulo se a busca não abriu. */
  gatilho: number | null;
  /** O fechamento que desfaz o último extremo confirmado (o "falso"). */
  desfaz: number;
  /** A próxima data do calendário depois desta: venda estimada se procura fundo, etc. */
  depois: number;
  /** A EMA do último dia, em dólares (NaN sem dias bastantes). */
  ema: number;
  /**
   * A ordem decidida no fechamento do último dia FECHADO, que ainda não saiu:
   * sai na abertura seguinte, ao preço que ela tiver. Nula sem decisão nova.
   */
  pendente?: { tipo: TipoMarca; decidida: number; precoDecisao: number } | null;
  /**
   * A compra PARADA no livro para a vela seguinte ao último fechamento
   * (`naVela`), acima do fundo candidato. Executa dentro da vela se a máxima
   * chegar ao `nivel`; cada fechamento a reposiciona.
   */
  parada?: { tipo: "compra"; nivel: number; armada: number } | null;
}

export interface Resultado {
  marcas: Marca[];
  extremos: Extremo[];
  curva: { t: number; patrimonio: number }[];
  estado: EstadoAtual;
  final: number;
  /**
   * O estado no fim de cada dia (o mesmo índice de `curva`): comprado, e — fora
   * dele — o topo CONFIRMADO de que a busca do fundo conta (nulo antes do
   * primeiro topo confirmado, quando a âncora ainda é a semente escolhida à mão).
   *
   * `comprado` é o que a carteira SEGUROU no dia (depois da ordem que saiu na
   * abertura dele); `topo` é o estado DEPOIS das decisões do fechamento — o
   * que vale para o dia seguinte. A vendida de um dia lê o `topo` da véspera.
   * `busca` é o mesmo topo, mas contando a semente: é dele que a busca do fundo
   * conta os dias, e é o que a zona do fundo (`simularZona`) lê.
   */
  dias?: {
    t: number;
    fecho: number;
    comprado: boolean;
    topo: number | null;
    busca: number | null;
    /** O que a regra procurava ao abrir o dia (antes das decisões dele). */
    procura?: "fundo" | "topo";
    /** O extremo candidato que valeu no dia (a menor mínima ou a maior máxima desde a abertura da busca); nulo fora da busca. */
    ref?: number | null;
    /**
     * O nível que disparava a regra NO dia: a compra parada armada na véspera
     * (`naVela`), ou o fechamento que confirma (ref × 1,2 na compra, ref × 0,8
     * na venda). Nulo fora da busca e no primeiro dia dela com a ordem parada.
     */
    nivel?: number | null;
  }[];
}

/**
 * A versão que se corrige. Decide no fechamento de cada dia, só com os dias
 * até ele, e opera na abertura seguinte — salvo a compra parada (`naVela`),
 * que executa dentro da vela no nível armado no fechamento anterior.
 */
export function simularAdaptativo(dias: DiaBtc[], regras: RegrasCiclo = REGRAS_CICLO, semente = SEMENTE): Resultado {
  let caixa = CAPITAL_INICIAL;
  let btc = 0;
  const marcas: Marca[] = [];
  const extremos: Extremo[] = [];
  const curva: Resultado["curva"] = [];
  const ema = emaDiaria(dias, regras.emaDias);
  const linha: NonNullable<Resultado["dias"]> = [];

  let procurando: "fundo" | "topo" = "fundo";
  let ancora = { t: semente.t, preco: semente.preco, tipo: "topo" as "fundo" | "topo" };
  // Os dias até a busca abrir: fixos, ou a média do que se sabia até ali (`datasPeloPassado`).
  const diasAte = (lado: "fundo" | "topo"): number => {
    const p = regras.datasPeloPassado;
    const fixo = lado === "fundo" ? regras.diasAteFundo : regras.diasAteTopo;
    if (!p) return fixo;
    const lista = [...(lado === "fundo" ? p.baixas : p.altas), ...extremos.filter((e) => e.tipo === lado).map((e) => e.dias)];
    let soma = 0;
    for (const x of lista) soma += x;
    return lista.length > 0 ? Math.round(soma / lista.length) : fixo;
  };
  let abre = semente.t + (diasAte("fundo") - regras.antecedencia) * DIA;
  let candidato: { t: number; preco: number } | null = null;

  // A decisão do fechamento vira ordem; a ordem sai na abertura seguinte.
  let pendente: { tipo: TipoMarca; compra: boolean; decidida: number; precoDecisao: number; motivo: MotivoMarca } | null = null;
  const ordenar = (d: DiaBtc, tipo: TipoMarca, compra: boolean, motivo: MotivoMarca) => {
    pendente = { tipo, compra, decidida: d.t, precoDecisao: d.fecho, motivo };
  };
  const executar = (i: number) => {
    const o = pendente!;
    pendente = null;
    const p = abertura(dias, i);
    if (o.compra) {
      if (btc > 0) return;
      btc = (caixa * (1 - regras.custo)) / p;
      caixa = 0;
    } else {
      if (!(btc > 0)) return;
      caixa = btc * p * (1 - regras.custo);
      btc = 0;
    }
    marcas.push({ t: dias[i].t, decidida: o.decidida, tipo: o.tipo, preco: p, patrimonio: caixa + btc * p, motivo: o.motivo });
  };
  // A compra parada executa na hora, dentro da vela, ao preço `p`.
  const executarParada = (i: number, p: number, armada: number, motivo: MotivoMarca) => {
    btc = (caixa * (1 - regras.custo)) / p;
    caixa = 0;
    marcas.push({ t: dias[i].t, decidida: armada, tipo: "compra", preco: p, patrimonio: btc * p, parada: true, motivo });
  };
  const confirmarFundo = (d: DiaBtc) => {
    const c = candidato!;
    extremos.push({ tipo: "fundo", t: c.t, preco: c.preco, confirmadoEm: d.t, dias: Math.round((c.t - ancora.t) / DIA), previsto: ancora.t + diasAte("fundo") * DIA });
    ancora = { t: c.t, preco: c.preco, tipo: "fundo" };
    procurando = "topo";
    abre = c.t + (diasAte("topo") - regras.antecedencia) * DIA;
    candidato = null;
  };
  const confirmarTopo = (d: DiaBtc) => {
    const c = candidato!;
    extremos.push({ tipo: "topo", t: c.t, preco: c.preco, confirmadoEm: d.t, dias: Math.round((c.t - ancora.t) / DIA), previsto: ancora.t + diasAte("topo") * DIA });
    ancora = { t: c.t, preco: c.preco, tipo: "topo" };
    procurando = "fundo";
    abre = c.t + (diasAte("fundo") - regras.antecedencia) * DIA;
    candidato = null;
  };
  // O nível da compra parada para a vela seguinte, saído do estado do último fechamento.
  const compraParada = () => (regras.naVela && regras.compra === "subida" && candidato ? candidato.preco * (1 + regras.subidaConfirma) : NaN);
  const vendaParada = () => (regras.vendaParada && regras.venda !== "media" && candidato ? candidato.preco * (1 - regras.quedaConfirma) : NaN);
  let anteriorT = NaN;

  for (let i = 0; i < dias.length; i++) {
    const d = dias[i];
    if (d.t < semente.t || !Number.isFinite(d.fecho) || d.fecho <= 0) continue;
    if (pendente) executar(i);
    const comprado = btc > 0;
    const procuraHoje = procurando;
    let refHoje: number | null = null;
    let nivelHoje: number | null = null;
    // A compra parada desta vela: armada no fechamento anterior, antes de a vela existir.
    const nivelCompra = procurando === "fundo" && d.t >= abre && !comprado ? compraParada() : NaN;
    const nivelVenda = procurando === "topo" && d.t >= abre ? vendaParada() : NaN;

    // O extremo confirmado foi desfeito: o fundo perdido com a carteira
    // comprada, ou o topo superado com ela vendida. A busca do mesmo extremo
    // recomeça HOJE — é o candidato andando para frente.
    if (ancora.tipo === "fundo" && procurando === "topo" && comprado && d.fecho < ancora.preco) {
      ordenar(d, "fundo falso", false, { regra: "fundo falso", extremo: { t: ancora.t, preco: ancora.preco }, nivel: ancora.preco, fecho: d.fecho, ema: ema[i], abriu: null });
      extremos.pop();
      const anterior = extremos.at(-1);
      ancora = anterior ? { t: anterior.t, preco: anterior.preco, tipo: "topo" } : { ...semente, tipo: "topo" };
      procurando = "fundo";
      abre = d.t;
      candidato = { t: d.t, preco: d.baixa };
    } else if (ancora.tipo === "topo" && procurando === "fundo" && !comprado && extremos.length > 0 && d.fecho > ancora.preco) {
      ordenar(d, "topo falso", true, { regra: "topo falso", extremo: { t: ancora.t, preco: ancora.preco }, nivel: ancora.preco, fecho: d.fecho, ema: ema[i], abriu: null });
      extremos.pop();
      const anterior = extremos.at(-1)!;
      ancora = { t: anterior.t, preco: anterior.preco, tipo: "fundo" };
      procurando = "topo";
      abre = d.t;
      candidato = { t: d.t, preco: d.alta };
    } else if (d.alta >= nivelCompra) {
      // A compra parada foi alcançada: executa no nível, ou na abertura se a
      // vela já abriu acima dele. O fundo confirmado é o candidato de ontem —
      // a mínima de hoje pode ter vindo antes ou depois, e a ordem estava lá.
      refHoje = candidato!.preco;
      nivelHoje = nivelCompra;
      executarParada(i, Math.min(d.alta, Math.max(abertura(dias, i), nivelCompra) * (1 + (regras.escorregada ?? 0))), anteriorT, {
        regra: "subida",
        extremo: { ...candidato! },
        nivel: nivelCompra,
        fecho: null,
        ema: i > 0 ? ema[i - 1] : NaN,
        abriu: abre,
      });
      confirmarFundo(d);
    } else if (d.baixa <= nivelVenda) {
      refHoje = candidato!.preco;
      nivelHoje = nivelVenda;
      if (comprado) {
        const p = Math.max(d.baixa, Math.min(abertura(dias, i), nivelVenda) * (1 - (regras.escorregada ?? 0)));
        caixa = btc * p * (1 - regras.custo);
        btc = 0;
        const motivo: MotivoMarca = { regra: "queda", extremo: { ...candidato! }, nivel: nivelVenda, fecho: null, ema: i > 0 ? ema[i - 1] : NaN, abriu: abre };
        marcas.push({ t: d.t, decidida: anteriorT, tipo: "venda", preco: p, patrimonio: caixa, parada: true, motivo });
      }
      confirmarTopo(d);
    } else if (d.t >= abre) {
      if (procurando === "fundo") {
        if (!candidato || d.baixa < candidato.preco) candidato = { t: d.t, preco: d.baixa };
        refHoje = candidato.preco;
        nivelHoje = regras.naVela && regras.compra === "subida" ? (Number.isFinite(nivelCompra) ? nivelCompra : null) : candidato.preco * (1 + regras.subidaConfirma);
        const subiu = d.fecho >= candidato.preco * (1 + regras.subidaConfirma);
        const acima = d.fecho > ema[i];
        let brusca = false;
        if (regras.capitulacao) {
          // Laço e não `Math.max(...)`: a armadilha nº 9.
          let pico = 0;
          for (let k = Math.max(0, i - regras.capitulacao.janela); k < i; k++) if (dias[k].fecho > pico) pico = dias[k].fecho;
          brusca = pico > 0 && d.fecho <= pico * (1 - regras.capitulacao.queda);
        }
        if (brusca || (regras.compra === "subida" ? subiu : regras.compra === "media" ? acima : subiu && acima)) {
          const regra = brusca && !(regras.compra === "subida" ? subiu : regras.compra === "media" ? acima : subiu && acima) ? "capitulacao" : regras.compra === "media" ? "media" : "subida";
          const nivel = regra === "media" ? ema[i] : regra === "capitulacao" ? d.fecho : regras.compra === "ambos" ? Math.max(candidato.preco * (1 + regras.subidaConfirma), ema[i]) : candidato.preco * (1 + regras.subidaConfirma);
          ordenar(d, "compra", true, { regra, extremo: { ...candidato }, nivel, fecho: d.fecho, ema: ema[i], abriu: abre });
          confirmarFundo(d);
        }
      } else {
        if (!candidato || d.alta > candidato.preco) candidato = { t: d.t, preco: d.alta };
        refHoje = candidato.preco;
        const porQueda = candidato.preco * (1 - regras.quedaConfirma);
        nivelHoje = regras.venda === "queda" ? porQueda : regras.venda === "media" ? ema[i] : Number.isFinite(ema[i]) ? Math.max(porQueda, ema[i]) : porQueda;
        const caiu = d.fecho <= porQueda;
        const abaixo = d.fecho < ema[i];
        if (regras.venda === "queda" ? caiu : regras.venda === "media" ? abaixo : caiu || abaixo) {
          // Com os dois sinais no mesmo fechamento, vale a queda de 20%: é a regra do post.
          const regra = regras.venda === "media" || (regras.venda === "primeiro" && !caiu) ? "media" : "queda";
          if (btc > 0) ordenar(d, "venda", false, { regra, extremo: { ...candidato }, nivel: regra === "media" ? ema[i] : porQueda, fecho: d.fecho, ema: ema[i], abriu: abre });
          confirmarTopo(d);
        }
      }
    }
    anteriorT = d.t;
    curva.push({ t: d.t, patrimonio: caixa + btc * d.fecho });
    // O que a carteira vai segurar amanhã: a posição de hoje, ou a da ordem pendente.
    const p = pendente as { compra: boolean } | null;
    const amanhaComprado = p ? p.compra : btc > 0;
    const busca = !amanhaComprado && procurando === "fundo" && ancora.tipo === "topo" ? ancora.t : null;
    linha.push({ t: d.t, fecho: d.fecho, comprado: btc > 0, topo: busca !== null && extremos.length > 0 ? busca : null, busca, procura: procuraHoje, ref: refHoje, nivel: nivelHoje });
  }

  const ultimo = dias.at(-1)!;
  const aberta = ultimo.t >= abre && candidato;
  // O gatilho de hoje é o preço de fechamento que dispara a regra. Com a média
  // na regra, ele vira o mais exigente (compra) ou o mais próximo (venda) dos dois.
  const emaHoje = ema.at(-1) ?? NaN;
  const porPreco = aberta && candidato ? candidato.preco * (procurando === "fundo" ? 1 + regras.subidaConfirma : 1 - regras.quedaConfirma) : null;
  const gatilho =
    porPreco === null
      ? null
      : procurando === "fundo"
        ? regras.compra === "subida" ? porPreco : regras.compra === "media" ? emaHoje : Math.max(porPreco, emaHoje)
        : regras.venda === "queda" ? porPreco : regras.venda === "media" ? emaHoje : Math.max(porPreco, emaHoje);
  const estado: EstadoAtual = {
    procurando,
    comprado: btc > 0,
    ancora,
    abre,
    candidato: aberta ? candidato : null,
    gatilho,
    desfaz: ancora.preco,
    // Procurando fundo, a venda seguinte é o fundo (ainda por vir) + 1.064; sem
    // fundo confirmado, a melhor estimativa é contar do candidato de hoje.
    depois:
      procurando === "fundo"
        ? (aberta && candidato ? candidato.t : abre) + diasAte("topo") * DIA
        : abre + regras.antecedencia * DIA + diasAte("fundo") * DIA,
    ema: emaHoje,
    pendente: pendente ? { tipo: (pendente as { tipo: TipoMarca }).tipo, decidida: (pendente as { decidida: number }).decidida, precoDecisao: (pendente as { precoDecisao: number }).precoDecisao } : null,
    parada: (() => {
      // Com ordem pendente a posição já muda na abertura; a parada é a do estado depois dela.
      const vaiComprado = pendente ? (pendente as { compra: boolean }).compra : btc > 0;
      const c = procurando === "fundo" && !vaiComprado ? compraParada() : NaN;
      return Number.isFinite(c) ? { tipo: "compra" as const, nivel: c, armada: ultimo.t } : null;
    })(),
  };
  return { marcas, extremos, curva, estado, final: caixa + btc * ultimo.fecho, dias: linha };
}

/**
 * O post ao pé da letra: a partir da semente, compra em +364 dias, vende em
 * +1.064 dias depois da compra, e assim por diante — só calendário, sem olhar
 * o preço. É a régua que mostra o que a correção pelo preço acrescenta.
 */
export function simularCalendario(dias: DiaBtc[], regras: RegrasCiclo = REGRAS_CICLO, semente = SEMENTE): Resultado {
  let caixa = CAPITAL_INICIAL;
  let btc = 0;
  const marcas: Marca[] = [];
  const curva: Resultado["curva"] = [];
  let proxima = semente.t + regras.diasAteFundo * DIA;
  let compra = true;
  // A data do calendário é conhecida com anos de antecedência: a ordem fica
  // pronta para a abertura do dia, sem esperar fechamento nenhum.
  for (let i = 0; i < dias.length; i++) {
    const d = dias[i];
    if (d.t < semente.t || !Number.isFinite(d.fecho) || d.fecho <= 0) continue;
    if (d.t >= proxima) {
      const p = abertura(dias, i);
      if (compra) {
        btc = (caixa * (1 - regras.custo)) / p;
        caixa = 0;
      } else {
        caixa = btc * p * (1 - regras.custo);
        btc = 0;
      }
      marcas.push({ t: d.t, decidida: proxima, tipo: compra ? "compra" : "venda", preco: p, patrimonio: caixa + btc * p });
      proxima += (compra ? regras.diasAteTopo : regras.diasAteFundo) * DIA;
      compra = !compra;
    }
    curva.push({ t: d.t, patrimonio: caixa + btc * d.fecho });
  }
  const ultimo = dias.at(-1)!;
  return {
    marcas,
    extremos: [],
    curva,
    estado: {
      procurando: compra ? "fundo" : "topo",
      comprado: btc > 0,
      ancora: { t: marcas.at(-1)?.t ?? semente.t, preco: marcas.at(-1)?.preco ?? semente.preco, tipo: compra ? "topo" : "fundo" },
      abre: proxima,
      candidato: null,
      gatilho: null,
      desfaz: NaN,
      depois: proxima + (compra ? regras.diasAteTopo : regras.diasAteFundo) * DIA,
      ema: NaN,
    },
    final: caixa + btc * ultimo.fecho,
  };
}

/**
 * A média sozinha, sem calendário: comprado no fechamento acima da EMA,
 * vendido no fechamento abaixo. É a régua do "não precisa do padrão, a EMA 200
 * já faz isso" — e não faz: 114 operações desde 2013 e, de 2020 em diante,
 * menos que segurar.
 */
export function simularMedia(dias: DiaBtc[], n = REGRAS_CICLO.emaDias, custo = REGRAS_CICLO.custo, semente = SEMENTE): Resultado["curva"] & { operacoes?: number } {
  const ema = emaDiaria(dias, n);
  let caixa = CAPITAL_INICIAL;
  let btc = 0;
  let operacoes = 0;
  const curva: Resultado["curva"] = [];
  let querComprado = false;
  for (let i = 0; i < dias.length; i++) {
    const d = dias[i];
    if (d.t < semente.t || !Number.isFinite(d.fecho) || d.fecho <= 0) continue;
    // A ordem de ontem sai na abertura de hoje.
    if (querComprado !== btc > 0) {
      const p = abertura(dias, i);
      if (btc > 0) {
        caixa = btc * p * (1 - custo);
        btc = 0;
      } else {
        btc = (caixa * (1 - custo)) / p;
        caixa = 0;
      }
      operacoes++;
    }
    if (Number.isFinite(ema[i])) querComprado = d.fecho > ema[i];
    curva.push({ t: d.t, patrimonio: caixa + btc * d.fecho });
  }
  return Object.assign(curva, { operacoes });
}

/** Comprar na semente e não vender nunca: a régua que as duas precisam bater. */
export function simularSegurar(dias: DiaBtc[], custo = REGRAS_CICLO.custo, semente = SEMENTE): Resultado["curva"] {
  const i0 = dias.findIndex((d) => d.t >= semente.t && Number.isFinite(d.fecho) && d.fecho > 0);
  if (i0 < 0) return [];
  const primeiro = dias[i0];
  const btc = (CAPITAL_INICIAL * (1 - custo)) / abertura(dias, i0);
  return dias.filter((d) => d.t >= primeiro.t && Number.isFinite(d.fecho) && d.fecho > 0).map((d) => ({ t: d.t, patrimonio: btc * d.fecho }));
}

/** A maior queda do patrimônio, de pico a vale, em fração (negativa). */
export function quedaMaxima(curva: { patrimonio: number }[]): number {
  let pico = -Infinity;
  let pior = 0;
  for (const p of curva) {
    if (p.patrimonio > pico) pico = p.patrimonio;
    const q = p.patrimonio / pico - 1;
    if (q < pior) pior = q;
  }
  return pior;
}

/**
 * Os dias de velas da Bitstamp, no formato deste módulo — SÓ OS FECHADOS: a
 * vela de hoje, ainda aberta, sai. `agora` em segundos; a página e os scripts
 * passam o relógio, os testes passam o que quiserem.
 */
export function diasDasVelas(velas: { time: number; open?: number; high: number; low: number; close: number; volume?: number }[], agora = Date.now() / 1000): DiaBtc[] {
  return velas.filter((v) => v.time + DIA <= agora).map((v) => ({ t: v.time, abre: v.open, alta: v.high, baixa: v.low, fecho: v.close, volume: v.volume }));
}

/** Os retornos de cada perna (compra → venda) do resultado, em fração. */
export function pernas(marcas: Marca[]): { de: Marca; ate: Marca | null; retorno: number }[] {
  const saida: { de: Marca; ate: Marca | null; retorno: number }[] = [];
  for (let i = 0; i < marcas.length; i++) {
    const m = marcas[i];
    if (m.tipo !== "compra" && m.tipo !== "topo falso") continue;
    const ate = marcas[i + 1] ?? null;
    saida.push({ de: m, ate, retorno: ate ? ate.patrimonio / m.patrimonio - 1 : NaN });
  }
  return saida;
}

/**
 * A PERNA VENDIDA (25/11/2026), a pedido: "pegar uma queda bruta seguida, tipo
 * de 85 mil para 55 mil praticamente em linha reta [...] não precisa acertar
 * topo ou fundo, e sim preços bons e maximizar o lucro. Mas de forma realista".
 *
 * Por cima da versão que se corrige: onde ela está em CAIXA depois de um topo
 * confirmado, a carteira fica VENDIDA no perpétuo. "urso" vende desde a venda do
 * topo; "capitulação" só a partir de `inicioDias` depois do topo, que é onde a
 * pergunta do pedido mora — a última perna, perto da data dos 364. A vendida
 * fecha quando a regra compra (fundo confirmado) ou recompra (topo falso).
 *
 * O que é realista aqui, e o que é suposição:
 * - perpétuo com margem isolada de todo o patrimônio e `alavancagem` sobre
 *   ela; liquida quando a margem que sobra não cobre a manutenção de 0,5% do
 *   nocional, e liquidado é patrimônio ZERO, não um número negativo;
 * - `custoLado` sobre o nocional na entrada e na saída (taxa + escorregada);
 * - o financiamento REAL do BTCUSDT da Binance desde 10/09/2019, em `taxaDia`
 *   (positivo = o vendido recebe). ANTES disso não havia perpétuo de BTC na
 *   Binance, e os ursos de 2014 e 2018 recebem a suposição do pior caso que a
 *   chamada passar — a medição usa o vendido PAGANDO 0,01% a cada 8 h;
 * - opera no fechamento do dia, como a comprada.
 *
 * Unidades: `inicioDias` em DIAS desde o topo confirmado; `custoLado`, fração
 * do NOCIONAL; `taxaDia(t)`, fração do nocional por DIA, `t` em SEGUNDOS.
 */
export interface RegrasVendida {
  modo: "urso" | "capitulacao";
  inicioDias: number;
  /** Só vende se o fechamento estiver abaixo da EMA da regra (não vende repique). */
  soAbaixoDaEma: boolean;
  alavancagem: number;
  custoLado: number;
}

export const REGRAS_VENDIDA: RegrasVendida = { modo: "urso", inicioDias: 0, soAbaixoDaEma: false, alavancagem: 1, custoLado: 0.001 };

export interface PernaVendida {
  de: number;
  ate: number | null;
  entrada: number;
  saida: number;
  /** Fração do patrimônio ganha (negativa = perdida) na perna. */
  retorno: number;
  /** O pior momento: quanto o preço chegou ACIMA da entrada, em fração do preço. */
  piorContra: number;
  financiamento: number;
  liquidada: boolean;
}

export function simularComVendida(
  dias: DiaBtc[],
  regras: RegrasCiclo = REGRAS_CICLO,
  vendida: RegrasVendida = REGRAS_VENDIDA,
  taxaDia: (t: number) => number = () => 0,
  semente = SEMENTE,
): { curva: Resultado["curva"]; pernas: PernaVendida[]; final: number; base: Resultado } {
  const base = simularAdaptativo(dias, regras, semente);
  const linha = base.dias ?? [];
  const ema = emaDiaria(dias, regras.emaDias);
  const emaDe = new Map(dias.map((d, i) => [d.t, ema[i]]));
  const porT = new Map(dias.map((d) => [d.t, d]));
  const MANUTENCAO = 0.005;

  // A comprada vale o que ela vale na curva da base; a vendida é escalada sobre
  // ela: o patrimônio é a base × o quanto as vendidas multiplicaram até ali.
  let fator = 1;
  const curva: Resultado["curva"] = [];
  const pernas: PernaVendida[] = [];
  let aberta: { de: number; entrada: number; margem: number; qtd: number; fin: number; pior: number } | null = null;

  const fechar = (t: number, preco: number, liquidada: boolean) => {
    const a = aberta!;
    const nocional = a.qtd * preco;
    const sobra = liquidada ? 0 : Math.max(0, a.margem + a.qtd * (a.entrada - preco) + a.fin - nocional * vendida.custoLado);
    const retorno = sobra - 1; // a margem inicial é 1 (o patrimônio todo)
    fator *= 1 + retorno;
    pernas.push({ de: a.de, ate: t, entrada: a.entrada, saida: preco, retorno, piorContra: a.pior / a.entrada - 1, financiamento: a.fin, liquidada });
    aberta = null;
  };

  const indice = new Map(dias.map((d, i) => [d.t, i]));
  // A compra parada (`naVela`) fecha a vendida junto, no mesmo preço e na
  // mesma vela: a ordem no livro é uma só, do tamanho das duas.
  const paradas = new Map(base.marcas.filter((m) => m.parada).map((m) => [m.t, m]));
  for (let i = 0; i < linha.length; i++) {
    const l = linha[i];
    const d = porT.get(l.t);
    // O que se segura HOJE foi decidido até o fechamento de ONTEM: a vendida lê
    // o estado da véspera e sai (ou entra) na abertura de hoje.
    const ontem = i > 0 ? linha[i - 1] : null;
    const parada = paradas.get(l.t);
    const querVendida =
      ontem !== null &&
      !l.comprado &&
      ontem.topo !== null &&
      (vendida.modo === "urso" || l.t >= ontem.topo + vendida.inicioDias * DIA) &&
      (!vendida.soAbaixoDaEma || ontem.fecho < (emaDe.get(ontem.t) ?? NaN));
    const precoAbre = abertura(dias, indice.get(l.t)!);
    const preco = parada ? parada.preco : precoAbre;
    if (aberta && !querVendida) fechar(l.t, preco, false);
    else if (!aberta && querVendida && fator > 0) {
      const nocional = vendida.alavancagem; // sobre a margem 1
      aberta = { de: l.t, entrada: preco, margem: 1 - nocional * vendida.custoLado, qtd: nocional / preco, fin: 0, pior: preco };
    }
    // O dia: a vendida aberta paga ou recebe o financiamento e pode ser liquidada pela máxima.
    if (aberta) {
      const a: NonNullable<typeof aberta> = aberta;
      a.fin += a.qtd * l.fecho * taxaDia(l.t);
      a.pior = Math.max(a.pior, d?.alta ?? l.fecho);
      const nocionalPior = a.qtd * a.pior;
      if (a.margem + a.qtd * (a.entrada - (d?.alta ?? l.fecho)) + a.fin < MANUTENCAO * nocionalPior) {
        fechar(l.t, d?.alta ?? l.fecho, true);
      }
    }
    // O patrimônio do dia: a base escalada pelo que as vendidas fizeram, mais a aberta marcada.
    let marcaAberta = 1;
    if (aberta) {
      const a: NonNullable<typeof aberta> = aberta;
      marcaAberta = Math.max(0, a.margem + a.qtd * (a.entrada - l.fecho) + a.fin);
    }
    curva.push({ t: l.t, patrimonio: base.curva[i].patrimonio * fator * marcaAberta });
  }
  if (aberta) {
    const a: NonNullable<typeof aberta> = aberta;
    const u = linha.at(-1)!;
    pernas.push({ de: a.de, ate: null, entrada: a.entrada, saida: u.fecho, retorno: a.margem + a.qtd * (a.entrada - u.fecho) + a.fin - 1, piorContra: a.pior / a.entrada - 1, financiamento: a.fin, liquidada: false });
  }
  return { curva, pernas, final: curva.at(-1)?.patrimonio ?? NaN, base };
}

/**
 * O financiamento por dia, de uma lista de cobranças `{t (ms), r}` da Binance,
 * com a suposição `antes` (fração por dia) para os dias sem perpétuo. Positivo =
 * o vendido recebe.
 */
export function financiamentoDiario(cobrancas: { t: number; r: number }[], antes: number): (t: number) => number {
  const porDia = new Map<number, number>();
  for (const c of cobrancas) {
    const dia = Math.floor(c.t / 1000 / DIA) * DIA;
    porDia.set(dia, (porDia.get(dia) ?? 0) + c.r);
  }
  const inicio = cobrancas.length ? Math.floor(cobrancas[0].t / 1000 / DIA) * DIA + DIA : Infinity;
  return (t: number) => (t < inicio ? antes : porDia.get(Math.floor(t / DIA) * DIA) ?? 0);
}

/**
 * DATAS FIXAS (25/11/2026), a pedido: "fazendo uma média ± dos topos e fundos,
 * comprando perto do fundo e vendendo perto do topo, quanto daria?".
 *
 * Uma agenda de datas com a exposição desejada em cada uma — +1 todo em BTC, 0
 * em caixa, −1 vendido 1x no perpétuo —, e a carteira se ajusta a ela na
 * ABERTURA do primeiro dia na data ou depois dela. Entre duas datas as
 * UNIDADES ficam paradas (nada de rebalancear todo dia, que ninguém faz): a
 * conta é caixa + BTC × preço − vendido × preço, e o vendido recebe o
 * financiamento `taxaDia` sobre o nocional. Liquida, como na vendida, quando o
 * patrimônio não cobre 0,5% do nocional vendido.
 *
 * Unidades: `alvo` é fração do PATRIMÔNIO (−1 a +1); `t` em SEGUNDOS.
 */
/**
 * Uma data da agenda: a exposição `alvo` a partir de `t`. Com `preco`, a ordem
 * é PARADA — executa dentro da vela de `t` nesse preço, que tem de estar entre
 * a mínima e a máxima dela; sem ele, ou fora da vela, sai na abertura.
 */
export interface ItemDaAgenda {
  t: number;
  alvo: number;
  preco?: number;
}

export function simularExposicao(
  dias: DiaBtc[],
  agenda: ItemDaAgenda[],
  taxaDia: (t: number) => number = () => 0,
  custo = REGRAS_CICLO.custo,
  inicio = SEMENTE.t,
): { curva: Resultado["curva"]; final: number; operacoes: Ordem[] } {
  const fila = [...agenda].sort((a, b) => a.t - b.t);
  let caixa = CAPITAL_INICIAL;
  let comprado = 0;
  let vendido = 0;
  let k = 0;
  const curva: Resultado["curva"] = [];
  const operacoes: Ordem[] = [];
  let alvoAtual = 0;
  for (let i = 0; i < dias.length; i++) {
    const d = dias[i];
    if (d.t < inicio || !Number.isFinite(d.fecho) || d.fecho <= 0) continue;
    // A ordem sai na ABERTURA: a data da agenda é o dia em que ela já pode ser
    // dada (a de uma decisão de fechamento é o dia seguinte a ela).
    // Várias datas vencidas no mesmo dia (a agenda começa antes da moeda existir,
    // ou três parcelas que esperavam o extremo ser conhecido) valem como UMA
    // ordem, a da última: ninguém compra, vende e recompra no mesmo fechamento.
    let ultimaVencida = -1;
    while (k < fila.length && fila[k].t <= d.t) ultimaVencida = k++;
    // A ordem parada do dia sai no preço dela, se a vela passou por ele; o resto, na abertura.
    const pp = ultimaVencida >= 0 ? fila[ultimaVencida].preco : undefined;
    const p = pp !== undefined && fila[ultimaVencida].t === d.t && pp >= d.baixa && pp <= d.alta ? pp : abertura(dias, i);
    const patrimonio = caixa + comprado * p - vendido * p;
    // Conta liquidada (patrimônio zero) não opera mais: as ordens vencidas passam.
    if (ultimaVencida >= 0 && patrimonio > 0) {
      const alvo = fila[ultimaVencida].alvo;
      // A taxa sai do patrimônio ANTES de dimensionar a ordem: sem isso, comprar
      // "todo o patrimônio" deixava o caixa em −0,1% — alavancagem que ninguém
      // escolheu, e que o motor da vendida não tem.
      const liquido = patrimonio / (1 + custo * Math.abs(alvo - alvoAtual));
      const novoComprado = (Math.max(0, alvo) * liquido) / p;
      const novoVendido = (Math.max(0, -alvo) * liquido) / p;
      const giro = (Math.abs(novoComprado - comprado) + Math.abs(novoVendido - vendido)) * p;
      caixa += (comprado - novoComprado) * p - (vendido - novoVendido) * p - giro * custo;
      if (alvo !== alvoAtual) {
        operacoes.push({
          t: d.t,
          de: alvoAtual,
          alvo,
          preco: p,
          compradoAntes: comprado,
          compradoDepois: novoComprado,
          vendidoAntes: vendido,
          vendidoDepois: novoVendido,
          custo: giro * custo,
          patrimonio: caixa + novoComprado * p - novoVendido * p,
        });
      }
      comprado = novoComprado;
      vendido = novoVendido;
      alvoAtual = alvo;
    }
    if (vendido > 0) {
      caixa += vendido * d.fecho * taxaDia(d.t);
      // A liquidação pela máxima do dia, como em `simularComVendida`.
      const pior = Math.max(d.fecho, d.alta);
      if (caixa + comprado * pior - vendido * pior < 0.005 * vendido * pior) {
        caixa = 0;
        comprado = 0;
        vendido = 0;
      }
    }
    curva.push({ t: d.t, patrimonio: Math.max(0, caixa + comprado * d.fecho - vendido * d.fecho) });
  }
  return { curva, final: curva.at(-1)?.patrimonio ?? NaN, operacoes };
}

/**
 * Uma ordem da carteira, para a tela mostrar como ela seria dada na corretora:
 * a data e o preço da abertura em que saiu, o que mudou nas unidades e o
 * patrimônio depois. `de` e `alvo` em fração do PATRIMÔNIO (−1 a +1);
 * quantidades em UNIDADES da moeda; `custo` e `patrimonio`, DÓLARES.
 */
export interface Ordem {
  t: number;
  de: number;
  alvo: number;
  preco: number;
  compradoAntes: number;
  compradoDepois: number;
  vendidoAntes: number;
  vendidoDepois: number;
  custo: number;
  patrimonio: number;
}

/**
 * A exposição diária da publicada — +1 comprado à vista, −1 vendido 1x no
 * perpétuo, 0 caixa —, como agenda para `simularExposicao`. É o que permite
 * aplicar as datas do BTC a outra moeda, ou montar o livro de ordens: as
 * mesmas decisões, contadas em unidades. `soComprada` troca a vendida por
 * caixa (a carteira só à vista). A data de cada mudança é a do dia em que a
 * posição passou a ser segurada — a abertura seguinte à decisão.
 */
export function agendaDaPublicada(r: ReturnType<typeof simularComVendida>, soComprada = false): ItemDaAgenda[] {
  const ultimo = r.base.dias?.at(-1)?.t ?? -Infinity;
  const vendidas = r.pernas.filter((p) => p.retorno !== 0 || p.ate === null);
  // A mudança que veio de uma ordem parada sai no preço dela, dentro da vela.
  const paradas = new Map(r.base.marcas.filter((m) => m.parada).map((m) => [m.t, m.preco]));
  const agenda: ItemDaAgenda[] = [];
  let anterior = NaN;
  for (const l of r.base.dias ?? []) {
    const vendido = !soComprada && vendidas.some((p) => l.t >= p.de && l.t < (p.ate ?? ultimo + 1));
    const alvo = l.comprado ? 1 : vendido ? -1 : 0;
    if (alvo !== anterior) {
      const preco = paradas.get(l.t);
      agenda.push(preco === undefined ? { t: l.t, alvo } : { t: l.t, alvo, preco });
    }
    anterior = alvo;
  }
  return agenda;
}

/**
 * As decisões do BTC aplicadas a OUTRA moeda. A compra parada do BTC executou no
 * meio da vela, e o preço da outra moeda naquela hora não está nas velas
 * diárias: nela, a ordem sai na abertura SEGUINTE — o primeiro preço conhecido
 * depois do disparo. A abertura do próprio dia seria comprar antes de o BTC
 * chegar ao nível.
 */
export function agendaParaOutraMoeda(r: ReturnType<typeof simularComVendida>, soComprada = false): ItemDaAgenda[] {
  return agendaDaPublicada(r, soComprada).map((x) => (x.preco === undefined ? x : { t: x.t + DIA, alvo: x.alvo }));
}

/**
 * A agenda das datas fixas. `ancoras` são os extremos de que cada contagem parte
 * (com o dia em cujo FECHAMENTO ele passou a ser conhecido), e cada um marca o seguinte:
 * topo + `ateFundo` dias é a data de compra, fundo + `ateTopo` a de venda. A
 * troca é feita em `parcelas` iguais, espalhadas de −`faixa` a +`faixa` dias da
 * data; parcela que cairia antes de o extremo ser conhecido sai no dia em que
 * ele é conhecido. `vendida` leva a venda até −1 em vez de 0.
 */
export function agendaDasDatas(
  ancoras: { tipo: "fundo" | "topo"; t: number; conhecidoEm: number }[],
  o: { ateFundo: number | ((i: number) => number); ateTopo: number | ((i: number) => number); faixa: number; parcelas: number; vendida: boolean },
): { t: number; alvo: number }[] {
  const agenda: { t: number; alvo: number }[] = [];
  let iFundo = 0;
  let iTopo = 0;
  for (const a of ancoras) {
    const compra = a.tipo === "topo";
    const dias = compra
      ? typeof o.ateFundo === "number" ? o.ateFundo : o.ateFundo(iFundo++)
      : typeof o.ateTopo === "number" ? o.ateTopo : o.ateTopo(iTopo++);
    const centro = a.t + dias * DIA;
    // A primeira compra sai do caixa: antes da primeira âncora não há vendida aberta.
    const de = compra ? (o.vendida && agenda.length > 0 ? -1 : 0) : 1;
    const ate = compra ? 1 : o.vendida ? -1 : 0;
    for (let k = 1; k <= o.parcelas; k++) {
      const desvio = o.parcelas === 1 ? 0 : -o.faixa + (2 * o.faixa * (k - 1)) / (o.parcelas - 1);
      // O extremo é conhecido no FECHAMENTO de `conhecidoEm`: a parcela sai, no mais cedo, na abertura seguinte.
      agenda.push({ t: Math.max(a.conhecidoEm + DIA, centro + desvio * DIA), alvo: de + ((ate - de) * k) / o.parcelas });
    }
  }
  return agenda;
}

/**
 * A ZONA DO FUNDO (04/12/2026), a pedido: "entrar na candle, seja fear index,
 * notícia ruim, EMA 200 sendo rompida, ou todos juntos no período perto do
 * algoritmo de 364 dias; se não tiver nenhum desse nesse período, espera até
 * aparecer [...] não precisa acertar o fundo, e sim próximo dele".
 *
 * Por cima da publicada: a zona abre em topo + `diasAteFundo` − `antecedencia`
 * (o topo de que a busca do fundo conta, a semente inclusive) e fica aberta até
 * a publicada comprar. Dentro dela, a primeira vez que os gatilhos disparam, a
 * carteira compra tudo (e fecha a vendida) e SEGURA até a publicada confirmar o
 * fundo; daí em diante as duas são a mesma. Sem gatilho, ela espera — e a
 * compra da publicada continua valendo, então "esperar até aparecer" nunca
 * passa da confirmação dos 20%.
 *
 * Cada gatilho é uma ordem que um trader deixa no livro ANTES de a vela abrir,
 * com o que o último fechamento já diz:
 *
 * - `medo`: o índice de medo e ganância da VÉSPERA (o de D sai às 00h UTC de
 *   D, `scripts/baixar-medo.mts`) até este valor → compra na abertura;
 * - `queda` (a "notícia ruim" que se mede sem escolher a notícia depois): ordem
 *   limitada a `queda` abaixo do fechamento da véspera;
 * - `longe`: ordem limitada a `longe` abaixo da EMA da véspera;
 * - `rompe`: com o fechamento da véspera abaixo da EMA, ordem parada nela — a
 *   EMA rompida para cima.
 *
 * A limitada só executa se a mínima passar do nível em `TOQUE_LIMITADA`
 * (encostar não garante a fila), no nível ou na abertura que já abre abaixo;
 * a parada executa com a escorregada da regra. `modo` "todos" exige que cada
 * gatilho tenha disparado nos últimos `janela` dias, e compra quando o último
 * dispara. O medo compra na abertura, antes de tudo — com "todos", só se os
 * outros já tinham disparado; senão quem completa é uma ordem da vela, no
 * preço dela. Duas da vela valem o MAIOR preço, porque a vela não diz a ordem
 * (com duas limitadas a mais alta é tocada primeiro: em "qualquer" é ela; em
 * "todos" o certo seria a mais baixa, e o maior fica do lado contra).
 *
 * E os três de 04/12 (Emenda 6 do pré-registro, `lib/sinaisDoFundo.ts`):
 *
 * - `cvdd`: ordem limitada no CVDD do fechamento da véspera × (1 + cvdd);
 * - `volume`: o volume da véspera ≥ `volume` × a média dos 30 dias antes dela
 *   → compra na abertura, como o medo (só se sabe no fechamento);
 * - `percentil`: ordem limitada no preço do percentil `percentil` da lei de
 *   potência ajustada até a véspera.
 *
 * Unidades: `medo` de 0 a 100; `queda`, `longe` e `cvdd`, frações do PREÇO;
 * `volume`, MÚLTIPLO da média; `percentil`, FRAÇÃO (0,02 é o percentil 2);
 * `antecedencia` e `janela`, DIAS.
 */
export interface RegrasZona {
  antecedencia: number;
  medo?: number;
  queda?: number;
  longe?: number;
  rompe?: boolean;
  cvdd?: number;
  volume?: number;
  percentil?: number;
  modo: "qualquer" | "todos";
  janela: number;
}

/**
 * De onde a zona lê o que não está nas velas. Cada uma devolve indefinido
 * quando não sabe — e "não sei" não dispara, não vira zero.
 */
export interface FontesZona {
  /** O índice de medo do dia `t` (sai às 00h UTC de `t`). */
  medo?: (t: number) => number | undefined;
  /** O CVDD no fechamento do dia `t`, em DÓLARES. */
  cvdd?: (t: number) => number | undefined;
  /** O volume do dia `t` como múltiplo da média dos 30 dias antes. */
  volume?: (t: number) => number | undefined;
  /** O preço da linha do percentil `p` no dia `t`, pelo ajuste feito até a véspera. */
  percentil?: (t: number, p: number) => number | null | undefined;
}

/**
 * A única da zona que passou no critério da Emenda 6 (04/12): ordem limitada no
 * CVDD da véspera + 10%, de 3% a 10% com platô. Nos fundos fechados, +6,9%,
 * +20,5% e +14,5% à vista contra a publicada — mas em 2018 e 2022 ela comprou
 * no primeiro dia da zona, porque o preço já estava perto do CVDD quando a data
 * chegou; o mérito próprio dela é 2015 (esperou até o dia do fundo) e o fundo
 * de agora (esperou os US$ 54 mil enquanto o medo comprou a 68). E o CVDD foi
 * calibrado pelo autor olhando os fundos anteriores: 2015 e 2018 estão dentro
 * da amostra dele.
 */
export const ZONA_CVDD: RegrasZona = { antecedencia: 0, cvdd: 0.1, modo: "qualquer", janela: 0 };

/**
 * As da tela, com os números redondos do pedido e não os melhores da grade —
 * as seis de 03/12 e as cinco de 04/12: "medo extremo" é o rótulo do próprio índice (0 a 24), a queda de 10%
 * num dia é a "notícia ruim" que se mede, e a EMA 200 entra das duas formas —
 * rompida para cima e 30% abaixo dela. A medição (`npm run medir-ciclo`) roda
 * estas e a grade em volta delas.
 */
export const ZONAS_DO_FUNDO: { nome: string; zona: RegrasZona }[] = [
  { nome: "medo extremo (índice ≤ 24)", zona: { antecedencia: 0, medo: 24, modo: "qualquer", janela: 0 } },
  { nome: "queda de 10% no dia", zona: { antecedencia: 0, queda: 0.1, modo: "qualquer", janela: 0 } },
  { nome: "EMA 200 rompida para cima", zona: { antecedencia: 0, rompe: true, modo: "qualquer", janela: 0 } },
  { nome: "30% abaixo da EMA 200", zona: { antecedencia: 0, longe: 0.3, modo: "qualquer", janela: 0 } },
  { nome: "qualquer um dos quatro", zona: { antecedencia: 0, medo: 24, queda: 0.1, longe: 0.3, rompe: true, modo: "qualquer", janela: 0 } },
  { nome: "todos juntos em 30 dias: medo, queda e EMA −30%", zona: { antecedencia: 0, medo: 24, queda: 0.1, longe: 0.3, modo: "todos", janela: 30 } },
  // As cinco de 04/12 (Emenda 6), com os números redondos do post que as pediu.
  { nome: "perto do CVDD (até 10% acima)", zona: ZONA_CVDD },
  { nome: "volume de capitulação (5x a média de 30 dias)", zona: { antecedencia: 0, volume: 5, modo: "qualquer", janela: 0 } },
  { nome: "percentil 2 da lei de potência", zona: { antecedencia: 0, percentil: 0.02, modo: "qualquer", janela: 0 } },
  { nome: "CVDD, volume e percentil juntos em 7 dias", zona: { antecedencia: 0, cvdd: 0.1, volume: 5, percentil: 0.02, modo: "todos", janela: 7 } },
  { nome: "os três e o medo juntos em 7 dias", zona: { antecedencia: 0, medo: 24, cvdd: 0.1, volume: 5, percentil: 0.02, modo: "todos", janela: 7 } },
];

/** A limitada só conta como executada se a mínima passar do nível nesta fração do PREÇO. */
export const TOQUE_LIMITADA = 0.002;

export type GatilhoZona = "medo" | "queda" | "longe" | "rompe" | "cvdd" | "volume" | "percentil";

/** Os gatilhos que só se sabem no fechamento e compram na ABERTURA seguinte, antes de qualquer ordem da vela. */
const NA_ABERTURA: ReadonlySet<GatilhoZona> = new Set(["medo", "volume"]);

export interface EntradaZona {
  /** O dia da vela em que a compra executou. */
  t: number;
  preco: number;
  /** O gatilho que completou a compra. */
  gatilho: GatilhoZona;
  /** O topo de que a zona contou e o dia em que ela abriu. */
  topo: number;
  abriu: number;
}

export interface OrdemDaZona {
  gatilho: GatilhoZona;
  /** "abertura": o medo da véspera já decide; "limitada" e "parada": o nível no livro. */
  tipo: "abertura" | "limitada" | "parada";
  /** O nível em dólares (nulo no medo). */
  nivel: number | null;
  /** O medo do último dia fechado, que vale para a vela seguinte (só no medo). */
  medo?: number;
  /** O volume do último dia fechado como múltiplo da média (só no volume). */
  multiplo?: number;
  /** Se já dispara na vela seguinte (só os de abertura, medo e volume, sabem antes). */
  dispara?: boolean;
  /** O último disparo dentro da zona aberta, se houve. */
  ultimo?: { t: number; preco: number } | null;
}

export interface ZonaAgora {
  /** O dia em que a zona abriu (ou abre). */
  abre: number;
  topo: number;
  aberta: boolean;
  /** A compra que a zona já fez neste período, se fez. */
  entrada: EntradaZona | null;
  /** As ordens para a vela seguinte ao último fechamento (vazias se já comprou ou a zona não abriu). */
  ordens: OrdemDaZona[];
}

const DIA_ZONA = 86_400;

function gatilhosDa(z: RegrasZona): GatilhoZona[] {
  const g: GatilhoZona[] = [];
  if (z.medo !== undefined) g.push("medo");
  if (z.queda !== undefined) g.push("queda");
  if (z.longe !== undefined) g.push("longe");
  if (z.rompe) g.push("rompe");
  if (z.cvdd !== undefined) g.push("cvdd");
  if (z.volume !== undefined) g.push("volume");
  if (z.percentil !== undefined) g.push("percentil");
  return g;
}

/**
 * `r` é a publicada com a vendida (`simularComVendida`), com as mesmas `regras`;
 * `fontes` dá o que não está nas velas (`FontesZona`) — ou, como antes de
 * 04/12, só a função do medo.
 */
export function simularZona(
  dias: DiaBtc[],
  r: ReturnType<typeof simularComVendida>,
  fontesOuMedo: FontesZona | ((t: number) => number | undefined),
  zona: RegrasZona,
  regras: RegrasCiclo = REGRAS_CICLO,
): { entradas: EntradaZona[]; agenda: (soComprada?: boolean) => ItemDaAgenda[]; agora: ZonaAgora | null } {
  const fontes: FontesZona = typeof fontesOuMedo === "function" ? { medo: fontesOuMedo } : fontesOuMedo;
  const medoDe = (t: number) => fontes.medo?.(t);
  const linha = r.base.dias ?? [];
  const ema = emaDiaria(dias, regras.emaDias);
  const indice = new Map(dias.map((d, i) => [d.t, i]));
  const gatilhos = gatilhosDa(zona);
  const entradas: EntradaZona[] = [];
  const escorregada = regras.escorregada ?? 0;

  // O que cada gatilho faz na vela i, com o que o fechamento de i−1 já dizia: o preço, ou nulo.
  const dispara = (g: GatilhoZona, i: number): number | null => {
    const d = dias[i];
    const ontem = dias[i - 1];
    if (!ontem) return null;
    if (g === "medo") {
      const m = medoDe(d.t - DIA_ZONA);
      return m !== undefined && Number.isFinite(m) && m <= zona.medo! ? abertura(dias, i) : null;
    }
    if (g === "volume") {
      const m = fontes.volume?.(ontem.t);
      return m !== undefined && Number.isFinite(m) && m >= zona.volume! ? abertura(dias, i) : null;
    }
    if (g === "queda" || g === "longe" || g === "cvdd" || g === "percentil") {
      let nivel: number;
      if (g === "queda") nivel = ontem.fecho * (1 - zona.queda!);
      else if (g === "longe") nivel = ema[i - 1] * (1 - zona.longe!);
      else if (g === "cvdd") nivel = (fontes.cvdd?.(ontem.t) ?? NaN) * (1 + zona.cvdd!);
      else nivel = fontes.percentil?.(d.t, zona.percentil!) ?? NaN;
      return Number.isFinite(nivel) && d.baixa <= nivel * (1 - TOQUE_LIMITADA) ? Math.min(abertura(dias, i), nivel) : null;
    }
    const e = ema[i - 1];
    if (!(Number.isFinite(e) && ontem.fecho < e && d.alta >= e)) return null;
    return Math.min(d.alta, Math.max(abertura(dias, i), e) * (1 + escorregada));
  };

  let periodoTopo: number | null = null;
  let entrou = false;
  let ultimos = new Map<GatilhoZona, { i: number; preco: number }>();
  for (let k = 1; k < linha.length; k++) {
    const l = linha[k];
    const ontem = linha[k - 1];
    const i = indice.get(l.t);
    if (i === undefined) continue;
    // A zona é do período em que a publicada procura o fundo a partir de um topo.
    if (ontem.busca === null || l.comprado) {
      periodoTopo = null;
      entrou = false;
      ultimos = new Map();
      continue;
    }
    if (ontem.busca !== periodoTopo) {
      periodoTopo = ontem.busca;
      entrou = false;
      ultimos = new Map();
    }
    const abre = periodoTopo + (regras.diasAteFundo - zona.antecedencia) * DIA_ZONA;
    if (entrou || l.t < abre) continue;
    const hoje: { g: GatilhoZona; preco: number }[] = [];
    for (const g of gatilhos) {
      const p = dispara(g, i);
      if (p !== null) hoje.push({ g, preco: p });
    }
    if (hoje.length === 0) continue;
    const dentro = (mapa: Map<GatilhoZona, { i: number }>) => (g: GatilhoZona) => {
      const u = mapa.get(g);
      return u !== undefined && i - u.i <= zona.janela;
    };
    // O medo e o volume compram na ABERTURA, antes de qualquer ordem da vela ser
    // alcançada. Com "todos", só compram lá se os outros já tinham disparado; se
    // o que completa é uma ordem da vela, o preço é o dela.
    const abertosHoje = hoje.filter((h) => NA_ABERTURA.has(h.g));
    const naAbertura = new Map(ultimos);
    for (const h of abertosHoje) naAbertura.set(h.g, { i, preco: h.preco });
    for (const h of hoje) ultimos.set(h.g, { i, preco: h.preco });
    const completoNaAbertura = abertosHoje.length > 0 && (zona.modo === "qualquer" || gatilhos.every(dentro(naAbertura)));
    if (zona.modo === "todos" && !gatilhos.every(dentro(ultimos))) continue;
    // Sem compra na abertura, duas na mesma vela valem o maior preço, porque a vela não diz a ordem.
    const naVela = hoje.filter((h) => !NA_ABERTURA.has(h.g));
    const escolhido = completoNaAbertura ? abertosHoje[0] : naVela.reduce((a, b) => (b.preco > a.preco ? b : a));
    entradas.push({ t: l.t, preco: escolhido.preco, gatilho: escolhido.g, topo: periodoTopo, abriu: abre });
    entrou = true;
  }

  const agenda = (soComprada = false): ItemDaAgenda[] => {
    const publicada = agendaDaPublicada(r, soComprada);
    const porEntrada = new Map(entradas.map((e) => [e.t, e]));
    const saida: ItemDaAgenda[] = [];
    let k = 0;
    let alvoPub = 0;
    let precoPub: number | undefined;
    let zonaComprada = false;
    let anterior = NaN;
    for (const l of linha) {
      precoPub = undefined;
      while (k < publicada.length && publicada[k].t <= l.t) {
        alvoPub = publicada[k].alvo;
        precoPub = publicada[k].t === l.t ? publicada[k].preco : undefined;
        k++;
      }
      const e = porEntrada.get(l.t);
      if (e) zonaComprada = true;
      // Segura até a publicada comprar; daí em diante, a publicada.
      if (zonaComprada && l.comprado) zonaComprada = false;
      const alvo = zonaComprada ? 1 : alvoPub;
      if (alvo !== anterior) {
        const preco = e ? e.preco : precoPub;
        saida.push(preco === undefined ? { t: l.t, alvo } : { t: l.t, alvo, preco });
      }
      anterior = alvo;
    }
    return saida;
  };

  // O agora: a zona do período corrente e as ordens para a vela seguinte.
  let agora: ZonaAgora | null = null;
  const u = linha.at(-1);
  const iu = u ? indice.get(u.t) : undefined;
  if (u && iu !== undefined && u.busca !== null && !u.comprado) {
    const abre = u.busca + (regras.diasAteFundo - zona.antecedencia) * DIA_ZONA;
    const amanha = u.t + DIA_ZONA;
    const entrada = entradas.find((e) => e.topo === u.busca) ?? null;
    const ordens: OrdemDaZona[] = [];
    if (!entrada && amanha >= abre) {
      for (const g of gatilhos) {
        const ult = ultimos.get(g);
        const ultimo = ult && periodoTopo === u.busca ? { t: dias[ult.i].t, preco: ult.preco } : null;
        if (g === "medo") {
          const m = medoDe(u.t);
          ordens.push({ gatilho: g, tipo: "abertura", nivel: null, medo: m, dispara: m !== undefined && m <= zona.medo!, ultimo });
        } else if (g === "volume") {
          const m = fontes.volume?.(u.t);
          ordens.push({ gatilho: g, tipo: "abertura", nivel: null, multiplo: m, dispara: m !== undefined && m >= zona.volume!, ultimo });
        } else if (g === "queda") ordens.push({ gatilho: g, tipo: "limitada", nivel: u.fecho * (1 - zona.queda!), ultimo });
        else if (g === "longe") ordens.push({ gatilho: g, tipo: "limitada", nivel: ema[iu] * (1 - zona.longe!), ultimo });
        else if (g === "cvdd") {
          const c = fontes.cvdd?.(u.t);
          ordens.push({ gatilho: g, tipo: "limitada", nivel: c !== undefined && Number.isFinite(c) ? c * (1 + zona.cvdd!) : null, ultimo });
        } else if (g === "percentil") {
          const p = fontes.percentil?.(amanha, zona.percentil!);
          ordens.push({ gatilho: g, tipo: "limitada", nivel: p !== null && p !== undefined && Number.isFinite(p) ? p : null, ultimo });
        } else ordens.push({ gatilho: g, tipo: "parada", nivel: u.fecho < ema[iu] ? ema[iu] : null, ultimo });
      }
    }
    agora = { abre, topo: u.busca, aberta: amanha >= abre, entrada, ordens };
  }
  return { entradas, agenda, agora };
}
