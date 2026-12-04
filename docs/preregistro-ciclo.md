# Pré-registro: o padrão dos 1.064 / 364 dias do BTC (24/11/2026)

O pedido: pôr no algoritmo o padrão do post anônimo de 12/12/2023 (fundo → topo
em 1.064 dias, topo → fundo em 364), com uma versão que ajusta as datas pelo
preço, e uma carteira de US$ 10.000 comprando e vendendo nelas.

## O que já foi visto, e por isso não prova nada

Os 1.064 e 364 foram tirados dos ciclos de 2015–2022, e a regra foi rodada
sobre 2013–2026 antes deste texto. Em `npm run medir-ciclo` de 24/11/2026:

| | US$ 10.000 em 30/11/2013 | queda máxima |
|---|---|---|
| se corrige pelo preço (publicada) | US$ 43,4 mi | −62,5% |
| calendário do post | US$ 4,8 mi | −62,5% |
| comprar e segurar | US$ 537 mil | −84,9% |

A publicada é a 4ª de 64 variações (antecedência 0/30/60/90 dias × confirmação
de 10/20/30/50% para o fundo e para o topo); mediana US$ 13,7 mi, pior
US$ 3,3 mi, todas acima do segurar. Fora da amostra do post há uma decisão: a
venda de 17/11/2025 a US$ 92.102.

## A regra, congelada

`REGRAS_CICLO` em `lib/cicloBtc.ts`: a busca do fundo abre no topo confirmado
+ 364 dias, a do topo no fundo confirmado + 1.064; o candidato é o extremo
desde a abertura; confirma com 20% de volta no fechamento; o fechamento que
perde o fundo (ou supera o topo) confirmado desfaz a operação. Semente: o topo
de 30/11/2013. Custo de 0,1% por lado.

Mudar qualquer número disso depois de hoje é uma tentativa nova, e esta página
ganha uma emenda dizendo qual e por quê.

## O juiz

O ciclo que começa agora. Em 24/11/2026 a regra está em caixa, com o fundo
candidato em 21/11/2026 a US$ 55.081, e compra no fechamento acima de
US$ 66.098.

Entre uma compra e a venda seguinte a carteira é igual a "comprar e segurar" —
as duas estão 100% em BTC. O que a regra acrescenta é só o tempo FORA. Por isso
o juiz é a volta inteira: compra → venda → recompra.

- **Passa** se o preço da venda que vier depois da próxima compra for maior que
  o preço da recompra seguinte, com o custo dentro (ou seja, se ficar em caixa
  durante o urso valeu mais que segurar).
- **Reprova** se a recompra vier mais cara que a venda, ou se a venda não vier
  até 31/12/2030 — aí o padrão não repetiu.
- A compra de agora é julgada à parte, e de um jeito só: se o fundo que ela
  confirmar for desfeito ("fundo falso"), está escrito aqui que a data errou de
  novo.

Um ciclo é um ponto. Mesmo passando, o que se ganha é "não foi desmentido".

## Emenda 1 (24/11/2026, à tarde): a venda pela EMA 200

O pedido: "tem que ser algo que daria para replicar na vida real [...] as EMAs
de 200, candle, variação %". A regra já só usava fechamentos até o dia; o que
mudou foi o gatilho da venda, depois de medir as médias (`npm run medir-ciclo`,
seção "as médias", 15 linhas, que somam tentativas às 64 da grade):

- a EMA 200 sozinha, sem calendário: US$ 0,91 mi, 114 operações, e de 2020 em
  diante 6,8x contra 8,4x do segurar. Reprovada;
- a EMA 200 também na compra: pior em toda combinação (três "fundos falsos" em
  out–nov/2026, porque a média anda devagar e o preço está em cima dela quando
  a busca abre);
- a venda no PRIMEIRO entre −20% da máxima e o fechamento abaixo da EMA 200:
  US$ 43,4 mi → US$ 47,8 mi, igual até 2019 e 33,4x → 36,8x de 2020 em diante.

Entrou a terceira (`compra: "subida"`, `venda: "primeiro"`, `emaDias: 200`).
O ganho inteiro é a venda de 2025 — 22/10/2025 a US$ 107.595, um topo falso
em 26/10 e a venda de novo em 30/10 a US$ 108.306, contra US$ 92.102 em
17/11 —, e a regra foi escolhida depois de vê-la. **Com isso não sobra decisão
fora da amostra**: o juiz acima é o único. O estado de hoje não mudou (em
caixa, compra no fechamento acima de US$ 66.098).

## Emenda 2 (25/11/2026): a vendida 1x no urso

O pedido: "pegar uma queda bruta seguida, tipo de 85 mil para 55 mil [...] não
precisa acertar topo ou fundo, e sim preços bons e maximizar o lucro. Mas de
forma realista". Entre a venda (topo confirmado) e a compra (fundo confirmado),
a carteira fica vendida 1x no perpétuo, com o financiamento real do BTCUSDT
desde 09/2019 e, antes, o vendido pagando 0,01% a cada 8 h (`REGRAS_VENDIDA`,
`simularComVendida`). Medido em `npm run medir-ciclo`, seção "a vendida" (10
linhas, mais 64 da grade):

- vendido 1x no urso inteiro: US$ 47,8 mi → US$ 183,7 mi; pernas +68% (2018,
  hipotética: não havia perpétuo na Binance), +65% (2022), −7% (o topo falso de
  10/2025) e a de agora aberta; o pior repique contra a entrada, +10%;
- só na reta final (do dia 200, 250, 300 ou 340 do urso): US$ 66 a 112 mi —
  a última perna começou no dia 261 em 2018 e no 350 em 2026;
- só abaixo da EMA 200: US$ 93 mi, 6 de 18 pernas com lucro;
- 2x e 3x: US$ 443 e 843 mi na regra publicada, mas na grade o pior repique
  contra foi de +38%: liquida a 3x e leva 76% da margem a 2x. Fica 1x;
- com a venda antiga (só −20%): US$ 167 mi — a vendida não depende da EMA;
- na grade: melhora 59 de 64 variações (mediana ×2,44), mas só 212 de 401
  pernas dão lucro.

O juiz da emenda é o mesmo, a volta inteira do próximo ciclo, e a vendida
aberta desde 30/10/2025 a US$ 108.306 é a primeira perna que conta: ela passa
se fechar com lucro quando a compra disparar.

## Emenda 3 (25/11/2026): as datas fixas e as altcoins

O pedido: comprar e vender NA DATA, pela média dos topos e fundos, ± uma margem;
e ver se as altcoins fazem topo e fundo perto do BTC. Medido em `npm run
medir-ciclo` (seção "as datas fixas", 23 linhas) e `npx tsx
scripts/ciclo-altcoins.mts` (29 moedas da Binance à vista, desde 08/2017).

- Média fundo→topo 1.060 dias (1.068, 1.061, 1.050); topo→fundo 383 (410, 363,
  376). Dentro da amostra por construção.
- Calendário puro desde 2013: US$ 4,7 a 15,8 mi sem vendida; com vendida numa
  data cega, LIQUIDADA (o post vendeu em 10/2017 a US$ 5,7 mil).
- Contando do último extremo confirmado pelo preço, em uma parcela: US$ 46,6 mi
  sem vendida, US$ 198,6 mi com vendida; deixa-um-fora, US$ 33,4 e 137,3 mi.
  Três parcelas de ±20 ou ±40 dias rendem menos em todas as versões.
- A regra do painel não muda. As duas discordam desde 14/11/2026: a das datas
  comprou a US$ 64.114 (topo confirmado + 383) e a do painel segue vendida. O
  fim deste fundo é o teste ao vivo das duas.
- Altcoins: nos fundos vêm junto (10 de 13 a ±40 dias em 2018, 17 de 29 em
  2022); nos topos não (2021: mediana −178 dias; 2025: −45). As datas do BTC,
  só compradas, batem o segurar a moeda em 29 de 29, mas só 4 de 29 ganham do
  próprio BTC no mesmo período, e a vendida liquida 5 de 29. Só moedas vivas.

Adendo (26/11/2026): a HBAR entrou na lista das altcoins, a pedido (par USDT
desde 09/2019). São 30 moedas: só compradas nas datas do BTC batem o segurar
em 30 de 30, as mesmas 4 ganham do próprio BTC, e a HBAR faz 30,4x só comprada
(o BTC, 32,8x no mesmo período), 91,5x com a vendida (o BTC, 74,3x) e 1,4x
segurando. Não muda nenhuma regra.

## Emenda 4 (26/11/2026): o livro de ordens, uma correção e a HBAR

- **Correção.** `simularExposicao` comprava com o patrimônio cheio e pagava a
  taxa em cima, ficando 0,1% alavancada sem querer, e executava em sequência
  as ordens vencidas no mesmo dia (três taxas na HBAR em 29/09/2019). Agora a
  taxa sai antes de dimensionar a ordem e só a última ordem vencida vale. As
  datas fixas com vendida, em uma parcela: US$ 198,6 → 194,5 mi; o
  deixa-um-fora, 137,3 → 134,4 mi. O livro de ordens à vista bate com
  `simularAdaptativo` até o dólar (US$ 47.835.456 contra 47.835.648).
- **A alavancagem, dita na tela:** a compra é à vista, sem alavancagem; a
  vendida é 1x. Cada ordem com data, preço, quantidade, taxa e patrimônio, e o
  limite do realismo escrito: de 2021 em diante as ordens têm milhões de
  dólares e 0,1% não as cobre.
- **A HBAR em pancadas** (`lib/pancadas.ts`, definição antes da medição: +50%
  em 7 dias). A forma se confirma — 2 por ano, 2ª de 30; outra em 60 dias em
  57% das vezes contra 19% de base; fora das 14 semanas de pancada, US$ 1 vira
  US$ 0,001. Comprar depois da pancada, nas 30 moedas (280 eventos): mediana
  ~0% em 30 dias, 50% positivas; a média de +24% cai para +4,6% por mês (t
  0,93) contra +5,1% de um dia qualquer, e de 2022 em diante a mediana é
  −11%. Reprovada; nenhuma regra nova.

## Emenda 5 (03 e 04/12/2026): a execução de um trader, a compra parada e a zona

A regra é a mesma (as datas, os 20% e a EMA 200 da venda); muda COMO ela
executa, e cada mudança foi medida em `npm run medir-ciclo` antes de entrar.

- **03/12, a pedido** ("não pode escolher uma entrada que já passou [...] como
  um trader de verdade"): só vela fechada decide, e a ordem decidida no
  fechamento sai na abertura seguinte. A publicada, US$ 47,8 → 47,9 mi; com a
  vendida, 184,9 → 184,3 mi, a 4ª de 64 como antes.
- **03/12, a capitulação** (comprar também na queda brusca, 16 combinações):
  US$ 34,2 a 59,6 mi contra 47,9, sem platô, todo ganho numa compra de 01/2015.
  Reprovada; fica no motor, desligada (`RegrasCiclo.capitulacao`).
- **04/12, a pedido** ("tinha que ter algum parâmetro melhor para conseguir
  entrar na candle"): a compra que confirma o fundo vira ordem PARADA no
  candidato × 1,2, armada no fechamento anterior e executada dentro da vela
  que a alcança, com 0,5% de escorregada além do nível (suposição, não
  medição). Sobre as velas até 03/12: US$ 47,9 → 58,9 mi; com a vendida, 191
  → 238 mi (o 191 é o 184,3 com mais um dia de vendida aberta). As datas são
  as mesmas e as três compras saem mais baratas (US$ 184 contra 211, 3.833
  contra 4.074, 18.668 contra 18.852). Na grade de 64, ganha da compra no
  fechamento em 64 sem escorregada, 60 com 0,5% e 48 com 2%; a publicada
  passa a 2ª de 64. É execução, não vantagem nova.
- **04/12, a venda parada** (−20% do topo candidato no livro): na publicada
  renderia US$ 63,5 mi (+8%) e ganha em 52 de 64, mas as 12 que perdem caem
  de 0,51x a 0,65x, todas com os 20% da publicada e a busca do topo aberta 30
  dias ou mais antes —
  as altas têm pavios de −20% que fecham longe dele. Penhasco, não platô:
  reprovada; a venda segue no fechamento.
- **04/12, a capitulação refeita com a compra parada**: US$ 42,0 a 63,0 mi
  contra 58,9; as 4 de 16 que passam ganham antes de 2020 e empatam depois
  (37,2x). Segue reprovada.
- **04/12, a zona dos 364 dias, a pedido** ("fear index, notícia ruim, ema 200
  sendo rompida, ou todos juntos no período perto do algoritmo de 364 dias, se
  ele não tiver nenhum desse nesse período então ele espera"): comprar antes
  da confirmação quando o medo da véspera fica em 24 ou menos, o dia cai 10%,
  o preço fica 30% abaixo da EMA 200 ou a rompe para cima — cada um como ordem
  que existia antes da vela —, e segurar até a publicada comprar. 288
  variações, à vista contra a publicada: em 2015, 3 ganham e 72 perdem; em
  2018, 45 e 135; em 2022, 104 e 36; no fundo de agora, aberto, 21 e 144.
  Ganha quando a data caiu em cima do fundo (2018, 2022) e perde quando não
  caiu (2015: o fundo veio 46 dias depois). Reprovada como regra; fica na tela
  como leitura (`simularZona`, `ZONAS_DO_FUNDO`), fora da carteira. A notícia
  ruim em si não entra: no passado, escolher quais notícias contam é escolher
  depois.

O juiz não muda. A compra de agora é a ordem parada: no fechamento de 03/12 o
candidato é US$ 50.713 (402 dias depois do topo de 27/10/2025) e a compra fica
no livro a US$ 60.856 para a vela de 04/12. Se a vela fizer mínima nova, o
candidato desce e a ordem desce junto no fechamento. A vendida segue aberta
desde 31/10/2025 a US$ 108.307.

## Emenda 6 (04/12/2026, antes de medir): CVDD, volume de capitulação e percentil

A pedido ("coloque isso no algoritmo das datas também"), sobre um post de
04/12/2026: o BTC nunca fechou uma hora abaixo do CVDD, e o fundo de 03/12
parou 4,5% acima dele; o volume do dia foi 7,8 vezes o normal; o fechamento de
02/12 ficou no percentil 1,5 de um modelo de lei de potência. Três gatilhos
novos para a zona dos 364 dias (`simularZona`), cada um como ordem que existia
antes da vela, escritos aqui antes da medição:

- **`cvdd`**: ordem limitada no CVDD do fechamento da véspera × (1 + x). O
  CVDD é a soma, desde a gênese, do CDD × preço de cada dia (os arquivos
  diários públicos da Blockchair, sem chave) ÷ (idade em dias × 6 milhões).
- **`volume`**: o volume da Bitstamp no dia ≥ k × a média dos 30 dias antes
  → compra na abertura seguinte. O post soma cinco corretoras de hora em hora;
  aqui é uma, no dia UTC.
- **`percentil`**: ordem limitada no preço do percentil p de uma lei de
  potência (log do preço contra log dos dias desde a gênese), ajustada só com
  os fechamentos até a véspera (Blockchair antes de 08/2011, Bitstamp depois),
  refeita a cada 30 dias. Não é o modelo do post, que é próprio.

As nomeadas, com os números redondos do post: CVDD até 10% acima; volume de 5
vezes; percentil 2%; os três juntos em 7 dias; e os três com o medo ≤ 24 em 7
dias. A grade: x em 3, 5, 10, 15 e 20%; k em 3, 4, 5, 6 e 8; p em 0,5, 1, 2, 5
e 10%; os juntos em janelas de 3, 7 e 14 dias; as três aberturas de antes (0,
15 e 30 dias de antecedência).

**Critério**, o mesmo da zona: à vista contra a publicada, período a período.
Uma variação passa se não perde em nenhum dos três fundos fechados (2015,
2018, 2022), ganha em pelo menos um, e os vizinhos dela na grade também passam
(platô). O fundo de agora é lido à parte: aberto, não decide. E a medição
mostra, ao lado, o que o post afirma refeito com estes dados — a menor
distância do CVDD, o maior volume e o menor percentil de cada fundo —, porque
o CVDD foi calibrado pelo autor olhando os fundos que já tinham acontecido, e
um piso desenhado para passar embaixo dos fundos passa embaixo dos fundos.

**Resultado (04/12/2026, `npm run medir-ciclo`).** Antes da grade, o CVDD
refeito: US$ 49.126 contra os 49.120 do post em 02/12/2026, e 15.086 contra
15.100 em 11/2022 — a fonte e a conta batem. Em 5.587 fechamentos diários da
Bitstamp, nenhum abaixo dele; duas mínimas furaram (−2,6% em 14/01/2015, −6,2%
em 13/03/2020). O fechamento diário mais perto em cada fundo: +9,5% (2015),
+8,8% (2018), +18,2% (2020, que não é fundo de ciclo), +4,5% (2022) e +7,1%
(03/12/2026); o post, de hora em hora, chega mais perto.

- **CVDD: passa.** 12 de 15 variações passam, 9 com platô (3%, 5% e 10%, nas
  três aberturas). A nomeada, 10%, comprou em 14/01/2015 a US$ 172 (+6,9%
  contra a compra parada, que saiu a 184), 16/12/2018 a 3.181 (+20,5%),
  14/11/2022 a 16.300 (+14,5%) e 03/12/2026 a 54.038 (−2,5% no último
  fechamento, aberto). A de 15% passa sem platô: a vizinha de 20% comprou em
  2015 a US$ 188, acima da parada, e perde 2%. As de 3% e 5% não alcançaram
  2018 (o fechamento mais perto foi +8,8%) e compraram 2022 mais tarde e mais
  barato (+20,2% e +17,9%).
- **Volume: reprova.** 4 de 15 passam, 2 com platô, todas por +0,7% em 2022
  só. O pico da Bitstamp veio antes de a zona abrir em 2018 (20/11, 7,6x) e em
  2022 (08/11, 8,4x); em 01/2015 o hack deixa a média de 30 dias sem fechar.
- **Percentil: reprova.** 0 de 15. A lei de potência ajustada só com o
  passado põe os fundos nos percentis 33 a 65, não no 1 a 2 do modelo do post,
  que é próprio e ajustado sobre a história inteira. Esta versão não reproduz
  aquele modelo, e o teste dele fica sem fazer.
- **Os três juntos: 0 de 243**, e com o medo, 0 de 9 — o percentil nunca chega.

**O que fica.** A publicada não muda (US$ 58,9 mi à vista; o juiz é o mesmo).
A página mostra, ao lado, a regra com a compra pelo CVDD + 10% (US$ 84,8 mi à
vista, 357 mi com a vendida), com três ressalvas escritas: em 2018 e 2022 a
de 10% comprou no primeiro dia da zona, como o medo, e o ganho ali é da data;
o mérito próprio dela é 2015 e agora, quando esperou; e a escala do CVDD (os 6
milhões) foi escolhida pelo autor olhando os fundos de 2015 e 2018, que estão
dentro da amostra dele. São três fundos; o juiz da compra pelo CVDD é o
próximo, e a leitura de agora (comprou a US$ 54.038; a parada está a 60.856)
é a primeira fora da amostra.
