<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# btc-moon — o que é, como funciona, como mexer

Radar de tokens de pump-and-dump. Lê quem segura o supply na blockchain, como as
posições estão montadas no perpétuo, e em que ponto do ciclo cada moeda está.

**Tudo vem de fonte pública e sem nenhuma chave de API.** Nós RPC públicos da BNB
Chain, Base e Ethereum; Blockscout para os logs antigos da Ethereum e da Base;
DexScreener para o mercado à vista; `www.binance.com`
para o perpétuo; Gate para as duas coisas que a Binance não expõe por REST;
FRED para liquidez dos bancos centrais.

A frase "sem nenhuma chave" é restrição de projeto e não descrição. Ela já
recusou o Etherscan, que resolveria a Ethereum e cobraria pela BSC e pela Base —
o Blockscout resolve as mesmas duas de graça e sem cadastro.

O `README.md` conta a história de cada decisão com os números que a sustentam.
Este arquivo é o mapa para trabalhar no código.

---

## A regra que organiza tudo

**Nada entra sem medição, e o que foi medido e não funciona fica escrito.**

Este projeto é cheio de coisa que parecia boa e não era. O valor dele está tanto
no que ele afirma quanto no que ele se recusa a afirmar. Três exemplos que estão
no código, com número:

- **Os vieses do painel não têm vantagem medida.** Sobre 22 mil emissões, short
  separa +0,01 p.p. da referência, long +0,02, com 46% a 54% de concordância
  entre moedas. Cara ou coroa. O painel diz isso na própria tela.
- **A tese da liquidez projetada é espúria.** Em nível o ajuste é 0,71 no lead de
  13 semanas — e 0,72 em lead ZERO. Em variação semanal é −0,004 sobre 770
  semanas. O painel mostra os três números lado a lado.
- **"No topo" deixou de ser regra de venda.** O número que a sustentava vinha de
  uma janela de medição diferente da que roda ao vivo. Refeita na janela certa:
  −3,1 p.p. com p = 0,187.
- **O garimpo acha o padrão e não vira call.** Sobre os 526 perpétuos da
  Binance, uma moeda que sobe ≥25% num dia cai 12,68% na mediana dos 7 dias
  seguintes contra referência de −0,96%, com 102 de 139 moedas concordando —
  monotônico em toda a escala e estável nas duas metades da janela. É o sinal
  mais forte já medido aqui, e **vendê-lo perde dinheiro em toda largura de stop
  testada**, porque o caminho estopa a posição antes. `npm run garimpar` entrega
  fila de investigação, com essa frase na tela.
- **Análise técnica clássica não tem vantagem nestas moedas, e parte dela tem
  vantagem AO CONTRÁRIO.** Sobre 319 mil moeda-dias dos 528 perpétuos: RSI < 30
  −0,03 p.p., suporte +0,02; rompimento de máxima de 20 dias −0,84 com 195 de
  498 moedas; comprar funding ≤ −0,1% −4,94. O único recorte que passou nas
  metades — vender RSI > 80 em 30–100 mi — caiu no ataque: mediana −8% por
  trade, +0,04 R, negativo mudando a faixa. `npm run medir-sinais` refaz tudo.

- **O tamanho deixou de bloquear call (24/09, a pedido do usuário).** A compra
  em "exausta" exigia menos de US$ 30 mi de market cap e a venda em
  "ressuscitando" exigia mais. Refeitas no histórico de agosto e setembro, a
  trava da venda tinha invertido (as pequenas medem −2,0 p.p.) e a da compra
  cortava calls que a carteira acertou: sem as duas, +0,6% → +3,6%, as duas
  metades melhores. As liberadas entram com força 1, e a cauda das grandes
  exaustas continua contra — 19,8% das semanas caem 20%.

- **O momento dos dois lados passou — e o lucro recente é de cinco moedas
  (07/10).** Sobre velas de 1 h e o financiamento real de 676 perpétuos, os 152
  deslistados inclusive, de 01/2024 a 09/2026: comprar as 5 que mais subiram em
  30 dias e vender as 5 que mais caíram em 14 rende +104% dentro e +226% fora da
  amostra a 4% por posição, positivo nas duas metades em 26 variações atacadas.
  Sem RAVE, TUT, LAB, BEAT e MYX, o fora vira −22%. É o robô "Momento"
  (`lib/robos.ts`), e a página mostra as duas coisas lado a lado.

- **A vida real custava um terço, e a pirâmide pagou de volta — fora da
  amostra (08/10).** Em velas de 1 minuto, o stop sai além do nível dentro do
  minuto do disparo (1,13% em média) e entrar uma hora depois não custa nada em
  média; cobrados, a regra de 07/10 cai de +600% para +416%. Com o custo
  dentro, comprar em 45 dias e dobrar a posição que anda +40% faz +1.254% a 3%
  por posição, na mesma queda máxima, e sem as 5 melhores o fora vai de −38%
  para +71%. **Mas o dentro, no mesmo risco, vai de +89% para +73%**: a
  melhora é das altas de 2025–2026, e a página mostra a regra anterior ao lado.

- **Sair na hora e apostar conforme a agitação (tarde de 08/10).** Sobre a regra
  da manhã, com o custo dentro: sair da compra no dia em que a moeda deixa as 10
  que mais sobem em 45 dias (platô de top 5 a top 40) e multiplicar o tamanho
  por 60% ao ano ÷ a volatilidade do próprio patrimônio em 40 dias (Sharpe 2,22
  → 2,24–2,42 de 30 a 60 dias). Na mesma queda máxima, +1.254% → +4.863%, e o
  dentro, que tinha piorado, vai de +73% a +199%. Reprovadas na mesma rodada:
  perto da máxima, retorno ÷ volatilidade, regime do BTC, pirâmide na vendida,
  saída por tempo, stop e volume diferentes. O lucro continua na cauda: sem as
  5 melhores, +707%.

- **Um livro que não é momento passou — e só com hedge (08/10).** Coletar o
  financiamento na cobrança (fora ≈0%: o preço cai o que ela paga; o que dava
  dentro era olhar o futuro nas moedas de cobrança horária), carry, reversão,
  loteria, listagem nova e divergência reprovaram. Passou o FLUXO VENDEDOR —
  vender as moedas em que a venda a mercado dominou os últimos 7 dias —, fraco
  sozinho (Sharpe 0,6–0,8) e robusto em par com ETH: +262% a 3%, +90% dentro,
  +91% fora, Sharpe 1,60, 83% do lucro sem as 5 melhores e correlação de 0,16
  com o Momento. É o robô "Fluxo". O controle mostra que o lucro é do sinal: na
  bancada, a vendida do Momento com o mesmo hedge faz +8% fora contra +93% do
  fluxo, e −10% sem as 5 melhores. O alvo de volatilidade do Momento foi medido
  nele e reprovou como no Caça-monstra: na mesma queda, melhora o dentro e
  piora o fora (Sharpe 1,65 → 1,51).

- **A vendida do Momento pela volatilidade da moeda (09/10).** A vendida perde
  US$ 8 mil na soma e mesmo assim segura 2024 (sem ela o dentro vai de +199% a
  +17%). Passou repartir o risco entre as vendidas: cada uma com o tamanho ×
  mediana do desvio diário de 45 dias ÷ o da moeda, entre ¼ e 2x. Na mesma
  queda (4,25% contra 4%), com as regras da Binance, +4.502% → +5.928%,
  Sharpe 2,38 → 2,54, dentro 1,43 → 1,56, fora 3,27 → 3,39, sem as 5 +633% →
  +833%; platô de 30 a 60 dias e nos limites, e de pé sob custo 4x e
  escorregada dobrada. Não melhora todo trimestre (6 de 11). Reprovados na mesma rodada: a mesma regra na
  comprada (+1.848%) e no Fluxo, o Fluxo dentro da conta do Momento, o fluxo
  como filtro, a trava de "dia de alta", k e janela da vendida.

- **As regras da Binance entraram no motor (09/10), a pedido: "precisa ser
  realista".** O motor usava 0,5% de manutenção em toda moeda; a tabela
  pública de degraus diz 5% até US$ 10 mil nas que fizeram o lucro (TUT,
  BEAT, RAVE), onde a vendida a 2x seria liquidada em +42,9%, antes do stop.
  Com a tabela de cada moeda, a liquidação da margem isolada (financiamento
  saindo da margem), margem a mais onde precisa, a margem reposta de hora em
  hora e o lote e o mínimo de cada ordem: Momento +5.969% → +5.928%, Fluxo
  +262% → +260%, nenhuma liquidação. O que a medição ainda supõe é um robô
  que rode toda hora: com o rastro movido só a cada 4 h, o Momento cai para
  +4.149%. E o Fluxo não opera a 2% de US$ 1.000 — o ETH pede US$ 20 por
  ordem.

- **A mesa de risco (10/10), a pedido: "como um quant de fundo".** O que um
  fundo pergunta antes de pôr dinheiro, medido com `lib/quant.ts` sobre o mesmo
  motor. **A publicada do Momento é a MELHOR de 144 variações** da grade das
  peças que a pesquisa mexeu (mediana 1,61 de Sharpe, a pior 1,01): o Sharpe
  sobrevive ao deflacionado de 367 tentativas (92%) e o PBO é 0,13, mas
  escolhendo em tempo real (walk-forward de 365 dias) ele faz +977% de 10/2024
  a 09/2026 contra +6.126% da publicada nos mesmos dias — o +5.928% é o teto de
  quem escolheu depois de ver. **O Fluxo reprova no deflacionado** (37%, PBO
  0,37): plausível, não demonstrado. O bootstrap põe a queda do Momento entre
  −24% e −54%. A capacidade é pequena: com o impacto pela raiz quadrada e as
  regras da Binance, US$ 1 milhão dá Sharpe 1,83 e US$ 20 milhões, 0,70. E o
  **fundo** — Momento e Fluxo em subcontas, repartidos todo dia 1º pelo inverso
  da volatilidade de 90 dias, só com o caixa livre — faz Sharpe 2,85 com queda
  de −17% (o Momento, 2,54 e −30%), melhor que os dois nas duas metades; em
  tempo real, 2,87 com −11%, acima dos dois livros escolhidos às cegas. Não é
  mais lucro na mesma queda: a 2x o tamanho ele faz +2.570% contra +5.928%,
  porque o caixa recusa 1.233 entradas. `npm run testar-quant` trava as contas.

- **O open interest reprovou nos dois sentidos — e o lucro recente é de cinco
  moedas (10/10).** Pré-registrado antes de baixar o dado (`docs/`): comprar
  só a monstra com o open interest de 7 ou 14 dias subindo, ou com os maiores
  traders comprando, piora o Momento em todos os critérios (Sharpe 2,40 →
  1,36–1,87 no desenho). O inverso, julgado só na reserva de 04–09/2026: +24%
  contra +155%. Na mesma reserva, o publicado sem as 5 melhores perde 67%.
  `npx tsx scripts/baixar-oi.mts` e `npm run medir-robos -- --oi`.

- **O loop de melhoria (11/10), a pedido: 30% ao mês.** Roda a partir de um
  documento de objetivos, uma hipótese por rodada, cada uma pré-registrada em
  `docs/` antes de medir, com a reserva de 04–09/2026 só para a escolhida. A
  rodada 1 (`--tamanho`) mediu o tamanho de crescimento máximo dentro de 50% de
  queda: é o turbo de hoje (Momento ×1,5) — 13,4% ao mês no desenho, 19,6% na
  reserva e 11,7% em tempo real. Tamanho não chega a 30%: o caixa recusa
  entrada antes (o fundo a ×3 recusa 2.166). A rodada 2 (`--alvo-fundo`) pôs
  o alvo de volatilidade no fundo inteiro: 9,4% ao mês no máximo, reprovada —
  o caixa recusa do mesmo jeito. A rodada 3 (`--piramide`) aumentou a parcela
  da pirâmide do Momento: a escolhida (3x, ×1,25) fez 13,9% no desenho e 24,0%
  na reserva e passou do teto no ataque (−53,8% com custo 4x) — na mesma
  queda, parcela maior rende o mesmo que tamanho puro. **O loop parou aí (13/10),
  três rodadas sem melhora**: dentro de −50%, tudo cai na mesma reta, que acaba
  em 13–14% ao mês; 30% pediria um livro novo com Sharpe próprio perto de 2,5.
  `simularFundo` simula as subcontas lado a lado, para regras que olham o fundo
  inteiro, e o ataque (`Extra.custoAtraso`, `EstadoRobo.escorregada`) fica na
  medição para as próximas regras.

- **É lógica, não sorte de escolha — e cada perna empata numa metade (13/10).**
  O placebo (`--placebo`) roda o Momento com a escolha sorteada e a gestão
  igual, na mesma quantidade de entradas por dia: as duas pernas sorteadas
  perdem 76% na mediana de 40 sorteios (Sharpe −0,66; o maior, 0,32) contra
  +4.008% (2,31) do publicado sem a saída por posto, e nenhum sorteio passa
  dele em nenhuma metade. Sozinha, a compra pelo momento empata com o acaso
  até 06/2025 (2 de 40 passam) e a venda, de 07/2025 em diante (3 de 40). 26%
  das compras dão lucro e os 10 melhores trades de 2.388 fazem mais que o
  lucro inteiro: o erro frequente é o desenho. A recompra logo depois da
  saída (`--reentrada`) rende pior por trade e soma +US$ 26.544.

- **Nas moedas grandes não há o que medir a favor — e o robô delas está na
  arena reprovado (13/10), a pedido: "só moeda de US$ 2 bi para cima,
  realista".** O universo é o de CADA DIA: o retrato semanal da CoinMarketCap
  (`scripts/baixar-grandes.mts`, sem chave) casado com o perpétuo pelo preço
  (`casarComPerpetuos`). No desenho, a cesta das grandes fez −43% e o BTC
  parado +55%; 41 tentativas — só comprada, reversão, tendência por moeda,
  janelas, pares —, e a melhor, a tendência das duas pernas em 45 dias com o
  alvo de volatilidade, +33,7% (Sharpe 0,52), pico estreito. Pré-registrada
  (`docs/preregistro-grandes.md`), fez +48,7% na reserva — todo de posições
  abertas em 30/09, metade na ZEC — e reprovou no ataque: com a entrada a
  0,4%, o desenho vira −9,0%. Deflacionado 0,003 com 367 tentativas; em tempo
  real, −51%. `npm run medir-robos -- --grandes` e `-- --grandes-reserva`.

- **O mercado com medo não é onde os robôs perdem — e as seis regras para ele
  reprovaram (05/11), a pedido: "não estão sendo bons em queda ou com medo".**
  Ao vivo, de 08/10 a 05/11, o Momento caiu 4% recomprando a mesma manipulada
  depois de cada stop (a AGT nove vezes em 19 dias), e o motor reproduz outubro
  (−9,3% contra −10,6% ao vivo). Mas nos 7 meses de 2024–2026 com o BTC caindo
  8% ou mais o Momento foi positivo em todos, e nos 10 de medo multiplicou o
  patrimônio por 7,8; os piores meses dele são de alta. Pré-registradas
  (`docs/preregistro-regime.md`): a call queimada da carteira nos robôs conserta
  outubro e corta o desenho pela metade (+1.864% → +802% a +854%) — a recompra é
  o que pega a segunda perna das monstras; metade do tamanho no medo extremo e
  o Fluxo só com o BTC acima da média de 50 dias passaram no desenho com platô e
  reprovaram na reserva (+109% contra +154%; −8,2% contra +11,4%). As duas regras
  ficam no motor, desligadas (`Perna.queimada`, `Perna.regime`), e o diagnóstico
  em `npm run medir-robos -- --regime`.

- **As baleias da Hyperliquid estão na tela — e "seguir as baleias" ainda não
  está medido, pelo motivo escrito (09/11), a pedido: "um algoritmo próprio de
  on-chain".** Na Hyperliquid cada posição é pública; a aba Baleias mostra, por
  moeda, o consenso das contas de US$ 5 mi ou mais, o das espertas, o fluxo, o
  custo médio e as faixas de liquidação, sem os market makers — que saem pelas
  execuções, porque o giro do patrimônio deixava passar a conta de US$ 156 mi
  vendidos em BTC. O critério foi pré-registrado (`docs/preregistro-baleias.md`)
  antes do dado. A reconstrução para trás funciona depois de quatro armadilhas da
  API (ver "As baleias da Hyperliquid") — 8 de 8 contas ativas fecham —, mas pede
  ~14 horas no teto da API; o juiz é a coleta para frente, lida com 90 dias de
  leituras contados da primeira que o workflow do `main` gravar
  (`scripts/medir-baleias-ao-vivo.mts`).

- **Os market makers estão na tela e no monitor — e "market maker recebendo
  token" não tem medição (09/11), a pedido: "colocar baleias market maker como
  Wintermute".** 21 carteiras de 8 firmas (`lib/marketmakers.ts`), uma publicada
  pela DWF Labs e 20 pela etiqueta do Etherscan, conferidas nas três redes. Guardam
  quase nada on-chain (o maior: 0,197% da ZAMA); o monitor vigia o movimento e o
  histórico grava o saldo (`mm`) para um dia medir. Na Hyperliquid elas não operam
  pelo mesmo endereço; as 131 contas de market maker de lá aparecem à parte na aba
  Baleias, 75% vendidas — estoque e proteção, não aposta.

- **Os criadores e os VCs estão na tela — e "depósito de insider antecede queda"
  não tem amostra (10/11), a pedido: "ver o on-chain dos criadores e VC".** Os
  donos da gênese e quem recebeu deles 0,1% do supply (`lib/insiders.ts`), com o
  destino de cada saída classificado pela etiqueta pública de 26.667 endereços
  de corretora e pelo comportamento (endereço de depósito = repassa 80% a
  corretora). 11 moedas da Ethereum lidas sem faixa perdida: HEMI 11,1% do supply
  para a Binance em depósitos mensais, PORTAL 6,8%, MORPHO 3,7%; na JCT, 13,5%
  saíram pela ponte. Pré-registrado (`docs/preregistro-insiders.md`): 31 eventos
  com retorno em 5 moedas — o critério pede 8 —, média +2,04 p.p. em 7 dias (t
  0,43), metades de sinais opostos. O aviso do monitor diz isso.

- **O algoritmo de previsão existe, e não prevê quem sobe (10/11), a pedido: "um
  algoritmo que veja quais moedas vão subir e para onde o BTC vai".** Oito
  entradas em posto, oito pesos ajustados no desenho (`lib/previsao.ts`,
  `docs/preregistro-previsao.md`). Fora dele a nota ordena as moedas pela chance
  de ficar ACIMA DA MEDIANA (correlação 0,19, t 11,3; décimo de cima 67%, de
  baixo 38%) — mas é tudo da agitação (−0,011 sem ela), e as 10 de cima (TRX,
  BTC, BNB, ETH) renderam −0,02% por semana: caíram menos, não subiram. Dentro do
  terço de agitação o modelo não escolhe (0,009, t 0,22). No BTC, a logística de
  cinco entradas erra 15% mais que a taxa-base de 55,4%. A aba Previsão diz as
  três coisas antes do ranking.

- **O padrão dos 1.064 / 364 dias está no gráfico do BTC, e é dentro da amostra
  (24/11), a pedido: "coloque esse padrão no algoritmo [...] uma carteira
  ficcional".** O post de 12/2023 acertou o topo de 06/10/2025 e errou o fundo
  de 364 dias (05/10/2026 fechou a US$ 85 mil; a mínima até aqui é 21/11, a
  US$ 55 mil, 411 dias). A versão que se corrige (`lib/cicloBtc.ts`) abre a
  busca na data, anda o candidato a cada extremo novo e confirma com 20% no
  fechamento: US$ 10 mil em 30/11/2013 viram US$ 43,4 mi, contra US$ 4,8 mi do
  calendário literal e US$ 537 mil segurando. À tarde, a pedido ("EMA de 200, candle, variação %, replicável"), a venda passou a ser o primeiro entre −20% e o fechamento abaixo da EMA 200: US$ 47,8 mi; a EMA 200 sozinha faz US$ 0,9 mi e perde do segurar desde 2020, e na compra ela piora tudo. Em 25/11, a pedido ("pegar a queda bruta [...] realista"), a carteira fica vendida 1x no perpétuo entre a venda e a compra, com o financiamento real da Binance: US$ 183,7 mi; vender só na reta final do urso rende menos (a última perna começou no dia 261 em 2018 e no 350 em 2026), e 2x/3x reprovam porque o pior repique da grade foi +38%. Datas fixas pela média (1.060/383), contadas do extremo confirmado e com vendida: US$ 194,5 mi (deixa-um-fora 134,4; eram 198,6 e 137,3 antes de a taxa sair do patrimônio antes de dimensionar a ordem, 26/11); no calendário puro a vendida liquida, e parcelas de ±40 dias rendem menos. Altcoins (`scripts/ciclo-altcoins.mts`): fundo junto com o BTC, topo antes; com as datas do BTC só 5 de 30 ganham do próprio BTC (eram 4 até a compra parada de 04/12, que trouxe a ETH), e a vendida liquida 5. A HBAR (26/11, `lib/pancadas.ts`): sobe em pancadas agrupadas (2 por ano, 2ª de 30; outra em 60 dias em 57% das vezes contra 19% de base) e sangra entre elas, mas comprar depois da pancada não tem vantagem — por mês, +4,6% contra +5,0% de um dia qualquer (t 0,93), e de 2022 em diante a mediana é −11%. A tela mostra cada ordem (data, preço, quantidade, taxa, patrimônio) à vista e com a vendida. São três ciclos, os dias foram
  tirados deles, a publicada é a 2ª de 64 da grade (a 4ª até 03/12), e fora da amostra há UMA
  venda. Juiz: o próximo ciclo (`docs/preregistro-ciclo.md`). Em 03/12, a pedido ("a queda de hoje não é o fundo dos 364 dias? [...] queda muito brusca"): a regra já a leu — o candidato a fundo passou à mínima do dia, US$ 50.713, 402 dias depois do topo — e só confirma com o fechamento 20% acima (US$ 60.856). Comprar também na queda brusca (`RegrasCiclo.capitulacao`, desligada) reprovou: 16 combinações de US$ 34,2 a 59,6 mi contra 47,9, sem platô, todo ganho numa compra de 01/2015, nenhuma melhor de 2020 em diante. A compra pela EMA 200 já tinha reprovado em 24/11. No mesmo dia, a pedido ("não pode escolher uma entrada que já passou [...] como um trader de verdade"), o módulo passou a operar como um: **só vela fechada decide** (`diasDasVelas` tira a do dia, que a página entregava como fechamento às 18h42 UTC) e **a ordem decidida no fechamento sai na abertura seguinte** (`abertura`; a decisão do último dia fechado é `EstadoAtual.pendente`, não operação), e a vendida de um dia é decidida na véspera — antes, o topo falso decidido num fechamento fechava a vendida no preço daquele mesmo dia. Os números quase não mudam (a publicada US$ 47,9 mi, com a vendida US$ 184,3 mi, a 4ª de 64), porque o BTC quase não salta da meia-noite para a meia-noite. Nas altcoins, o dia da LISTAGEM deixou de ser negociável: a XRP abriu na listagem a US$ 0,50 e foi a US$ 1,50 no dia, e a vendida aberta ali era liquidada. Em 04/12, a pedido ("vc tá usando só candle fechada? [...] tinha que ter algum parâmetro melhor para conseguir entrar na candle"), **a compra que confirma o fundo é uma ordem PARADA** (`RegrasCiclo.naVela`): o nível, candidato × 1,2, sai do fechamento anterior e executa dentro da vela que o alcança, com 0,5% de escorregada (suposição). As datas são as mesmas e as três compras saem mais baratas: US$ 47,9 → 58,9 mi, com a vendida 191 → 238 mi, ganha em 60 de 64 da grade. A vendida fecha no preço da ordem, e nas altcoins a ordem do BTC sai na abertura seguinte (`agendaParaOutraMoeda`). A venda parada reprovou: renderia +8% na publicada, mas perde em 12 de 64, até 0,51x, com a busca do topo aberta mais cedo (as altas têm pavios de −20%), e a capitulação refeita com a parada também (42,0 a 63,0 mi contra 58,9). E a **zona dos 364 dias** (`simularZona`, `ZONAS_DO_FUNDO`): comprar antes da confirmação com o medo da véspera ≤ 24, uma queda de 10% no dia, o preço 30% abaixo da EMA 200 ou ela rompida — cada um como ordem que existia antes da vela — reprovou em 288 variações: ganha onde a data caiu em cima do fundo (2018, 2022) e perde onde não caiu (2015: 3 ganham, 72 perdem; o fundo de agora: 21 e 144, o medo comprou a US$ 68 mil). Fica na aba como leitura, com o índice de medo de hoje lido da alternative.me na montagem da página; a notícia ruim em si não entra, porque no passado escolher quais notícias contam é escolher depois. Emenda 5 do pré-registro. No mesmo dia, a pedido ("sou uma pessoa mais visual [...] quando ele comprou, quando ele vendeu, quando comprou de novo com o porquê"), cada operação ficou desenhada sobre o preço (`lib/graficoCiclo.ts`, `GraficoCiclo`): o mapa desde 2013 e o zoom de cada uma em velas diárias, com a mínima que a regra acompanhava, o nível da ordem, o fechamento que decidiu e o porquê em texto — tudo lido do que o motor gravou (`Marca.motivo`, `dias[].ref` e `.nivel`), nada refeito na tela. E, sobre um post da capitulação de 03/12 ("coloque isso no algoritmo das datas também"), o **CVDD** entrou na zona (`lib/sinaisDoFundo.ts`, Emenda 6): calculado do CDD dos arquivos públicos da Blockchair, sem chave (`scripts/baixar-cdd.mts`), bate com o do post (US$ 49.126 contra 49.120); nenhum fechamento diário abaixo dele em 5.587 dias. A limitada no CVDD da véspera + 10% é o **primeiro gatilho da zona que passa** — 12 de 15 variações, 9 com platô (3% a 10%): +6,9% em 2015, +20,5% em 2018, +14,5% em 2022, −2,5% no fundo aberto (comprou em 03/12 a US$ 54.038). A publicada não muda; a página mostra a regra com essa compra ao lado (US$ 84,8 mi contra 58,9), porque em 2018 e 2022 ela comprou no primeiro dia da zona (o ganho é da data), e a escala do CVDD foi escolhida olhando 2015 e 2018. O volume de capitulação (só a Bitstamp) e o percentil da lei de potência reprovaram: o pico de volume veio antes de a zona abrir em 2018 e 2022, e a lei de potência ajustada só com o passado põe os fundos nos percentis 33 a 65 — o modelo do post é próprio e não foi reproduzido. E, a pedido ("esse gráfico de busca de fundo poderia ser ao vivo? E o algoritmo fazendo ao vivo?"), o quadro "agora" **roda ao vivo** (`lib/velaDeHoje.ts`, `components/cicloVivo.ts`): o mesmo `simularComVendida`, no navegador, com a vela de hoje da Bitstamp andando negócio a negócio pelo WebSocket público dela — a mesma fonte das velas da regra; um preço da Binance em USDT diria "executou" numa vela que não chegou. Com o último dia fechado no lugar da vela, o gráfico sai igual ao do servidor caractere por caractere (`npm run testar-ciclo`). A tela separa o que VALE (a ordem parada que executou dentro da vela) do que é PROVISÓRIO até as 00h UTC (a mínima nova que anda o fundo, a ordem de amanhã, "se fechar agora"). Às 20h de 04/12 a mínima do dia, US$ 47.230, já estava abaixo do fundo de 03/12, e a ordem de amanhã ia para US$ 56.676. No mesmo dia, a pedido ("se o CVDD quase nunca é furado [...] daria para comprar com o furo dele?"): a limitada NO CVDD da véspera ou abaixo dele não executa nos fundos de 2018 e 2022 — as mínimas ficaram 6,8% e 2,6% acima dele —, só em 2015 (−2,5%) e na vela de 04/12, a primeira a furar desde 2020 (mínima US$ 47.230, −4,1% contra 49.265); a −5% nunca executou, e a +3% e a +5% perdem 2018. O nível que pega os três fundos fechados é o CVDD + 10%, o da zona. O quadro ao vivo põe a vela de hoje contra o CVDD da véspera e os dois furos de antes, que fecharam acima dele (`CvddAoVivo`). `npm run
  medir-ciclo`, `npm run testar-ciclo` e `npm run testar-ciclo-vivo` (com `npm run dev` de pé).

- **"Compre BTC com o VIX acima de 30, apare abaixo de 15" não escolhe o
  momento (03/12), a pedido: "um algoritmo [...] e uma simulação do passado e
  uma do futuro".** `lib/vixBtc.ts`: começa em caixa, vai a 100% em BTC no
  primeiro dia com o VIX da véspera (FRED, sem chave) acima de 30 e apara a
  50% no primeiro abaixo de 15. Desde 2014, US$ 10 mil viram US$ 1,41 mi
  contra US$ 779 mil do segurar — sorte do começo: o VIX só passou de 30 em
  25/08/2015, e a regra atravessou a queda de 2014 em caixa. Da primeira
  compra em diante, segurar faz US$ 2,64 mi e a regra US$ 1,41 mi, com o
  Sharpe empatado com 77% fixo (1,06 contra 1,09); de 2020 em diante perde dos
  dois. Na grade de 100 limiares e aparas, 22 ganham da mistura de mesma
  exposição nas duas metades; no placebo (o VIX deslocado no tempo), 16 de 146
  passam do Sharpe dela. O futuro (5.000 caminhos de 3 anos, bootstrap em
  blocos de 60 dias dos pares retorno do BTC–VIX): ganha do segurar em 34% com
  a tendência do passado e em 59% sem ela; o que entrega é menos queda (−58%
  contra −76% na mediana sem tendência), que a mistura fixa também entrega. Não
  foi pré-registrada: veio pronta do pedido. `npm run medir-vix` e `npm run
  testar-vix`; o painel está na aba Bitcoin.

- **A conta alavancada que só conhece o passado não ganha de comprar à vista
  desde 2017 — e o DCA 3x foi liquidado quatro vezes (07/12), a pedido:
  "começar com 10k [...] 3x [...] sem ser liquidado e adicionando margem de 1k
  por mês [...] como se não conhecesse o passado".** `lib/alavancado.ts`: US$ 10
  mil em 01/01/2017 e US$ 1 mil todo dia 1º no perpétuo do BTC, a liquidação pela
  fórmula da Binance (margem cruzada, os degraus do BTCUSDT), testada na mínima da
  MARCAÇÃO; de 09/2019 em diante as velas e o financiamento são os REAIS do
  perpétuo (`npm run baixar-perpetuo-btc`), antes a Bitstamp com o financiamento
  estimado pela alta de 30 dias. São 280 regras — o regime (o ciclo com as datas
  APRENDIDAS, `RegrasCiclo.datasPeloPassado`; a EMA 200; sempre comprado), 1x a
  3x, o aporte a mercado, na queda de 5% ou 10% (o que não executa fica de margem)
  ou rebalanceando, o corte para 1x, e dólar, 1x ou vendida na baixa —, e em cada
  1º de janeiro o robô divide o dinheiro entre as 5 que mais renderam até a
  véspera. Desde 2017: o robô do pedido (só regras nunca liquidadas) faz US$ 728
  mil, o com freio de 50% (decidido antes de medir) US$ 831 mil, e comprar à
  vista todo mês US$ 1,04 mi; o ciclo com as datas aprendidas abriu a busca do
  topo de 2021 em junho, depois da queda, e serrou até novembro (−88% em
  dinheiro no robô do pedido). Começando de 2018 a 2022, os dois robôs ganham do
  à vista em todos. O DCA 3x sempre comprado foi liquidado em 12/03/2020,
  12/05/2022, 14/06/2022 e 04/12/2026, e pagou US$ 278 mil de financiamento
  sobre US$ 129 mil que entraram; as 11 variações dele com corte ou compra na
  queda não liquidam e nenhuma devolve o que entrou (a melhor, US$ 93 mil). Com
  as datas do ciclo de hoje, a melhor regra faria US$ 358 mi: é o que se aprende
  olhando para trás. A aba Alavancada refaz a conta a cada montagem com a agenda
  gravada e vigia a vela de hoje do perpétuo pelo WebSocket da Binance — em
  07/12, a compra parada do ciclo a US$ 48.939 e a máxima do dia a US$ 48.750.
  `npm run medir-alavancado` e `npm run testar-alavancado`.

- **O plano "menos radical" é liquidado pela escada, e o corte o segura (07/12),
  a pedido: "entrar [...] no dia 19/12/2018 a 3.833 e abrir um 3x ele não é
  liquidado nunca mais [...] caiu 10% bota dos 40% que estão parados [...] 5%,
  caiu 15% bota 10%, caiu 20% bota 15%".** `lib/planoCiclo.ts`, no motor da
  conta alavancada e nas datas do ciclo: 60% do patrimônio a 3x na compra
  parada, os 40% de reserva em escada (−10% → 5% da reserva, −15% → 10%, −20%
  → 15%, −25% → 20%, −30% → 25%, contados da maior alta de fechamento), os
  US$ 1 mil do mês na reserva, tudo vendido na venda do ciclo e vendida de
  0,5x até a compra seguinte. Começando em 12/2018 com as datas da aba
  Bitcoin, o plano como escrito é LIQUIDADO em 13/03/2020: 13 degraus de 2019
  até US$ 9.044 levaram a liquidação a US$ 3.750, e o financiamento a subiu.
  Com as datas aprendidas sobrevive passando a 5,1% dela (US$ 1,18 mi); desde
  2017, liquidado nas duas agendas. A afirmação não se sustenta segurando: 3x
  com tudo em 19/12/2018 tem a liquidação a US$ 2.560 na entrada, nunca abaixo
  de US$ 1.961, e é liquidado em 09/11/2022 depois de pagar US$ 162 mil de
  financiamento; 60% a 3x leva a liquidação a zero em 02/2020 e o
  financiamento a traz de volta a US$ 20 mil em 2026 (não liquida, US$ 126
  mil). O que segura é um CORTE: ordem parada a 20% da liquidação que reduz a
  posição até ela ficar à metade do preço — as 15 combinações de 10% a 30% e
  volta de 40% a 60% nunca liquidam em 8 colunas (agendas, inícios,
  financiamento e custo em dobro); sem ele, 6 de 8 liquidam. Custa onde a
  sorte segurou (US$ 1,18 mi → 476 a 806 mil). Sem a escada, o plano nunca é
  liquidado e faz US$ 2,27 mi desde 12/2018, contra US$ 346 mil à vista. Na
  grade de 256, o plano como escrito é o 223º com as datas da aba Bitcoin
  desde 12/2018, e a melhor (100% a 3x, vendida de 1,5x) passa a 2% da
  liquidação: escolha depois de ver. A aba Alavancada mostra o plano hoje
  (vendido desde 31/10/2025, a compra parada a US$ 48.939 e a liquidação que
  ela teria), as contas e a liquidação de cada uma sobre o preço.
  `npm run medir-plano` e `npm run testar-plano`.

- **Anos de acumular e anos de esperar: o ano inteiro não salva, o piso não
  segura o financiamento, o à vista sobe a liquidação — e a HBAR vendida na
  pancada ganha de segurar a HBAR sem ganhar do sorteio (07/12, à noite), a
  pedido: "anos de acumulação e anos de não fazer nada só deixar o dinheiro lá
  [...] 500 para margem e outros 500 spot" e "a Hbar [...] vender depois de uma
  subida absurda".** A liquidação de 2020 foi da RESERVA, que crescia com o
  lucro de 2019: 13 degraus de US$ 3.666 a US$ 11.628 levaram a liquidação de
  US$ 1.778 a US$ 3.750, o financiamento a US$ 3.848, e a marcação de 13/03/2020
  desceu a US$ 3.802 (a negociada, US$ 3.622); sem a escada ela estava em
  US$ 244. Três peças em `RegrasPlano`, nas 8 colunas do corte: a escada só no
  1º ano (`acumulacaoDias`) liquida nas mesmas 6 (os degraus caros vieram do dia
  149 em diante); só nos primeiros 30 a 120 dias, nenhuma, e ganha de sem escada
  nas 8 — mas com 150 dias liquidam 2, passa a 5% numa coluna e o corte foi
  visto em dois ciclos: escolha olhando. O piso do ciclo (`piso`: nenhuma compra
  deixa a liquidação acima da menor mínima desde a saída) salva 12/2018
  (US$ 3,87 mi) e liquida em 4, porque o financiamento sobe a liquidação depois
  da última compra. Metade do aporte à vista (`aporteAVista`) liquida em 8 de 8
  sem o piso e rende menos em todas com ele: o que abaixa a liquidação é o
  dinheiro NA conta. Nunca liquidados: as 6 versões com o corte e o plano sem a
  escada, que ganha da escada com corte em 6 de 8. A HBAR (`acumularAVista`,
  US$ 500 por mês, regra escrita antes): vender tudo na pancada e recomprar no
  preço de antes da subida faz 1,86x o segurar desde 10/2019 e 2,43x desde 2022,
  mas no sorteio (dias quaisquer, recompra na distância real das pancadas) a HBAR
  fica no percentil 59, e nas 30 moedas a regra passa da mediana em 13 desde o
  1º mês e em 17 desde 2022; o BTC com o mesmo dinheiro faz US$ 86,1 mil contra
  62,7 e ganha em 25 de 30; a cauda é ZEC 0,08x e BNB 0,16x. O ganho é ter menos
  altcoin. `npm run medir-plano`, `npm run testar-plano`, `npm run
  testar-pancadas` e `npx tsx scripts/estudar-moeda.mts HBAR`.

- **A estratégia do ciclo de 2026 está ao vivo, e ainda não comprou (07/12, à
  noite), a pedido: "coloque esse algoritmo no ao vivo [...] ela teria comprado
  ou ainda não comprou [...] com alerta de que iria comprar".** Três contas
  desde 12/2018 com as datas APRENDIDAS (`ESTRATEGIA_2026`): sem a escada (a
  recomendada), a escada só com os aportes desde a compra (`escadaDoAporte`, a
  versão do usuário: o lucro fica parado) e ela com o corte. Nas 8 colunas, a
  sem escada nunca liquida; a dos aportes não liquida com o custo de verdade
  (US$ 3,06 mi desde 12/2018 nas datas da aba Bitcoin, 0,92 nas aprendidas),
  passa a 11% da liquidação desde 2017 e liquida 2 vezes com o financiamento em
  dobro; o corte a segura nas 8. Em 07/12 as três estão vendidas desde o topo
  de 18/10/2025 (US$ 106.470), o fundo candidato é US$ 40.782 (05/12) e a
  compra parada, US$ 48.939; a máxima do perpétuo no dia foi US$ 48.750. O
  alerta (`lib/alertaEstrategia.ts`, `lerAlerta`) é o mesmo na página
  (`AlertaDaEstrategia`, sobre a vela ao vivo, com aviso opcional do navegador)
  e no Telegram (`npm run plano-alerta`, dentro do retrato do workflow, com a
  memória em `data/plano-alerta.json` na branch `dados`): "perto" a 3% do nível
  — escolha de tela, não medição — e "executou" quando a máxima passa dele. No
  mesmo dia, a pedido ("crie um gráfico ao vivo com uma carteira começando do
  0"), a **carteira do zero** (`carteiraDoZero`, `INICIO_DO_ZERO` = 07/12/2026,
  `CarteiraDoZero`): as três contas desde aquela abertura, US$ 10 mil e US$ 1 mil
  por mês, os dias fechados da montagem e o ponto de agora refeito a cada negócio
  do perpétuo (`patrimonioAoVivo`, que já conta a compra se a máxima passar da
  ordem com a página aberta; conferido contra o motor no fechamento seguinte, a
  diferença é o financiamento do dia). Começando hoje ela fica em dólar até a
  compra: a vendida só abre no sinal de topo. E a sem escada aqui (US$ 791 mil)
  não é a de "O seu plano" (US$ 2,27 mi): lá as datas são as da aba Bitcoin,
  tiradas depois de ver os ciclos; a página diz isso ao lado.

- **O guia "How to Use AI to Win at Trading" medido aqui: o Momento e o Turbo
  ao vivo estão fora de tudo que a medição viu, e os robôs ganharam um nível de
  desligar (19/12), a pedido: "faça o que dá para fazer [...] e do BTC que
  estamos fazendo também?".** Com 71 dias ao vivo (desde 08/10), o Momento fez
  −36,4% e o Turbo −40,9%: piores que TODAS as 927 janelas de 71 dias de
  01/2024 a 09/2026 (as piores, −26,0% e −35,8%); o Caça-monstra no percentil 4,
  o Fluxo no 16, o das grandes no 55 (`posicaoNaMedicao`, no cartão de cada
  robô). O nível de desligar (regras 16 e 18 do guia: escrito antes, sem
  negociar depois) é a ponta de baixo do intervalo de 95% da queda máxima no
  bootstrap — Momento −53,9%, Turbo −64,9%, Caça-monstra −57,7%, Fluxo −43,4%,
  grandes −63,9% —, e passar dele grava `EstadoRobo.desligadoEm`: o robô não
  abre posição nova e não religa sozinho. Em 19/12 nenhum passou (o Momento está
  a −40,4%). No BTC, o desligar já estava na regra (o fechamento abaixo do fundo
  confirmado é "fundo falso" e vende tudo), e o tamanho pela volatilidade
  (regra 13, `RegrasPlano.alvoVol`, desligado) reprovou: 60% ao ano ÷ a
  volatilidade de 60 dias, entre 0,5x e 1,5x, melhora a sem escada nas 8
  colunas (0,79 → 1,08 mi desde 12/2018 nas datas aprendidas), mas o ganho é de
  uma compra (01/2023, volatilidade de 30%), só encolhendo ela perde, e nas
  datas da aba Bitcoin 5 das 9 variações rendem menos. A faixa do ao vivo não se
  aplica ao ciclo: uma compra por ciclo, e o guia pede ~1.100 operações para um
  t de 2. Notícia como nota (regras 01–03) fica de fora: pede chave de API.

- **A revisão geral: três defeitos no ao vivo, nenhum olhar-o-futuro, e os dois
  meses novos perderam nos cinco robôs (24/12), a pedido: "revise o código, as
  análises, as decisões [...] deixando eles reais para serem replicados".**
  Defeitos: (1) as rotas ao vivo serviam o preço da ÚLTIMA visita com a hora de
  agora (armadilha nº 11) — foi ele que pôs o Momento a −47,1% em 19/12, quando
  estava em −40,6%; (2) pela mesma porta, na primeira hora depois das 00h UTC uma
  vela lida às 23h50 passava por fechada nas páginas do BTC; (3) o robô ao vivo não
  via o RESTO DA HORA da entrada: em 268 entradas do Momento, uma, a IRYS de 24/10,
  caiu 25,1% nela e voltou — o stop teria executado, e o robô saiu a −5,8% (~US$ 8 a
  mais). `velaDaEntrada` a lê em velas de 1 minuto; as entradas antigas não foram
  refeitas. O que está certo: cortar a série em 60 datas não muda nada antes do
  corte em 12 modelos do BTC (`npm run testar-causal`); de 08/10 a 30/11 o motor
  reproduz o ao vivo (Momento −23,4% contra −21,3%, Fluxo +2,5% contra +3,4%); e a
  régua de custo cobra 0,115% por lado onde o livro lido na entrada mais a taxa dá
  0,072%, em 253 entradas — fica, porque o livro da SAÍDA por stop ninguém leu.
  Em 10–11/2026, que nenhuma escolha viu, com o BTC a −28,7%: Momento −25,5%, Turbo
  −30,4%, Caça-monstra −21,4%, Fluxo −1,9%, grandes −2,2%, o fundo −9,8%. O Sharpe do
  Momento na janela inteira vai de 2,54 a 2,28 e o deflacionado de 92% a 85%; o do
  fundo, de 2,85 a 2,60 — ele segue o melhor por risco. E não escolher a janela
  (nove subcontas iguais, `docs/preregistro-conjunto.md`) REPROVOU: em tempo real a
  queda é menor (−39,2% contra −42,5%) e o Sharpe também (2,41 contra 2,55 do
  walk-forward). Nenhuma regra mudou, nem o nível de desligar: a revisão grava em
  `data/robos-revisao.json`, à parte, porque regravar a medição mudaria o nível.
  `npm run medir-robos -- --conjunto [robos.json]`.

Se você for propor algo novo, meça primeiro. Se não der para medir, escreva que
não deu.

---

## Como rodar

```bash
npm install
npm run dev          # a aplicação
npm run panorama     # o retrato de todas as moedas → data/panorama.json
npm run carteira     # a carteira fictícia → data/carteira.json
npm run robos        # os robôs ao vivo → data/robos.json
npm run medir-robos  # a medição dos robôs e a mesa de risco, com o mesmo motor → data/robos-medicao.json
npm run baleias      # as baleias da Hyperliquid agora (de 4 em 4 h) → data/baleias-hl.json
npm run medir-baleias # seguir as baleias funciona? (cache de scripts/baixar-baleias.mts) → data/baleias-medicao.json
npm run insiders     # criadores e VCs: para onde foi o supply da gênese (vida inteira; `-- --rodada` só anda para frente) → data/insiders.json
npm run medir-insiders # depósito de insider em corretora antecede queda? → data/insiders-medicao.json
npm run previsao     # a nota de hoje de cada moeda, com os pesos medidos (uma vez por dia) → data/previsao.json
npm run medir-previsao # o algoritmo de previsão funciona? → data/previsao-medicao.json
npm run baixar-cdd   # o CDD diário da Blockchair, sem chave, para o CVDD → data/btc-cdd-diario.json (à mão, no main)
npm run medir-ciclo  # o padrão dos 1.064 / 364 dias e a grade → data/ciclo-medicao.json (à mão, no main)
npm run medir-vix    # a regra do VIX (>30 compra, <15 apara): passado, grade, placebo e o futuro → data/vix-medicao.json (à mão, no main)
npm run baixar-perpetuo-btc # as velas diárias e o financiamento do perpétuo BTCUSDT da Binance → data/btc-perpetuo-diario.json (à mão, no main)
npm run medir-alavancado    # a conta alavancada: a grade, os dois robôs, os inícios e os ataques → data/alavancado-medicao.json (à mão, no main)
npm run plano-alerta # o alerta da estratégia de 2026 (perto de comprar / comprou) pelo Telegram → data/plano-alerta.json (no workflow, dentro do retrato)
npm run medir-plano  # o plano de 07/12 (60% a 3x, escada na reserva, vendida de 0,5x): contas, afirmação, grade e corte → data/plano-medicao.json (à mão, no main)
npm run dados        # traz para data/ os dados vivos do robô (branch `dados`)
npm run testar-causal # os 12 modelos do BTC não olham o futuro: a série cortada em 60 datas não muda o passado (lê a Bitstamp)
npm run testar-janela # a leitura ao vivo não serve preço velho (`-- --rota` contra a aplicação rodando)
```

Não há chave, `.env` nem banco. O estado inteiro mora em `data/` — e **os arquivos
que o robô grava moram na branch `dados`, não no `main`** (armadilha nº 10). No
disco local eles só aparecem depois de `npm run dados`.

O GitHub Actions (`.github/workflows/monitor.yml`) roda `panorama` + `carteira` +
`robos` + `baleias` + `insiders` + `previsao` + `plano-alerta` + `garimpar` + `placar` + `fluxo-binance`, e `medir-sinais` uma vez por dia, e
commita o resultado **na branch `dados`** (`scripts/dados.sh`), que a Vercel não
vigia. **O cron pede 48 execuções por dia e o GitHub entrega cerca
de sete** — é limitação da plataforma, contornada pela DURAÇÃO de cada execução
e não pela frequência delas (ver logo abaixo).

### Os três relógios, que são diferentes de propósito

| o quê | com que frequência | onde roda |
|---|---|---|
| preço, 24h e a MARCAÇÃO da carteira | **~3 segundos** por WebSocket direto da Binance; 15 s pela consulta quando ele cai | no navegador de quem está com a página aberta |
| financiamento | 60 s (15 s sem o WebSocket) | idem, pela `/api/vivo` |
| a VELA DE HOJE do perpétuo BTCUSDT contra as ordens do robô alavancado | pelo WebSocket da Binance (`btcusdt@kline_1d`); 15 s pela `/api/perp-hoje` quando ele cai | no navegador, na aba Alavancada (`components/VelaPerpAoVivo.tsx`) |
| a VELA DE HOJE do BTC e a busca do fundo (o motor do ciclo) | **negócio a negócio** pelo WebSocket da Bitstamp, refeito a cada 1,5 s; 15 s pela consulta das velas de hora quando ele cai | no navegador, na aba Bitcoin (`components/cicloVivo.ts`) |
| preço e posicionamento por cima do retrato velho | a cada montagem da página | no servidor, quando o retrato passa de 100 min |
| as DECISÕES: viés, abrir e fechar posição, garimpo | **22 min, contínuo** | GitHub Actions |

O terceiro era o gargalo, e o conserto veio pela DURAÇÃO e não pela frequência.

Medido pela API do GitHub nas 40 execuções mais recentes: todas com sucesso,
nenhuma cancelada, e o intervalo entre CRIAÇÕES indo de 2,0 a 5,2 horas — com o
cron pedindo uma a cada 30 minutos. O `schedule` do GitHub atrasa e descarta sob
carga; das 48 pedidas por dia chegam cerca de sete. Nenhum ajuste de cron
alcança isso.

O que alcança: **cada execução dura cinco horas em vez de trinta e cinco
minutos**. O teto de um job são seis horas, e em repositório público o minuto de
runner é gratuito e sem cota. Sete execuções de cinco horas somam 35 horas de
cobertura para um dia de 24 — a sobra vira sobreposição, que o grupo de
concorrência enfileira. Vigilância contínua sem serviço externo, sem token e sem
custo.

**MEDIDO DEPOIS DE 24 HORAS NO AR**, e o resultado é melhor do que a previsão
em coisa nenhuma que importe:

| | antes | depois |
|---|---|---|
| retratos por dia | 14 | **68** |
| intervalo mediano | 38 min | **22 min** |
| maior buraco | **4,7 h** | **24 min** |
| buracos acima de 1h | 16 de 45 | **0 de 80** |

A previsão era de 12 minutos entre retratos e saiu 22 — o `monitor` demora mais
no runner do que eu supus. Fica o número medido, não o previsto. O que importava
era o buraco, e ele saiu de 4,7 horas para 24 minutos, com ZERO vãos acima de
uma hora em 80 intervalos.

O RISCO QUE EU SINALIZEI NÃO SE MATERIALIZOU: comparados um retrato de antes e
um de depois, a completude do dado não mudou (72→73 moedas, 1→2 sem motor, 0 sem
preço). Os nós RPC públicos aguentaram as 6x. O que subiu de verdade foi o
histórico: de ~1.200 para ~4.960 linhas por dia, o que projeta ~38 MB para o mês
contra os 12 MB do desenho. Se ficar pesado, o número a mexer é o `% 4` do
retrato.

**Com as em vista o teto chegou, e a conta de antes estava errada.** Ela usava
os 68 retratos por dia de 23/09; medido em 24/09, com as em vista, foram 41
retratos em 10,1 h — um a cada ~15 min — com 113 moedas e 284 bytes por linha:
**3,12 MB por dia, 97 MB num mês de 31 dias, 101 MB com o `pp`**. O GitHub
recusa arquivo acima de 100 MB, e a recusa derruba o push INTEIRO: retrato,
carteira e garimpo parariam juntos. Por isso, desde outubro, o histórico é
**um arquivo por quinzena** (`historico-AAAA-MM-1.jsonl` e `-2`, ~52 MB), e o
nome mora num lugar só (`lib/historico.ts`). Setembro fecha mensal, perto de
51 MB. `npm run auditar-dados` reprova arquivo acima de 80 MB: se reprovar,
encurte o pedaço em `arquivoDoHistorico` antes de o push começar a falhar.

As execuções agora aparecem como `cancelled` na aba Actions com frequência, e
isso é o mecanismo funcionando, não falha: é a execução PENDENTE sendo
substituída por uma mais nova enquanto a atual roda suas cinco horas.

O que segura o estrago desses vãos é o caminho de velas da carteira: um stop que
aconteceu às 3h dentro do buraco é registrado às 3h e no preço do stop, não no
retrato das 6h30. O que atrasa de verdade é ABRIR call nova.

---

## Arquitetura

### As três camadas de dados (`lib/snapshot.ts`)

A página nunca calcula tudo na hora — custa 20 s e função serverless morre em 10.

1. **GitHub raw** — `data/panorama.json` como está no repositório agora.
2. **Disco** — o mesmo arquivo, congelado no build.
3. **Cálculo** — caro e sempre certo; existe para o primeiro deploy.

### A camada viva

Quando o retrato passa de 100 minutos, `refrescar()` refaz por cima **o que é
barato e envelhece rápido**: preço, open interest, posicionamento, nota — duas
requisições por moeda. O que não cabe é o estágio de vida (seis meses de
histórico).

**A leitura é recalculada junto**, porque `lerVies` é pura e os sinais que ela
precisa acabaram de ser lidos. Sem isso a página mostrava preço novo embaixo de
veredito velho — foi o que fez a AKE aparecer como "em queda longa" no dia em que
subiu 117%.

### A camada viva do NAVEGADOR

A camada acima conserta o retrato no instante em que a página é montada. Daí em
diante a aba fica parada até alguém recarregar, e o `revalidate` da página é de
cinco minutos: um pump de 120% cabe inteiro nesse intervalo.

`/api/vivo` devolve preço, variação de 24h e financiamento de todas as moedas
vigiadas — **duas requisições à Binance para qualquer número de moedas e de
abas**, porque os dois endereços servem a praça inteira de uma vez e o
`next.revalidate` deduplica no servidor. `components/vivo.ts` mantém UMA
assinatura por página, que dorme quando a aba sai de vista.

**E O PREÇO VEM DIRETO DA BINANCE, SEM PASSAR POR SERVIDOR NOSSO.** Depois da
primeira consulta, o navegador abre um WebSocket público no perpétuo com o
miniTicker das moedas vigiadas — o mesmo último negócio e a mesma abertura de 24h
que a consulta devolve. Custo para o Vercel e para o GitHub: zero, porque a
conexão é do navegador de quem olha com a Binance. Com ele de pé a consulta cai
para uma por minuto, só pelo financiamento.

Medido em 23/09 com as 71 moedas numa conexão: ~19 mensagens e 4 KB por segundo,
cada moeda de ~3 em ~3 s; a tela publica no máximo uma vez por segundo. Três
coisas que foram medidas e estão no código:

- **O endereço é `/market/stream`, não o `/ws` da documentação antiga.** O `/ws`
  ABRE e fica mudo — zero mensagens em quinze segundos. Por isso há um vigia:
  sem primeira mensagem em 10 s, ou nada em 30 s, a conexão conta como falha.
- **Na falha a consulta de 15 s assume na hora**, e a religação espera o dobro a
  cada falha seguida, de 5 s a 5 min. A tela diz por qual canal o preço chega.
- **O proxy deste ambiente de desenvolvimento não deixa o Chromium abrir
  WebSocket** (403 no upgrade). O caminho de reserva foi visto no navegador; o do
  WebSocket é exercitado no Node por `npm run testar-vivo` (com `npm run dev`
  de pé), pela `assinarVivo`, que é a mesma assinatura sem React: abrir,
  receber, publicar no máximo uma vez por segundo, derrubar, religar, aba
  oculta, aba de volta, dormir. Onze casos, e ele sai com erro se algum falha.

Quem consome: as células de preço e 24h da tabela (`PrecoVivo`), a carteira
(`CarteiraPanel`, que remarca as posições com `remarcar`) e os robôs
(`useRobosMarcados`, de `components/robosVivo.ts`, que o ao vivo e a mesa de
risco dividem). O número do retrato é
sempre o ponto de partida e nunca some — se a rota não responder, a célula fica
exatamente como estava.

Medido em 04/09 com a página aberta: a CAP estava no retrato a US$ 0,07056 com
−3,8% em 24h e ao vivo a US$ 0,04501 com −38,3%. Trinta e seis por cento de
diferença, na tela, marcada como atual.

**A carteira NÃO decide ao vivo, só marca.** Abrir e fechar exige o histórico
inteiro, as regras de saída e o caminho de velas — isso é do `npm run carteira`.
Uma posição que já passou do stop aparece passada do stop, sinalizada, até o
retrato seguinte fechá-la com a hora certa.

### As abas (13/10)

O site tem oito abas (a sétima, Previsão, `/previsao`, de 10/11; a oitava, Alavancada, `/alavancada`, de 07/12, com o plano do mesmo dia), e **cada uma é uma rota, não estado**: Bitcoin (`/`),
Radar (`/radar` e `/radar/[symbol]`), Robôs (`/robos`, com `/robos/medicao` e
`/robos/mesa`), Carteira (`/carteira`), Garimpo (`/garimpo`) e, desde 09/11,
Baleias (`/baleias`). Com a sexta, a barra passa de 390 px e rola de lado no
celular — e rola sozinha até a aba ativa (`AbasDoSite`). Até 13/10 o radar
era uma página só, com dez arquivos de `data/` pedidos para mostrar qualquer um
deles e as posições dos robôs no fim de tudo.

- **A barra mora no layout raiz** (`app/layout.tsx`, `AbasDoSite` de
  `components/Abas.tsx`) e a aba ativa sai de `useSelectedLayoutSegment`. Aba
  nova entra em `ABAS_DO_SITE`; parte de uma aba entra como rota embaixo dela,
  com `SubAbas` no layout da aba — é o que `app/robos/layout.tsx` faz.
- **Cada aba busca só o que mostra**, com `revalidate = 300` como o radar sempre
  teve, e usa a moldura de `components/Pagina.tsx` (`Pagina`, `Cabeca`, `Secao`):
  a mesma largura da barra (6xl) e o índice de âncoras das seções.
- **O resumo do placar fica no Radar, acima das candidatas** (`PlacarResumo`), e
  o placar inteiro na Carteira (`PlacarPanel`). Separar a página não podia levar
  junto a razão de o placar vir antes das recomendações.
- **O ao vivo dos robôs recebe só as curvas medidas** (a faixa de cada cartão),
  não os ~300 KB de `robos-medicao.json`: o resto não precisa viajar até o
  navegador.
- **Celular**: a barra perde a marca abaixo de `sm` para as cinco abas caberem em
  390 px, e tabela larga rola de lado dentro do cartão (`min-w-*` com
  `whitespace-nowrap`) em vez de quebrar cada célula em três linhas. Conferido em
  13/10 no Chromium, claro e escuro, em 390 e 1280 px: nenhuma aba rola de lado.

### Os módulos

| arquivo | responsabilidade |
|---|---|
| `lib/onchain.ts` | JSON-RPC: saldos, logs, supply, bloco de nascimento, e tudo que toca uma carteira (`movimentosDaCarteira`). Sabe qual nó serve o quê — e o de log da BSC guarda só ~100 h |
| `lib/explorador.ts` | o Blockscout como fonte de log, **sem chave**, na Ethereum e na Base. Uma requisição por mil eventos onde o nó pedia centenas de faixas. A BSC não tem instância gratuita, e por que está escrito lá |
| `lib/watchlist.ts` | as moedas, com contrato e carteiras mapeadas. **Cada entrada tem a justificativa da identificação** |
| `lib/lifecycle.ts` | estágio do ciclo (`lerVida`) e o viés (`lerVies`) |
| `lib/motor.ts` | "ainda existe quem empurre esta moeda?" — quatro testes |
| `lib/detentores.ts` | concentração: quem recebeu o supply na gênese |
| `lib/vesting.ts` | emissão: o supply travado está parado ou saindo? |
| `lib/estudo.ts` | como CADA moeda se move — memória, volatilidade, assimetria |
| `lib/placar.ts` | o painel acertou? Lê o histórico de emissões |
| `lib/carteira.ts` | a carteira fictícia. **Não importa nada de `node:` no topo** — `remarcar` roda no navegador |
| `lib/robos.ts` | os robôs: as regras (`ROBOS`), o motor puro (`percorrer`, `decidir`, `fechar`, `marcar`) e a leitura para a página. **O mesmo motor roda a medição e o ao vivo** — e também não importa nada de `node:` |
| `lib/hyperliquid.ts` | as baleias da Hyperliquid: o ranking público, as execuções e a **regra para trás** (`posicoesEm`), a soma por moeda (`agregar`), a leitura ao vivo — consenso, espertas, fluxo, custo médio, faixas de liquidação (`lerMoedas`) — e o casamento com a Binance pelo preço (`casarComBinance`). **Puro e sem `node:`**: a página o importa |
| `components/BaleiasPanel.tsx` | a aba Baleias: onde estão agora (`BaleiasAgora`) e o que foi medido (`BaleiasMedidas`); e o cartão da moeda na página dela no Radar (`BaleiasDaMoeda`), que separa "negocia na Hyperliquid sem baleia" de "não negocia lá" pelos `pares` da leitura. As cores do consenso são azul/vermelho, e não o verde/vermelho do resto do site — o par do site reprova na separação para daltonismo |
| `lib/juizBaleias.ts` | **a régua dos dois juízes das baleias**: Spearman, t, os dias que não se sobrepõem e o veredito do pré-registro (`vereditoDoSinal`, `vereditoDoSuporte`). A reconstrução e a coleta para frente usam estas funções — mudar o critério é mudar aqui, e a mudança vale para os dois |
| `scripts/hl-api.mts` | o pedido à API da Hyperliquid com o teto de peso (1.000 por minuto, o minuto inteiro de espera no 429), o mesmo para o download e para o coletor ao vivo |
| `lib/marketmakers.ts` | as carteiras dos market makers (Wintermute, DWF Labs, GSR, Amber, Cumberland, Jump, Auros, Galaxy), **cada uma com a fonte** — `oficial` (a firma publicou) ou `etherscan` (etiqueta pública, rótulo de terceiro) — e as redes em que vale. Entram em toda moeda da rede com o papel `marketmaker` (`comMarketMakers`, no radar), no monitor e no histórico. **Puro e sem `node:`** |
| `lib/insiders.ts` | os criadores e os VCs: para onde vai o supply da gênese. Os dois níveis de insider, a classe do destino pela etiqueta e **pelo comportamento** (endereço de depósito = repassa 80% ou mais a corretora com etiqueta; mais de 50 destinos = infraestrutura), os eventos do pré-registro (`eventosDe`), o resumo da tela e o texto do aviso. **Puro e sem `node:`** |
| `scripts/insiders.mts` | a leitura: três passadas de `eth_getLogs` filtrado pelo remetente nos nós públicos da Ethereum (o Blockscout dá dez requisições por ~40 min). **Dois ritmos**: a vida inteira (2 a 14 min por moeda, à mão ou uma por rodada quando passa de 7 dias) e `--rodada`, de 4 em 4 h no workflow, que só anda para frente e avisa depósito novo. Faixa perdida na rodada e a moeda não avança |
| `scripts/medir-insiders.mts` | a medição do pré-registro: o retorno relativo de 1, 3 e 7 dias depois de cada evento, contra a mediana dos perpétuos (velas de `.cache/robos/`) |
| `scripts/corretoras-rotuladas.mts` | gera `data/corretoras-rotuladas.json` do conjunto aberto `dawsbot/eth-labels`: só o que é custódia (o filtro é pelo fim do nome da etiqueta), de todas as redes num conjunto só |
| `lib/previsao.ts` | o algoritmo de previsão: as oito entradas de uma moeda só com o passado (`entradasDaMoeda`), o posto dentro do universo do dia, a nota, a regressão dos pesos; e o BTC (`entradasDoBtc`, a logística). **Um motor só**: a medição e o ao vivo chamam as mesmas funções, e o ao vivo não ajusta nada — lê os pesos medidos. **Puro e sem `node:`** |
| `scripts/medir-previsao.mts`, `scripts/previsao.mts` | a medição (soma as velas de `.cache/robos/` em dias, ajusta no desenho, testa na validação e na reserva, e o BTC contra a taxa-base) e a nota de hoje, uma vez por dia UTC no workflow |
| `components/PrevisaoPanel.tsx` | a aba Previsão: os três vereditos antes do ranking, o gráfico dos décimos, o ranking de hoje, o BTC e os pesos. A palavra da nota é "acima do mercado", nunca "vai subir" |
| `lib/quant.ts` | a mesa de risco: a ficha (`fichaDe`), o Sharpe probabilístico e o deflacionado, a trilha mínima, o bootstrap estacionário, o PBO por CSCV, o walk-forward, a paridade de risco do fundo (`paridadeDeRisco`, e `fundoAoVivo` para a página). **Puro e sem `node:`**: a medição e a página usam as mesmas funções |
| `lib/cicloBtc.ts` | o padrão dos 1.064 / 364 dias (com `datasPeloPassado`, as datas que se sabiam em cada dia: a média das durações conhecidas até ali, de 07/12, para a conta alavancada; a publicada não usa): a versão que se corrige pelo preço (`simularAdaptativo`, com a compra parada dentro da vela), a vendida (`simularComVendida`), o livro de ordens (`simularExposicao`, `agendaDaPublicada`, `agendaParaOutraMoeda`), a zona dos 364 dias (`simularZona`, `ZONAS_DO_FUNDO`), o calendário literal e o segurar, sobre as velas diárias da Bitstamp. **Puro e sem `node:`**; a aba Bitcoin roda a cada montagem e marca as operações no gráfico (`PriceChart`, prop `ciclo`) |
| `lib/graficoCiclo.ts`, `components/GraficoCiclo.tsx` | as operações do ciclo sobre o preço: o mapa semanal desde 2013 (`geral`, `faixas`) e os quadros de zoom em velas diárias, cada operação com o motivo que o motor gravou, a mínima acompanhada, o nível da ordem e as compras da zona. **Lê o motor, não refaz a regra**; o texto do porquê sai daqui |
| `lib/velaDeHoje.ts` | a busca do fundo AO VIVO: a vela de hoje das velas de hora da Bitstamp (`diasDasHoras`), a série diária com os dois últimos dias pelas horas (`juntarDias` — a última vela de `/api/candles` é sempre a do dia em que foi lida, aberta, e nunca conta como fechada), cada negócio por cima (`comNegocio`) e o MESMO `simularComVendida` com a vela aberta como último dia (`cicloAoVivo`), separando o que executou dentro da vela (vale) do que depende do fechamento (provisório). **Puro e sem `node:`** |
| `components/cicloVivo.ts` | a assinatura da vela de hoje na página, no desenho de `components/vivo.ts`: o WebSocket público da Bitstamp (`live_trades_btcusd`, batimento de 20 s, vigia, religação, `bts:request_reconnect`), a consulta `/api/vela-hoje` (horas de três dias, cache de 15 s por servidor) e, uma vez, `/api/candles` e `/api/financiamento-btc` (estática). Dorme com a aba oculta. `npm run testar-ciclo-vivo` a exercita no Node, com `npm run dev` de pé |
| `lib/sinaisDoFundo.ts` | os sinais de fundo da zona (Emenda 6): o CVDD diário (`cvddDiario`), o volume como múltiplo dos 30 dias antes (`multiploDeVolume`), a lei de potência ajustada só com o passado (`ajustesDePotencia`, `precoDoPercentil`), a leitura dos arquivos da Blockchair (`resumirTsvDeBlocos`, `urlDoDia`) e o post refeito por capitulação (`lerCapitulacoes`). **Puro e sem `node:`** |
| `components/CvddPanel.tsx` | o preço contra o CVDD desde 2011, a distância de cada capitulação, e a regra com a compra pelo CVDD ao lado da publicada, com as ressalvas |
| `components/CicloPanel.tsx`, `CurvaCiclo.tsx` | o painel do ciclo na aba Bitcoin: o que a regra espera agora (a ordem parada no livro), a carteira de US$ 10 mil desde 2013 em escala log, a compra parada contra a de fechamento, a zona dos 364 dias com as ordens de cada gatilho para a vela seguinte, e por que isso não prova nada |
| `lib/vixBtc.ts`, `components/VixPanel.tsx` | a regra do VIX no BTC: o casamento com o VIX da VÉSPERA (`casarVix`), a regra (`simularVix`, que aceita o estado de hoje para o futuro), as réguas (segurar e mistura fixa de mesma exposição), o placebo (`deslocarVix`) e o bootstrap em blocos dos pares (`caminhosFuturos`, com semente). **Puro e sem `node:`**; o painel fica na aba Bitcoin e lê `data/vix-medicao.json` |
| `lib/alavancado.ts` | a conta alavancada do BTC: a série (Bitstamp até 09/2019, o perpétuo depois, `montarSerie`, e o financiamento estimado antes, `modeloDeFinanciamento`), os regimes (`regimeDoCiclo`, `regimeDaMedia`, `regimeSempre`, cada um com o passo de amanhã no fim), a liquidação da Binance (`precoDeLiquidacao`, `DEGRAUS_BTCUSDT`), a conta (`simularConta`: aporte antes da abertura, a ordem do fechamento na abertura, a compra parada, a limitada e o corte dentro da vela, a mínima contra a conta, o financiamento no fechamento), a grade (`gradeDeRegras`), a escolha de cada 1º de janeiro (`escolherPeloPassado`) e a cesta (`faixasDaCesta`, `rodarCesta`). **Puro e sem `node:`**: a medição e a página chamam as mesmas funções |
| `lib/alavancadoTela.ts` | a aba Alavancada montada a cada visita: a agenda gravada (ou a escolha do ano novo, feita aqui com a grade, ~2,6 s), a conta refeita com as velas de hoje, a vela aberta por cima (`diaDeHoje`: o que JÁ executou dentro dela), a liquidação que cada subconta teria se a compra parada executar, e os eventos com o motivo. **Puro e sem `node:`** |
| `lib/planoCiclo.ts` | o plano de 07/12 sobre o motor alavancado: a fração comprada na compra parada do ciclo, a escada na reserva (limitadas armadas no fechamento da maior alta, a partir da vela seguinte à entrada), a vendida na venda do ciclo, a guarda e o corte (`simularPlano`), as fases de 07/12 à noite (`acumulacaoDias`, a escada só nos primeiros dias depois da compra; `piso`, nenhuma compra com a liquidação acima da menor mínima desde a saída; `aporteAVista`, parte do aporte em BTC fora da conta, que sobrevive à liquidação; `FASES_DO_PLANO`), a hipótese da compra parada (`seComprarNaParada`) e a grade (`gradeDoPlano`). A liquidação é a mesma `precoDeLiquidacao`. **Puro e sem `node:`** |
| `components/PlanoPanel.tsx` | o plano na aba Alavancada: a estratégia do ciclo de 2026 ao vivo (`EstrategiaAoVivo`, com `AlertaDaEstrategia`, a carteira do zero `CarteiraDoZero` e a assinatura `useVelaPerp` de `components/velaPerpViva.ts`, a mesma do `VelaPerpAoVivo`), hoje, o dinheiro das contas, a liquidação de cada uma sobre o preço (`PrecoLiquidacao` com `rotulos`), a afirmação de 19/12/2018, a medição, as fases (`PlanoFases`) e as operações com o motivo |
| `lib/perpetuoBtc.ts` | a leitura do perpétuo BTCUSDT da Binance, sem chave: velas do negociado e da marcação e o financiamento somado por dia, mais a vela de hoje (`lerPerpetuoBtc`); o download inteiro e a página usam a mesma. **Puro e sem `node:`** |
| `lib/janela.ts` | a validade de toda leitura ao vivo: `naJanela(segundos)` põe a janela do relógio na chave do cache do Next, e `lidoEm` tira a hora da FONTE do cabeçalho `Date`. **Leitura ao vivo nova usa as duas** (armadilha nº 11) |
| `components/AlavancadaPanel.tsx`, `PrecoLiquidacao.tsx`, `VelaPerpAoVivo.tsx` | a aba: o que o robô faz hoje, o dinheiro desde 2017 (`CurvaCiclo`), os outros inícios, o DCA 3x com o preço contra a liquidação, as regras de cada ano, os ataques, as operações com o motivo e o que é real; e a vela de hoje ao vivo contra as ordens no livro |
| `lib/pancadas.ts` | as PANCADAS de uma moeda (fechamento ≥ +50% em 7 dias): a forma (assimetria, agrupamento, a parte da alta que vem delas) e o teste de comprar depois, com o ataque por mês; e acumular à vista com a venda na pancada (`acumularAVista`: o aporte do mês a mercado, a venda decidida no fechamento da pancada na abertura seguinte, a recompra por limitada, em 12 aportes ou nunca, e `eventos` para o sorteio). `npm run testar-pancadas` trava os casos. **Puro e sem `node:`** |
| `scripts/estudar-moeda.mts`, `components/EstudoMoedaPanel.tsx` | o estudo de uma moeda no ciclo do BTC (`npx tsx scripts/estudar-moeda.mts HBAR` → `data/estudo-hbar.json`) e o painel dele na aba Bitcoin, com o livro de ordens da moeda nas datas do BTC e a venda na pancada (`VendaNaPancada`) |
| `lib/overview.ts` | junta tudo numa linha por moeda |
| `app/api/vivo/route.ts` | preço, 24h e financiamento de todas as moedas, em duas requisições |
| `components/vivo.ts` | a assinatura única da página: WebSocket da Binance para preço, essa rota para financiamento e como reserva |
| `components/Abas.tsx` | a barra das abas do site (`AbasDoSite`, `ABAS_DO_SITE`) e o seletor de partes de uma aba (`SubAbas`) |
| `components/Pagina.tsx` | a moldura de toda aba: largura, respiro, cabeçalho e o índice de âncoras |
| `lib/tema.ts`, `components/Tema.tsx` | o tema escolhido (04/12, a pedido: "trocar branco ou escuro o fundo e as paletas"): claro, escuro ou automático (o do aparelho, o padrão), guardado no `localStorage`. O escuro é a classe `dark` no `<html>`, posta pelo script do `<head>` (`SCRIPT_DO_TEMA`) antes de pintar; o botão com menu mora na barra de cima (`BotaoDoTema`), e quem pinta cor por JavaScript lê `useEscuro` |
| `components/robosVivo.ts` | os robôs marcados agora (`useRobosMarcados`) e o fundo ao vivo (`fundoVivoDe`), para o ao vivo e a mesa dizerem o mesmo patrimônio |
| `components/robosFormato.ts` | cor, nome curto e formatos de número dos robôs, iguais nas três partes da aba |
| `components/RobosAoVivo.tsx`, `RobosMedidos.tsx`, `MesaAoVivo.tsx` | as três partes da aba Robôs; `MesaRobos.tsx` é a mesa em si |
| `components/PlacarPanel.tsx` | o placar inteiro (aba Carteira) e o resumo de uma linha (Radar) |
| `lib/sinais.ts` | o formato de `data/sinais.json` e a leitura dele pela página |
| `lib/fluxo.ts` | `resumirFluxo`: soma o bruto do fluxo da Binance por moeda, com a cobertura de cada dia junto |
| `lib/garimpo.ts` | peneira os 526 perpétuos atrás do padrão. **Carrega a tabela medida que ordena a lista** |
| `lib/historico.ts` | o nome do arquivo do histórico e o padrão que os leitores reconhecem. **Carrega a medição que partiu o mês em quinzenas** |
| `lib/emvista.ts` | as moedas **em vista**: todo perpétuo que passou pela carteira quente da Binance e não está na lista entra no painel sozinho. **Carrega a medição que justifica isso** e o aviso do Telegram. Não moram em `watchlist.ts`, e o monitor on-chain segue só com a lista |
| `lib/guardado.ts` | de onde a página lê `data/`. **A ordem depende do ambiente**: raw primeiro em produção (branch `dados`, depois `main`), disco primeiro no resto |
| `lib/avisos.ts` | o que a carteira abriu ou fechou desde o retrato anterior, em texto para o Telegram. A memória do que já foi avisado viaja no `carteira.json` |
| `scripts/dados.sh` | baixa e grava os dados do robô na branch `dados`; faz a transição do `main` sozinho |
| `scripts/baixar-grandes.mts` | o retrato semanal das 300 maiores da CoinMarketCap, sem chave, em `.cache/grandes/` — o universo do robô das grandes. **O retrato de um domingo é o fechamento dele**: só vale da meia-noite seguinte. `npm run medir-robos` chama `baixarGrandes` sozinho |
| `scripts/baleias-hl.mts` | a leitura ao vivo das baleias, de 4 em 4 horas: as ~740 contas do ranking com US$ 5 mi ou mais, sem os market makers — classificados pelas execuções como na medição, com a classificação guardada 30 dias e semeada por `data/baleias-classes.json` —, um a dois minutos no teto da API. **Não grava** sem ranking, sem preços ou com mais de 10% das contas sem leitura. A primeira leitura completa de cada dia UTC vai para os dois jsonl do mês, o por moeda e o conta a conta |
| `scripts/baixar-baleias.mts`, `scripts/medir-baleias.mts` | a reconstrução para trás: o histórico das baleias (execuções comuns e fatias de TWAP, de hoje para trás, em `.cache/hl/`, com o teto de peso da API — ~14 horas para as 1.560 contas, retoma de onde parou) e a medição dele. **O universo é o ranking congelado de 09/11** (`.cache/hl/ranking-2026-11-09.json`), conta que não fecha fica fora, e a medição só grava `data/baleias-reconstrucao.json` com todas as contas lidas — a página lê o juiz para frente |
| `scripts/medir-baleias-ao-vivo.mts` | **o juiz** (segunda emenda do pré-registro): o mesmo critério sobre as leituras diárias do ao vivo. "Amostra insuficiente" até 90 dias de leituras, contados da primeira gravada (`historicoDesde`, que a aba usa para dizer a data — o coletor só roda depois do merge no `main`); depois grava `data/baleias-medicao.json`, que a aba mostra no lugar do aviso |
| `scripts/baixar-medo.mts` | o índice de medo e ganância da alternative.me, sem chave, de 02/2018 até hoje, em `.cache/medo.json` — o corte de "mercado com medo" do diagnóstico `--regime` e da `Perna.regime`. **O valor de um dia sai na meia-noite dele**: a decisão lê o da véspera |

### Os dados

Os que o **robô** grava (panorama, histórico, carteira, garimpo, placar, sinais,
fluxo e o estudo das em vista novas) moram na branch órfã `dados`; a lista está no `PADRAO` de
`scripts/dados.sh` e repetida no `.gitignore`. Os gerados **à mão** (detentores,
vesting, estudos) ficam no `main`: a página os lê do disco do build.

| arquivo | o que é | quem grava |
|---|---|---|
| `data/panorama.json` | o retrato completo, ~70 moedas | `npm run panorama` |
| `data/historico-AAAA-MM.jsonl` e, desde outubro, `historico-AAAA-MM-1.jsonl`/`-2` | uma linha por moeda por retrato, um arquivo por quinzena (`lib/historico.ts`). Desde 24/09 grava também o motor (`mot`), para o placar medir se motor cheio sobe mais, e desde 28/09 a regra que decidiu a leitura (`regra`, o título cortado em 40), para cada trava de `lerVies` ter placar próprio. Desde 09/11, a fração do supply nas carteiras conhecidas de market maker (`mm`). **É a memória do projeto** | idem |
| `data/detentores.json` | concentração por moeda. **17 medidas de 37 com contrato**, todas de Ethereum e Base. As 20 da BSC não têm fonte de log: 15 de 16 varridas em 06/09 perderam as 41 faixas da janela | `npm run genese` |
| `data/vesting.json` | emissão por moeda | `npm run vesting` |
| `data/estudos.json` | estudo por moeda, **as em vista incluídas**: sem ele a trava de "a moeda continua o movimento" não roda nelas (8 de 70 da lista, 6 de 39 em vista) | `npm run estudar` (`-- --em-vista` só para elas) |
| `data/estudos-em-vista.json` | **do robô, na branch `dados`**: o estudo das em vista que chegaram depois, feito pelo próprio retrato (até dez por rodada; a sem amostra é tentada de novo depois de um dia). `lerEstudo` junta os dois, e o de mão manda | `npm run panorama` |
| `data/placar.json` | o painel acertou? | `npm run placar` |
| `data/quarentena.json` | as linhas do histórico que não são o preço do perpétuo daquela hora, julgadas contra as velas de 1h: **471 em 24/09, de HEI, CAP, SYN e JCT**. O placar não toca em rede e as pula por esta lista. Linha nova fora do perpétuo não nasce mais desde o árbitro de `lib/overview.ts` | `npm run quarentena`, à mão (fica no `main`) |
| `data/carteira.json` | a carteira, com a tabela de regimes e a curva do regime anterior em `comparacao` — a tela desenha as duas | `npm run carteira` |
| `data/robos.json` | **do robô, na branch `dados`**: o estado de cada robô — caixa, posições com o stop, o rastro e a saída por posto de cada uma, a metade de hedge dos pares do Fluxo (e o custo do livro de ofertas na entrada), encerradas, curva, último dia decidido. É estado incremental, não recálculo: perder o arquivo recomeça os robôs, e por isso o script **não grava** quando o arquivo existe e não se lê | `npm run robos` |
| `data/robos-medicao.json` | a medição dos robôs de 01/2024 a 09/2026 — janelas, trimestres, sem a melhor e sem as 5 melhores, curva diária — e a mesa de risco (`quant`): fichas com intervalo, correlações, as grades com PBO, deflacionado e walk-forward, a capacidade e o fundo. Fica no `main`, gerado à mão | `npm run medir-robos` |
| `data/robos-revisao.json` | a revisão de 24/12: os robôs e o fundo em 10–11/2026 e o conjunto das nove janelas. À parte da medição para não mexer no nível de desligar. Fica no `main`, gerado à mão | `npm run medir-robos -- --conjunto` |
| `data/baleias-hl.json` | **do robô, na branch `dados`**: a leitura das baleias de agora, moeda a moeda, com o universo de contas, as espertas e a posição de cada conta lida em unidades (`unidades`) — o fluxo da leitura seguinte compara só as contas lidas nas duas, ao preço de agora (`fluxoEntre`) | `npm run baleias` |
| `data/baleias-hl-AAAA-MM.jsonl` | **do robô, na branch `dados`**: a primeira leitura de cada dia UTC, uma linha por moeda. **É o teste sem viés**: a medição de `medir-baleias` escolhe as contas pelo ranking de hoje, e este histórico não | idem |
| `data/baleias-hl-contas-AAAA-MM.jsonl` | **do robô, na branch `dados`**: a mesma leitura diária CONTA A CONTA, uma linha por dia — a posição de cada conta lida em unidades, as espertas e o preço de cada moeda. É dela que o juiz tira o fluxo de 3 dias: o histórico por moeda soma o universo inteiro de cada dia e não sabe quem estava nas duas datas | idem |
| `data/baleias-medicao.json` | a medição dos sinais das baleias (`docs/preregistro-baleias.md`), com o veredito de cada um. **Ainda não existe**: nasce do juiz para frente com 90 dias de leituras, e até lá a aba mostra o porquê e a data em que ele pode ser lido. Fica no `main`, gerado à mão | `npx tsx scripts/medir-baleias-ao-vivo.mts` |
| `data/baleias-classes.json` | a classificação de market maker de cada conta grande (mais de 300 execuções por dia), a semente do ao vivo — que a guarda por 30 dias e reclassifica até 40 por rodada. Fica no `main` | `npm run baleias -- --agora --classificar 2000 --semente` |
| `data/insiders.json` | **do robô, na branch `dados`**: por moeda, os insiders (nível 0 e 1), os endereços de depósito reconhecidos, os fluxos de 0,02% do supply ou mais com a classe do destino, os eventos e o resumo; e `fora`, as moedas que a leitura não alcança, com o porquê | `npm run insiders -- --rodada` |
| `data/insiders-semente.json` | a mesma leitura feita à mão, no `main`: o ponto de partida da primeira rodada do robô e o que a página mostra até ele gravar | `npm run insiders` e depois `npm run insiders -- --semente` |
| `data/insiders-medicao.json` | a medição dos dois eventos (`docs/preregistro-insiders.md`), com o veredito. Fica no `main`, gerada à mão | `npm run medir-insiders` |
| `data/corretoras-rotuladas.json` | 26.667 endereços de 53 corretoras com etiqueta pública de custódia (carteiras quentes, frias e de depósito). Rótulo de terceiro. Fica no `main` | `npx tsx scripts/corretoras-rotuladas.mts <accounts.csv> <commit>` |
| `data/previsao.json` | **do robô, na branch `dados`**: a nota de hoje de cada moeda do universo, com as entradas e a contribuição de cada uma, e a leitura do BTC | `npm run previsao` |
| `data/previsao-medicao.json` | os pesos, as janelas, os décimos, o diagnóstico, a parte 3 e o teste do BTC — e o modelo do BTC que o ao vivo usa. Fica no `main`, gerada à mão | `npm run medir-previsao` |
| `data/btc-cdd-diario.json` | o CDD do Bitcoin dia a dia desde a gênese, `[t, cdd, vdd, preço]`, dos arquivos diários públicos da Blockchair (um TSV por dia, `cdd_total` de cada bloco; o preço é `output_total_usd ÷ output_total`). É de onde sai o CVDD; a página lê ao vivo, por cima, até 14 dias que faltem. Fica no `main` | `npm run baixar-cdd` (~15 min na primeira vez; o cache em `.cache/cdd/` retoma) |
| `data/btc-financiamento-diario.json` | o financiamento do BTCUSDT somado por dia, desde 09/2019, e a suposição de antes (`antes`): é o que a vendida do ciclo cobra na página. Dia depois da gravação conta zero, que nunca favorece a vendida. Fica no `main` | `npm run medir-ciclo` |
| `data/ciclo-altcoins.json` | 30 altcoins (a HBAR desde 26/11) nas datas do ciclo do BTC: a distância do extremo de cada uma ao do BTC e a carteira do BTC aplicada a ela. Fica no `main` | `npx tsx scripts/ciclo-altcoins.mts` |
| `data/estudo-hbar.json` | o estudo da HBAR: pancadas, comparação com o BTC e as outras 29, o teste de comprar depois da pancada, o caminho depois do fundo de 2022, as ordens nas datas do BTC e a venda na pancada (`vendaNaPancada`: a grade de 12 regras na HBAR desde o 1º mês e desde 2022, contra o segurar e o BTC, e nas 30 moedas contra 100 sorteios). Fica no `main` | `npx tsx scripts/estudar-moeda.mts HBAR` |
| `data/vix-medicao.json` | a regra do VIX: o passado (desde 2014, desde a 1ª compra e as metades), as ordens, as curvas semanais, a grade, o placebo e os dois futuros. Fica no `main` | `npm run medir-vix` |
| `data/btc-perpetuo-diario.json` | o perpétuo BTCUSDT da Binance por dia desde 09/2019, `[t, abre, alta, baixa, fecha, baixaMarcacao, altaMarcacao, financiamento]`; a página completa por cima os dias que faltam até ontem e lê a vela de hoje. Fica no `main` | `npm run baixar-perpetuo-btc` |
| `data/alavancado-medicao.json` | a conta alavancada: a agenda de cada robô (`publicados[].faixas`, a regra de cada subconta em cada ano), os rankings de cada 1º de janeiro, os seis inícios, o DCA 3x, os ataques e os tetos de queda. A página refaz a conta com a agenda; sem o ano corrente nela, escolhe ela mesma. Fica no `main` | `npm run medir-alavancado` |
| `data/plano-medicao.json` | o plano de 07/12: as quatro contas (como escrito, com corte, sem escada, sem vendida) e o à vista em dois inícios e duas agendas, a afirmação de 19/12/2018, a posição na grade de 256, o corte em cada combinação e ataque e as fases (`fases`: as variantes, a janela de acumulação de 30 dias a sempre com e sem o piso, a fração à vista, a escada de 2019, a vela de 2020 e os degraus de cada ciclo). A página refaz o plano a cada montagem; a medição só alimenta o que foi medido. Fica no `main` | `npm run medir-plano` |
| `data/plano-alerta.json` | **do robô, na branch `dados`**: o último aviso da estratégia de 2026 (o dia da vela, o grau avisado, o nível); o Telegram só avisa quando o grau SOBE no mesmo dia | `npm run plano-alerta` |
| `data/garimpo.json` | o que o universo da Binance devolveu | `npm run garimpar` |
| `data/fluxo-binance-AAAA-MM.jsonl` | o que entrou e saiu da carteira quente da Binance, por moeda com perpétuo, **em duas portas**: `cmp`/`vnd` pelo executor de swap (varejo comprando/vendendo na DEX) e `dep`/`saq` direto (depósito/saque). Janelas cortadas na meia-noite UTC, cada uma com falhas, lacuna e a contraparte dominante. **Só existe para frente**: o nó guarda ~100 h | `npm run fluxo-binance` |
| `data/fluxo-binance.json` | o último bloco lido, a identificação de cada token (perpétuo e preço conferidos, última passagem) e a memória das em vista já anunciadas. **É daqui que sai o conjunto em vista** | idem |
| `data/fluxo-binance-resumo.json` | os últimos 7 dias somados por moeda, com a cobertura de cada dia — é o que a página lê | idem (e `-- --resumo` só refaz este) |
| `data/sinais.json` | os 25 sinais medidos sobre os 528 perpétuos, o modelo atacado e os testes do fluxo | `npm run medir-sinais`, **uma vez por dia** no workflow (`--diario`) |

---

## A carteira fictícia

US$ 1.000 entrando em toda call de compra e venda do painel, para a pergunta
"quanto eu teria hoje?" ficar na tela.

**É perpétuo, não à vista** — ela opera vendido, e vendido não existe no spot.

| regra | valor | de onde vem |
|---|---|---|
| Alavancagem | **3x** | o teto em que o stop ainda dispara antes da liquidação: 25% de preço × 3 = 75% da margem. A 4x seriam 100%, e a corretora fecharia a posição exatamente onde o stop fecharia |
| Stop | −25% de preço | fora do ruído de um dia: desvio diário mediano de 11,2% (`estudos.json`), ~2,2σ. Mais curto foi medido em 23/09 e não passou — o ganho era de uma moeda |
| Confirmação da saída | **6 h** | "painel mudou" só fecha se a leitura contrária durar seis horas. A VELVET fechou e reabriu em 37 min quando o market cap piscou nos US$ 30 mi da régua; 120 de 146 saídas por painel eram seguidas de reabertura do mesmo lado em 24 h. Entrou com 1 h em 24/09; em 25/09, já sem o vendido, o platô de 5 a 10 h ganhou de 1 h nas quatro colunas (+2,0% → +4,5%), e 3–4 h continuaram num vale — medido em dois dias que dividem quase todos os dados |
| Sem reação | **3 dias** | a posição que não andou a favor em três dias sai. Platô: 1 a 5 dias melhoram as duas metades da janela |
| Alvo | +40% de preço | o dobro da assimetria que sustenta a regra de compra (sobe +20% em 21,0% das semanas) |
| Prazo | 14 dias | as regras direcionais foram medidas em janelas de 7 e 14 dias |
| Risco por call | **3% / 2% / 1%** do patrimônio (força 3/2/1) | dobrado em 05/09: na régua anterior o pico de risco agregado era 13% de um teto de 25% e 85% do dinheiro ficava parado — a carteira não conseguia testar se a estratégia quebra a conta, que é para o que ela existe |
| Vendido | **zero desde 25/09** (¼ até então) | depois de cada call de venda o preço subiu contra a referência em 72h nos dois meses (+0,44 p.p. em agosto, +2,29 em setembro); a cauda destas moedas é para cima. A ¼, o lado vendido ainda somava −US$ 28,51 em 60 posições; sem ele −1,0% → +2,0%, as duas metades melhores. O placar continua medindo as vendas, e a tabela de regimes imprime "com vendido a ¼" a cada retrato |
| Freio de queda | a partir de −10% do pico, até ¼ do orçamento em −25% | mecânico, não medido: nunca encosta na amostra. Dois dias seguidos de tudo estopar custariam −44% sem ele e −30% com ele |
| Risco agregado | teto de 25% | cripto tem dias em que a lista inteira cai 25% junta |
| Margem exposta | teto de 50% | |
| Custo | 0,15% por lado, **sobre o nocional** | a 3x, isso é 0,45% da margem por lado |
| Financiamento | taxa real da Binance, **no período de cada moeda** | 39 das 40 negociadas cobram de 4 em 4 h, não de 8 — até 24/09 o motor cobrava a metade. Em 24/09 a mediana do painel paga 11% ao ano (0,005% a cada 4 h); os 15% a 20% de 03/09 foram contados com três cobranças por dia |
| Liquidação | margem de manutenção 0,5% | a 3x, o preço andando 33,2% contra |

**Saída pelo primeiro que acontecer:** o painel mudou de ideia (a principal — a
carteira segue as calls, então sai quando a call sai), stop, sem reação, alvo,
prazo, liquidação.

**As regras são um objeto, `Regras`, e o motor aceita qualquer uma.** `REGRAS` é
o regime publicado e `REGRAS_ANTERIORES` o que valeu até 23/09. `npm run
carteira` imprime os dois lado a lado e o publicado com cada peça desligada, nas
duas metades da janela e sem a moeda que mais ganhou — é essa tabela que decide
se uma regra entra. **Nenhuma regra de gestão nova sem passar nela**, e a coluna
"sem a melhor moeda" reprova mais do que as metades: o stop curto passava nas
duas metades e era uma moeda só.

**Em 28/09 foram testadas e reprovadas** mais seis ideias de trade: filtro de
funding na entrada, filtro de varejo lotado, confirmar a entrada, teto de risco
maior ou menor e mais tamanho na força 1. Nenhuma melhora as quatro colunas num
platô; as quatro primeiras ficam no motor, desligadas (`fundingMaxEntrada`,
`varejoMaxEntrada`, `confirmacaoEntradaH`, `riscoMaximo`), e a tabela segue
medindo três delas a cada retrato. Os números moram no comentário de `REGRAS`.

**Em 25/09, sem o vendido e com a confirmação de 6 h**, sobre as mesmas calls:
o publicado em **+4,5%** (queda máxima −8,5%, sem a melhor moeda +1,2%, metades
−1,6% e +20,0%), contra −1,0% do regime de um dia antes. Primeiro número
positivo "sem a melhor moeda" da carteira — e são 55 posições em três semanas,
o que não demonstra vantagem: é a gestão perdendo menos e deixando as compras
que dão certo correrem.

Medido em 24/09 ao meio-dia, as mesmas calls: o regime anterior em −14,1%
(queda máxima −18,7%), o publicado em **−2,1%** (−11,0%) — a gestão perde muito
menos, e lucro continua não demonstrado. **O número de 23/09, +14,8%, estava
errado**: três "alvos" da HEI eram preço de pool alheia que o perpétuo nunca
tocou (ver a armadilha nº 7). Cada peça desligada continua pior que o publicado.

E o motor liquidava o que era stop: dentro da vela ele testava a liquidação
antes do stop, e toda vela que seguia caindo depois do stop virava −100% da
margem no lugar de −75%. Uma posição em 174, a HEI de 09/09; sobre os mesmos
dados, −2,8% viraram −2,1%. Hoje a liquidação só vem primeiro quando a vela abre
além dela ou quando o financiamento a trouxe para aquém do stop.

**Stop, alvo e liquidação disparam DENTRO do intervalo entre dois retratos.**
`npm run carteira` busca as velas de 1h da Binance das moedas que podem virar
posição e percorre o caminho: a saída é no NÍVEL DA ORDEM, não no extremo da
vela, e na abertura quando a vela saltou por cima do nível. Ordem parada não
pisca — testar só as pontas dava à carteira uma paciência que ninguém tem, e
sempre na direção que a favorece.

As velas vêm do perpétuo e os preços da carteira vêm do retrato, que prefere a
pool. O caminho é **ancorado** pela razão entre os dois e recusado inteiro fora
de 0,8–1,25, porque razão de 1,4 não é base de mercado, é outra moeda. Sem velas
— e há moeda sem série — o motor cai no teste de ponta de sempre, e o script diz
quantas ficaram assim.

Medido nas 16 posições carregadas até 04/09: **todas as 16** esconderam
movimento entre retratos, mediana 2,1 p.p., maior 5,0 p.p. (SKYAI). E o que isso
mudou no patrimônio: **nada** — nada chegou perto dos limites em dois dias, a
maior excursão contra foi 12,5% de preço na TUT. `npm run carteira` imprime as
duas leituras lado a lado para isso continuar visível.

**Ela começa em 02/09/2026, não sobre o histórico.** Rodar o motor para trás daria
um número enganoso: as regras do painel foram ajustadas ao longo dos dois meses
gravados, todas depois de ver os dados.

**O que ela não cobra:** a diferença entre o preço do retrato e o preço real de
execução; a profundidade da pool (o custo é fixo, e numa pool de US$ 2 mil uma
ordem de US$ 60 move mais que isso).

**A call queimada não se repete.** Depois de QUALQUER saída, a moeda só volta a
valer quando o viés dela sair daquele lado. Sem isso a carteira recomprava a
call que acabou de morrer no MESMO retrato — reproduzido com uma moeda caindo
28% por retrato e o painel fixo em "long", ela tomou **onze stops seguidos** e
perdeu 17% do patrimônio na mesma leitura errada. Até 23/09 só stop e liquidação
queimavam, e a saída por prazo reabria no mesmo lote; com a saída por tempo, a
diferença é de −2,1% para −3,3% (refeito em 24/09; com os alvos falsos da HEI,
era de +14,8% para +5,0%).

**A unidade de cada número importa, e confundi-las já quebrou isto.** `STOP` e
`ALVO` são variação de PREÇO; `retorno` e `funding` são fração da MARGEM, ou seja
já multiplicados pela alavancagem; `RISCO_POR_FORCA` e `risco` são fração do
PATRIMÔNIO. Comparar um contra o outro
fazia o stop de 25% disparar com 8,3% de preço — ruído de um dia normal.

`npm run testar-carteira` roda os casos-limite e trava os limiares, sem tocar em
rede. **Cada um deles quebrou de verdade** — o pior fazia mil dólares virarem
1,4×10²⁸ por causa de uma linha de preço de lixo no histórico. Ele sai com
código diferente de zero quando algum caso falha, então serve de portão.

`npm run auditar-dados` confere as invariantes de tudo que está em `data/`.

---

## Os robôs

Cinco carteiras fictícias que **não seguem o painel** (`lib/robos.ts`): operam
qualquer perpétuo USDT da Binance com US$ 20 milhões de volume (o Caça-monstra
aceita US$ 5 milhões; o das grandes, só moeda de US$ 2 bi ou mais naquele dia),
quatro escolhidos por momento e uma — o Fluxo — pelo fluxo vendedor, em par com
ETH. A medição está no topo do arquivo
e no README; aqui fica o que não pode ser quebrado.

- **Um motor só.** `npm run medir-robos` e `npm run robos` chamam as mesmas
  funções. Não faça uma versão "rápida" da medição: a primeira bancada (fora do
  repositório, em Python) e a primeira versão deste motor discordaram em +210%
  contra +154% fora da amostra, e a diferença era uma regra de ordem.
- **A perna de janela mais curta escolhe primeiro** (`decidir`). Moeda que está
  entre as que mais subiram em 30 dias e as que mais caíram em 14 é a manipulada
  despejando — vendida, não comprada. Trocar a ordem custa ~70 pontos fora da
  amostra.
- **Entrada só no presente.** O ao vivo abre no preço de quando o retrato roda; dia
  sem retrato é `diasPerdidos`, e a seleção dele não é feita depois. As SAÍDAS,
  essas, vêm do caminho de velas na hora em que aconteceram — e a segunda
  parcela da pirâmide também, porque ela é ordem parada como o stop: o gatilho
  foi decidido na entrada.
- **Na vela que dispara a parcela e o stop, a parcela entra primeiro** — é o
  pior caso, e a vela não diz a ordem. E a parcela **sobe o stop para dentro da
  liquidação nova** (`acrescentar`): com preço médio mais alto, a liquidação da
  posição unificada passa o stop fixo, e sem isso a corretora fecharia tudo
  antes dele. A auditoria reprova posição com o stop além da liquidação.
- **O custo da vida real vale onde ele é simulado.** A escorregada do stop
  (`ESCORREGADA_STOP`) vale na medição e no ao vivo — os dois saem pelas velas
  de 1 h. O custo do atraso (`CUSTO_ATRASO`) é só da medição, na entrada e na
  saída por posto: no ao vivo o atraso é de verdade, e cobrá-lo de novo seria
  cobrar duas vezes.
- **A saída por posto mora na posição** (`posto`), como o stop: a que entrou
  antes da regra não sai por ela. Ela roda dentro de `decidir`, ANTES das
  entradas, com o mesmo ranking; moeda fora do ranking (sem série, volume
  baixo, a Binance não respondeu) FICA, e ranking com menos de 20 moedas não
  tira ninguém — "não consegui ler" não é "caiu".
- **O alvo de volatilidade só lê o passado** (`escalaDoTamanho`): o patrimônio
  de cada virada de dia até hoje, uma mudança por dia, e dia sem retrato (ponto
  de mais de 3 h antes da virada) fica de fora em vez de virar retorno zero —
  que acalmaria a conta e aumentaria a aposta. Com menos dias de curva que a
  janela, o multiplicador é 1.
- **O par é uma posição só, com duas metades** (`Perna.hedge`, `PernaHedge`):
  as duas abrem no mesmo retrato com o mesmo nocional, cada uma com margem
  isolada própria, e saem juntas — o hedge no fechamento da vela em que a
  principal saiu. Par sem o preço do hedge NÃO abre pela metade, e par sem as
  velas do hedge NÃO anda: percorrer só a metade principal deixaria o hedge
  num preço velho. Hedge liquidado leva só a margem dele, e o par segue.
- **O tamanho pela volatilidade é da VENDIDA do Momento** (`porVolatilidade`,
  `multiplicadorPelaVolatilidade`): na comprada ele derruba o resultado (as
  monstras são as moedas mais agitadas) e no Fluxo também. A mediana é a das
  elegíveis da perna no dia; moeda sem desvio lido entra com o tamanho normal,
  e o ao vivo e a medição leem os MESMOS fechamentos diários (`desvioDiario`,
  `JANELA_VOLATILIDADE_DIAS`).
- **As regras da corretora moram na posição** (`corretora`, `RegrasDaMoeda`),
  como o stop: a medição e o ao vivo as tiram da mesma tabela pública
  (`lerRegrasDaCorretora`), e a posição aberta antes de 09/10, sem elas,
  segue com a liquidação fixa de antes. Com elas a liquidação é refeita a
  cada vela com a margem que sobra depois do financiamento, e
  `reporMargem` devolve a liquidação para a `FOLGA_LIQUIDACAO` além do stop
  — sem caixa, liquida. Sem a tabela da Binance, a seleção do dia espera e a
  medição para: a régua antiga em silêncio não volta. Moeda sem degrau usa
  `REGRAS_PADRAO`, a tabela mais dura das comuns, nunca uma mais branda.
- **O critério "fluxo" é fração do volume, não preço** (`Perna.criterio`): a
  parte do volume em dólar da janela que foi compra a mercado (taker buy). O
  ao vivo soma as velas diárias da Binance (`k[10]` sobre `k[7]`); a medição,
  as horárias do Data Vision (coluna 10, guardada desde 08/10 — mês de cache
  sem ela é baixado de novo). Dia que falta anula a janela. O símbolo do
  hedge nunca entra no ranking da própria perna.
- **O livro de ofertas na entrada é leitura, não conta** (`livro`, só no ao
  vivo): fica ao lado de `custoLado` para conferir a régua, que cobrou de 3 a 7
  vezes o livro numa tarde de 08/10. A régua só muda com amostra na hora da
  entrada, que é o que esse campo junta.
- **A vela de 1 h da entrada fica de fora no ao vivo, e o resto dela não**
  (`velaDaEntrada`, 24/12): a de 1 h tem os minutos de antes da posição existir,
  então os de depois vêm em velas de 1 minuto. Sem conseguir lê-los, a posição
  espera a rodada seguinte.
- **O rastro de uma vela é o que estava parado quando ela abriu** — a máxima da
  própria vela só vale da seguinte em diante, como na carteira.
- **"Não consegui" não vira "não achei".** Sem lista de símbolos ou sem preço, a
  rodada não grava; sem velas ou financiamento de uma moeda, as posições dela
  esperam; com menos de 90% da praça no ranking, a seleção espera.
- **O market cap é lido, e "sem leitura" não é "grande"** (`RegrasRobo.capMinima`,
  `LinhaRanking.marketCap`). Na medição, as unidades do último retrato semanal
  FECHADO antes da decisão (o de um domingo é o fechamento dele, 23:59 UTC, e
  vale da meia-noite seguinte, por 8 dias) vezes o fechamento do perpétuo na
  véspera; no ao vivo, a lista de agora (`lerGrandes`), com as mesmas unidades
  vezes o fechamento de ontem. Os dois casam pela MESMA `casarComPerpetuos`.
  Moeda sem leitura fica fora do universo; sem a lista, ou com menos de 10
  grandes casadas (a medição nunca teve menos de 23 num dia), o robô das
  grandes não decide na rodada — nem a seleção nem o posto —, e os outros
  seguem. A vendida que cai abaixo de US$ 2 bi sai do ranking e FICA até o
  stop ou o prazo: as vendidas chegam a 12 abertas, não a 6.
- **A call queimada e o regime existem e estão DESLIGADOS** (`Perna.queimada`,
  `Perna.regime`, 05/11, `docs/preregistro-regime.md`): nenhum robô publicado
  os usa, como o filtro de open interest. A queima mora na posição (`queima`),
  como o stop: stop, rastro e liquidação queimam; posto, prazo e "sumiu" não; a
  moeda volta quando é LIDA no ranking da perna fora das k primeiras, ou depois
  da janela — sem leitura, continua queimada. O regime da véspera sai da mesma
  `regimeDoMercado` na medição (`regimeDoDia`) e no ao vivo, quando alguma
  perna o usar: os fechamentos diários do BTC até ontem e o índice de medo da
  alternative.me de ONTEM (`scripts/baixar-medo.mts`; o de hoje sai junto com
  a decisão). Sem leitura, o tamanho normal; multiplicador zero é a perna fora
  do dia, e não conta como recusa. Ligar uma delas pede a medição refeita E o
  ao vivo (`scripts/robos.mts`) passando o regime a `decidir` — hoje ele não
  passa, porque nenhum robô lê.
- **Unidades**: `stop`, `rastro` e preços são de PREÇO; `nocional`, `margem`,
  `funding`, `custoExtra` e `resultado` são DÓLARES; `tamanho` é fração do
  PATRIMÔNIO (o base, antes do alvo de volatilidade); `CUSTO_ATRASO`,
  `custoLado` e `livro` são fração do NOCIONAL por lado; `ESCORREGADA_STOP`, do
  resto da vela além do nível; `AlvoVolatilidade.anual`, volatilidade ANUAL;
  `vol` (do ranking), desvio DIÁRIO de preço; `fluxo`, fração do VOLUME da
  janela; `Degrau.manutencao`, fração do NOCIONAL, e `Degrau.desconto`,
  DÓLARES; `FOLGA_LIQUIDACAO`, PREÇO (fração da entrada); `marketCap` e
  `capMinima`, DÓLARES; `Perna.minimo`, PREÇO (o retorno da janela do lado
  apostado). No par, `margem` e `resultado` do trade
  somam as duas metades; o `hedge` do trade guarda a parte do hedge.
- **Tamanho escolhe o risco, não a vantagem — e tem teto.** Na regra de hoje o
  Sharpe fica em 2,53–2,54 de 3% a 4,25% e cai depois, porque o caixa começa a
  recusar entrada (12 recusas a 5%, 90 a 8%). Pedido de "mais lucro" por
  tamanho é pedido de mais queda, e a tabela de `npm run medir-robos` diz quanto.
- **O robô desligado não religa sozinho** (`EstadoRobo.desligadoEm`, 19/12):
  o nível sai de `data/robos-medicao.json` (`quant.fichas[].intervalo.queda[0]`)
  a cada rodada, e sem o arquivo ninguém desliga — "não li" não é queda. As
  abertas seguem até sair pelas regras delas. Religar é decisão escrita, com a
  medição refeita; e medição refeita muda o nível, o que também tem de ser
  escrito.
- **Regra nova só com a medição refeita**, e as duas colunas que mais reprovam
  aqui são "dentro da amostra" e "sem as 5 melhores". Um robô de momento que só
  ganha fora da amostra está medindo as monstras de 2025–2026, não uma regra.

`npm run testar-robos` trava os casos-limite do motor e sai com erro se algum falha.

### A mesa de risco (`lib/quant.ts`)

- **A régua de cada teste está no nome da unidade.** Sharpe sem sufixo é POR
  DIA (é o que as fórmulas pedem); o `sharpe` da `Ficha` é ANUAL, ×√365, porque
  cripto negocia todo dia. Curtose é a comum (3 na normal). `impacto` da linha
  do ranking é COEFICIENTE (fração do nocional por √dólar); `participacao`,
  fração do volume diário médio de 7 dias.
- **A grade contém a publicada**, e a medição para se não contiver: o PBO e o
  walk-forward escolhem dentro dela, e a posição da publicada é a resposta a
  "quanto da medição é escolha". Mexeu em `ROBOS`? A grade de `medir-robos`
  precisa gerar a regra nova entre as combinações.
- **O deflacionado usa o maior entre o espalhamento dos Sharpes da grade e o do
  acaso** (`varianciaDoSharpeNulo`): grade de variações parecidas espalha pouco
  e daria uma régua baixa demais. E o N "da pesquisa" (`TENTATIVAS_DA_PESQUISA`,
  377: 300 até 10/10, as 26 do loop, as 41 do robô das grandes e as 10 das
  regras para o mercado com medo) é contado por baixo — regra nova medida soma
  tentativas. O `robos-medicao.json` de 13/10 foi gravado com 367.
- **O fundo só transfere o caixa livre** (`caixaLivre` de `paridadeDeRisco`):
  margem de posição aberta não sai da subconta. O ao vivo (`fundoAoVivo`) é
  conta de cotas sobre as curvas dos robôs, sem essa trava — na medição ela
  mordeu em 1 de 33 dias 1º —, e usa o passado MEDIDO de cada livro no lugar do
  desvio de 90 dias que o ao vivo ainda não tem.
- **O impacto e o capital são só da capacidade.** `LinhaRanking.impacto` e o
  `capital` de `novoEstado` não entram na medição publicada nem no ao vivo:
  com US$ 1.000 o impacto é 0,03% por lado, menos do que a régua de custo já
  cobra a mais. O teto do último degrau em `nocionalAceito` vale em tudo, e só
  morde com milhões.
- **O ranking de cada dia é guardado** em `medir-robos` (`linhasDoDia`), com
  todas as janelas de todos os robôs e variações: foi o que levou as ~420
  simulações de horas para ~6 minutos. Linha com janela a mais não muda nada —
  cada perna lê só a dela —, e foi conferido: as janelas, as curvas e os "sem
  as 5" dos cinco robôs medidos saíram iguais aos de antes, bit a bit.

---

## As baleias da Hyperliquid

A primeira parte do "algoritmo próprio de on-chain" pedido em 09/11
(`lib/hyperliquid.ts`, aba Baleias). Na Hyperliquid a corretora é uma
blockchain: a posição de cada conta é pública pela API do site, sem chave
(`api.hyperliquid.xyz/info`), e o ranking público lista ~48 mil contas.

- **A regra para trás faz o passado sair exato — se o histórico estiver
  inteiro** (`posicoesEm`): cada execução traz a posição de ANTES dela
  (`startPosition`); a posição numa data é o `antes` da primeira execução depois
  dela, ou a de agora. Antes do começo do histórico da conta
  (`HistoricoDaConta.desde`) a resposta é NULO, não zero. Quatro coisas da API
  que custaram uma tarde em 09/11, todas no `scripts/baixar-baleias.mts`:
  - ela guarda MAIS que as 10 mil execuções mais recentes, e ler de 01/04 para a
    frente parando em 10 mil deixava sem o trecho recente as contas ativas — o
    histórico é lido de HOJE para trás;
  - as fatias de TWAP NÃO estão em `userFills`: vêm de `userTwapSliceFills`, à
    parte (uma conta teve 2.000 em quatro horas). Os dois fluxos entram;
  - no mesmo milissegundo a ordem é a do ENCADEAMENTO (`encadear`), e não a do
    `tid`, que não sobe com o tempo (51.489…, 950.785…, 284.887… seguidos);
  - evento de antes do `desde` sai: as 2.000 fatias mais recentes de uma conta
    eram de janeiro, e a posição que elas deixavam foi fechada em fevereiro por
    execução comum, fora da janela lida.
  E mesmo assim a API às vezes não entrega tudo (TWAP pesado): por isso **a conta
  só entra se fechar** — a posição depois do último evento de cada moeda tem de
  ser a de agora (`fecha` em `medir-baleias`). As que não fecham são contadas.
- **O ranking é de hoje, e escolher por ele é escolher quem acertou.** Ele guarda
  as contas que quebraram (518 das 925 com US$ 1 bi de volume na vida tinham menos
  de US$ 10 mil em 09/11), então a medição escolhe pelo VOLUME da vida (universo A)
  e mede as ricas de hoje (B) só para o registro. O juiz sem viés é o jsonl diário
  do ao vivo, de 09/11 em diante.
- **Market maker não é baleia, e o giro do patrimônio não o separa.** A posição
  de quem faz centenas de execuções por dia é estoque, não opinião. A medição e o
  ao vivo separam pelas EXECUÇÕES (mais de 300 por dia: fora). A primeira versão
  do ao vivo usava o giro do mês do ranking e reprovou na conferência: a conta
  de US$ 182 milhões que vendia US$ 156 milhões de BTC — e fazia o "consenso das
  baleias" do BTC sozinha — girava 3,2x no mês e fazia 10 mil execuções num dia.
  Conta sem classificação não entra: "não sei se é market maker" não vira baleia.
- **"Não consegui" não vira "saiu".** O ao vivo não grava com mais de 10% das
  contas sem leitura: uma conta não lida pareceria uma baleia saindo da moeda. E
  uma conta com UMA posição ilegível é conta não lida (`lerPosicoes` devolve
  nulo), não conta sem aquela posição.
- **O fluxo é das mesmas contas, ao mesmo preço** (`fluxoEntre`, terceira emenda
  do pré-registro). A leitura guarda a posição de cada conta lida em UNIDADES
  (`unidades`; a lida sem posição fica `{}`, que não é o mesmo que ausente), e o
  fluxo compara só as contas lidas nas duas leituras, ao preço de agora. A
  primeira versão subtraía o líquido em dólares de duas leituras inteiras: o
  preço andando virava fluxo, e a conta que cruzava os US$ 5 milhões do ranking
  — baixado de novo todo dia — virava compra. O juiz tira o fluxo de 3 dias do
  jsonl conta a conta pela MESMA função; não o refaça do jsonl por moeda.
- **De quatro em quatro horas, e só as de US$ 5 milhões.** O teto da API é de
  1.200 de peso por minuto por IP; a leitura de uma conta pesa 2 e a
  classificação, 20 a 120. Com as ~740 contas do universo B a leitura leva um a
  dois minutos; a de US$ 1 milhão seriam ~2.500 contas sem classificação nenhuma.
  A reclassificação é de até 40 contas por rodada (até ~5 minutos), as sem
  classificação primeiro: as 750 da semente vencem juntas em 30 dias e voltam em
  ~3 dias de rodadas, valendo a classificação velha enquanto isso.
  A medição gasta até 1.000 por minuto e espera o minuto virar; no 429, espera e
  tenta de novo, sem marcar a conta como lida.
- **A moeda da Hyperliquid casa com a Binance pelo preço** (`casarComBinance`):
  "kPEPE" é o preço de mil PEPE, como "1000PEPEUSDT"; nome sem preço batendo
  não casa (a armadilha nº 1).
- **Unidades**: `tamanho` e os valores de `unidades` são em UNIDADES da moeda (negativo vendido); `nocional`,
  `comprado`, `vendido`, `lucroAberto` e `openInterest`, DÓLARES; `consenso`,
  `consensoEspertas` e `fluxo`, frações de −1 a +1 do total de baleia;
  `distancia` das faixas, fração do PREÇO.

`npm run testar-baleias` trava os casos-limite do módulo e sai com erro se algum falha.

### Os market makers (`lib/marketmakers.ts`)

- **Endereço novo só com fonte**: a firma publicou (`oficial`, `verified: true`)
  ou há etiqueta pública (`etherscan`, `verified: false`). Notícia de "provável
  carteira da firma" não entra — a armadilha nº 1 em outra roupa.
- **Carteira comum vale em toda rede EVM; contrato, só na rede em que foi
  rotulado** (`redes`). Conferido em 09/11 pelo `eth_getCode` e pelo número de
  transações de cada endereço nas três redes.
- **O estoque de market maker é oferta pronta** e entra no `sellable` do radar,
  como o da corretora. Sem saldo na moeda, a carteira não entra no retrato (são
  21 por rede).
- **O monitor lê o saldo na mesma chamada das corretoras** (`vigiarCorretoras`)
  e avisa a partir de `LIMIAR_MARKET_MAKER` (0,05% do supply) por firma. Lista
  mudou (`carteirasMm`), a rodada é marco zero, sem aviso.
- **O texto do aviso diz que não há medição**, e o histórico grava `mm` para que
  um dia haja. Não transforme o aviso em call antes disso.
- **`labelOf` dá nome a elas sem reticências**: os alertas leem "…" como
  endereço não identificado.

### Os criadores e os VCs (`lib/insiders.ts`)

- **Insider é relação, não nome.** Nível 0: os donos da gênese
  (`data/detentores.json`). Nível 1: quem recebeu deles 0,1% do supply ou mais.
  A cadeia não diz quem é time e quem é VC, e a tela também não.
- **O endereço de depósito é reconhecido pelo comportamento**, porque ninguém
  deposita na carteira fria: 80% ou mais do que ele mandou adiante foi para
  corretora com etiqueta. E **"não mandou nada adiante" não é "não é
  depósito"** — o destino fica em `pendentes` e a rodada o olha de novo por 7
  dias, até a corretora varrer. O fluxo antigo que muda de classe vira aviso.
- **Quem distribui a mais de 50 destinos é infraestrutura** (ponte, staking,
  airdrop, carteira quente sem etiqueta) e não é seguido: seguir a ponte
  contaria como "depósito do time" todo usuário que sacou dela.
- **Queima e ponte são a mesma coisa para esta leitura**: o token saiu da rede.
  Na JCT, 13,5% do supply saíram dos donos por um contrato que queima na
  Ethereum — é a ponte para a BNB Chain, onde a moeda negocia e onde não há log
  antigo. A tela diz "saiu da rede", não "queimado".
- **Faixa perdida não é "sem depósito"**: `faixasPerdidas` acima de zero tira a
  moeda da medição, e na rodada a moeda não avança de bloco. A faixa que não vem
  é partida até 4 blocos na segunda chance — no dia do lançamento um contrato
  de distribuição manda mais transferências em 500 blocos do que o nó devolve.
- **Só a Ethereum.** A BNB Chain não tem log antigo gratuito; o Blockscout da
  Base respondia com desafio do Cloudflare em 09/11. As de fora vão em `fora`,
  com o porquê, e a página o mostra.
- **Migração de token parece depósito.** Na EPIC, 59,8% do supply foram do dono
  da gênese para corretoras: é a troca do token antigo pelo novo, feita pelas
  próprias corretoras, e não venda. A leitura não separa os dois; o critério
  "sem a moeda com mais eventos" existe para isso.
- **Unidades**: `fracao` é fração do SUPPLY; `t` dos fluxos, SEGUNDOS; `dia`
  dos eventos, `lidaEm` e `completaEm`, MILISSEGUNDOS; `ate` e `pendentes`,
  BLOCOS.

`npm run testar-insiders` trava os casos-limite e sai com erro se algum falha.

### O algoritmo de previsão (`lib/previsao.ts`)

- **A entrada de um dia só lê até o fechamento da véspera** (`entradasDaMoeda`):
  o teste trava que mexer no dia da decisão e nos seguintes não muda nada. Olhar
  o futuro é o defeito que faz qualquer modelo parecer bom.
- **Tudo em posto dentro do universo do dia**, e a moeda sem uma entrada fica no
  meio (0), não num extremo. Sem vela na janela a moeda fica FORA; o
  financiamento é a única entrada que pode faltar.
- **O ao vivo não ajusta nada**: lê `pesos` e `btc.modelo` de
  `data/previsao-medicao.json`. Mudou uma entrada? A medição é refeita e o
  pré-registro ganha uma emenda — a parte 3 já é a segunda tentativa sobre o
  mesmo dado.
- **"Acima do mercado" não é "vai subir"**, e a tela não pode trocar uma pela
  outra: as 10 de nota mais alta renderam −0,02% por semana enquanto a mediana
  caía 2,53%. A coluna do ranking é a fração MEDIDA do décimo daquela nota.
- **O BTC não tem previsão na tela**: o modelo perde para a taxa-base. O `p30`
  fica gravado só para o registro.
- **Com menos de 90% dos perpétuos respondendo, o ao vivo não grava**: o posto é
  contra o universo, e meio universo dá outro ranking.
- **Unidades**: `x` das moedas são frações (retornos, fluxo, agitação diária,
  financiamento por dia) e uma razão (o surto); `p` e `nota`, postos e soma de
  postos; `volume`, DÓLARES por dia; `dia`, MILISSEGUNDOS; `d` e `d0`, DIAS
  desde 1970.

`npm run testar-previsao` trava os casos-limite e sai com erro se algum falha.

---

## Armadilhas conhecidas

Estas custaram caro. Leia antes de mexer.

### 1. Identificar o token errado

**O erro mais caro deste projeto, cometido duas vezes.** Buscar um ticker pelo
nome devolve o mercado inteiro de homônimos. `npm run descobrir` aplica quatro
testes, e **todos são necessários**:

- **preço bate com o perpétuo** (arbitragem não deixa passar de um dígito
  percentual; homônimo fica 30% ou 30.000% fora);
- **supply do contrato ≥ circulante** (não dá para circular mais do que existe —
  contrato menor é fragmento de ponte);
- **a pool gira** (VVV aparece com US$ 775 milhões de liquidez e ZERO de volume:
  pool decorativa);
- e para ticker curto, **buscar pelo NOME do projeto** — procurar "C" ou "H"
  devolve o mercado inteiro.

**A busca precisa olhar TODAS as redes.** C e POWER ficaram meses marcadas como
"sem contrato EVM" porque a busca parou na BNB Chain, onde o endereço é fragmento
de ponte. Nas duas, o mesmo endereço na Ethereum/Base guarda o supply inteiro.

**E o nome do perpétuo pode não ser latino.** A BINARENSHENG ficou na lista
como "sem perpétuo em lugar nenhum", sem open interest, posicionamento nem
estágio — e o perpétuo existia desde 20/10/2025 como `币安人生USDT`, US$ 37
milhões em aberto, o mesmo caso do `龙虾USDT`. O símbolo DO CONTRATO é o nome do
perpétuo; o transliterado não acha nada. Conferido em 24/09 sobre as 72 ativas:
era a única (a BP, a outra sem perpétuo na Binance, vive na Gate de fato).

### 2. "Não achei" e "não consegui" são coisas diferentes

O modo de falha que este projeto mais teme. Casos reais:

- `rpc.flashbots.net` devolvia **lista vazia** para logs além de ~8.192 blocos.
  Não é erro, é silêncio — e `prunedDepth` dizia 20.000.
- O nó de log da BNB Chain **guardava desde 2025-11-10** (02/09), não a cadeia
  inteira, e toda varredura mais funda devolvia nada, sem avisar. **Em 23/09 a
  janela era de ~100 horas rolantes** — o limite encolheu sem aviso, e o
  comentário no código continuou afirmando dez meses. `semHistorico` detecta o
  limite na hora; data escrita em comentário não acompanha o nó.
- `concentracaoDe` devolvia **ZERO** quando a janela de gênese estava vazia. A C
  tinha 23% do supply em contratos e o painel lia "concentração zero".
- O lote da BSC de 06/09: 16 moedas varridas, **15 com as 41 faixas da janela
  falhando** e nada lido — não é lentidão, é que o nó de log da BNB Chain guarda
  desde 2025-11-10 e a gênese delas é anterior. O script gravava as 16 como
  `concentracao: 0`. Hoje `mapear` **não grava linha** quando a varredura não
  leu, e a 16ª (CYS, que leu UMA transferência e nenhuma faixa perdida, passando
  pelos dois guards) é barrada pela âncora: **zero sem âncora não é medição**,
  porque a janela sem explorador são 2,5h do nascimento e 4 das 17 moedas com
  âncora mintam depois disso.
- `change24h` vinha só do DexScreener, então **39 das 71 moedas** gravavam
  exatamente zero — e a trava de venda dependia desse número.

**Sempre que uma leitura puder falhar, o `null` tem de sobreviver até a decisão.**
`?? 0` é quase sempre um bug.

### 3. Preço de lixo

O JCT já foi gravado no histórico a **2,9e-27**, quinze ordens de grandeza abaixo
do preço dele, porque uma pool devolveu isso ao DexScreener. Os freios hoje, e
todos precisam ficar:

- **na leitura**, `precoArbitrado` (`lib/dexscreener.ts`): a pool só vale dentro
  de 0,8–1,25 do ÚLTIMO NEGÓCIO do perpétuo. Retrato, página de detalhe e
  alertas on-chain usam a mesma função — até 24/09 cada um tinha a sua, e a do
  alerta das carteiras mapeadas nem recorria ao perpétuo;
- **no que foi gravado**, o `pp` de cada linha do histórico e a auditoria que
  reprova linha fora da faixa;
- **na carteira**, o `SALTO_ABSURDO` de dez vezes e `foraDoPerpetuo`, que julga
  cada linha contra a vela de 1h daquela hora;
- **no placar**, o mesmo salto e `data/quarentena.json` — as linhas antigas,
  de antes do árbitro, julgadas uma vez contra as velas.

E há o preço que é de OUTRA moeda, que nenhum dos dois pega. `tokens/<endereço>`
no DexScreener devolve também as pools em que o token é o PAGAMENTO, com o
`priceUsd` da base. A AIOT leu o da AIT: 2,7 vezes fora, abaixo do freio de 100,
e a carteira abriu posição nele (23/09). `pairsOfToken` marca `propria` e
`depthOn` só usa essas; o `lib/motor.ts` continua contando o saldo nas outras,
que é saldo de verdade. Quem ler preço de pool fora do `depthOn`: filtre.

### 4. Unidades misturadas

Meio arquivo trabalha em variação de PREÇO e meio em fração da MARGEM, e a
alavancagem é o fator entre os dois. Já quebrou: o stop de 25% comparado contra
o retorno alavancado disparava com 8,3% de preço. Quando um número novo entrar,
diga no nome ou no comentário em que unidade ele está.

### 5. `NaN` fura guardas

`NaN <= 0` e `NaN >= 0` são **ambos falsos**. Um guard escrito como
`if (x <= 0) return` deixa NaN passar. Use `Number.isFinite`.

### 6. O retrato é velho e a página não pode fingir que não

Um pump de 120% cabe inteiro no intervalo entre dois retratos. Qualquer coisa que
a página exiba junto do preço precisa ser recalculada com o preço, ou carimbada
com a própria idade.

Isto vale para TODO arquivo de `data/`, e a forma que o descuido toma é sempre a
mesma: **em produção o disco é o do BUILD**, e o `ignoreCommand` do `vercel.json` (ver a nº 10)
pula o build quando só `data/` mudou. Um arquivo lido só do disco fica congelado
para sempre. `getSnapshot`, `getCarteira` e `getPlacar` leem do GitHub raw
primeiro por isso — o `getPlacar` só passou a ler em 04/09, e até então o painel
que diz "nenhum viés separou" era o do último deploy, com a janela de medição
antiga do lado parecendo carimbo de frescor.

E vale para a IDADE ao lado do número: a janela do placar diz sobre que período
ele foi calculado, não quando. São duas datas e as duas precisam estar na tela.

**Mas a ordem das camadas se INVERTE fora de produção**, e isso não era feito. Em
`next dev` e nos scripts, o disco é o arquivo que você acabou de gerar e o raw é
a produção — então ler o raw primeiro fazia `npm run carteira` não mudar nada na
tela, sem erro e sem aviso. Medido: disco em US$ 999,57 com a queda máxima,
página em US$ 998,11 sem ela. A regra mora em `lib/guardado.ts` e vale para as
quatro leituras.

### 7. Um freio que existe numa metade do caminho não existe

O `SALTO_ABSURDO` da carteira barrava preço de lixo na MARCAÇÃO e não na
ABERTURA, e o buraco durou até 04/09 com o teste de regressão em pé ao lado:
o teste abria a posição antes de a linha de lixo chegar, e aí `abertas.has`
barrava a reabertura por outro motivo. Bastava a moeda ainda estar fechada
quando o lixo chegasse — US$ 1.000 viravam US$ 1,4×10²⁸.

O mesmo formato apareceu na trava de call queimada: ela distinguia "não houve
leitura" de "leitura contrária" na SAÍDA e não no descongelamento, e um único
retrato mudo bastava para o moedor voltar — doze stops seguidos, −18,6%.

E apareceu uma terceira vez, a mais cara. `ancora` recusava o caminho de velas
quando o preço do retrato estava fora de 0,8–1,25 do perpétuo — "é outra
moeda" —, e o teste de ponta logo abaixo usava esse MESMO preço para fechar. A
pool rasa da HEI devolvia 1,6 a 2 vezes o perpétuo em parte dos retratos, e a
carteira fechou três posições "no alvo" que o perpétuo nunca tocou: US$ 191,
todo o lucro que a tela mostrava (+14,8% viraram −3,9% em 24/09, contando os
stops que a linha descartada escondia — ver abaixo). Hoje
`foraDoPerpetuo` julga cada linha contra a vela daquela hora antes de ela
abrir, marcar ou fechar qualquer coisa — e as velas vêm desde o começo da
carteira, porque sem elas o juiz some e os preços falsos voltam a valer.

Quando escrever um freio, procure a outra ponta onde a mesma decisão é tomada.

### 8. Janela medida em BLOCOS não é janela de tempo

Bloco não é segundo, e a razão entre os dois muda 27 vezes dentro deste
repositório: 0,45 s na BNB Chain, 2 s na Base, 12 s na Ethereum. Uma constante em
blocos vira três janelas diferentes sem que ninguém escolha nenhuma delas.

O `scripts/genese.mts` tinha duas, e as duas estavam erradas de jeitos
diferentes:

- `JANELA = 20_000` blocos era 2,5h na BSC e 66,7h na Ethereum. A **SYN** tem a
  primeira transferência 67,49h depois do nascimento — hora e meia fora — e
  gravava concentração ZERO, que `mapear` trata como resultado legítimo.
- `ALCANCE = 200_000` blocos tinha ao lado o comentário "pouco mais de um dia na
  BNB Chain", que é verdade lá e **667 horas na Ethereum**. O texto afirmava o
  contrário do que o número fazia em duas das três redes.

**E consertar pelo comentário em vez de pela medição foi pior que o defeito.** Eu
troquei os 200 mil blocos pelas 25 horas que o texto dizia, e o **JCT caiu de
99,9% para 0,0%** — a leitura que justifica o módulo inteiro. Medido depois: os
seis donos do JCT só chegam ao corte entre **262,6 e 288,8 horas**. O comentário
estava errado, o número estava certo por acidente, e o certo era medir os dois.

E o começo da janela é a outra metade do mesmo erro: o nascimento do contrato só
é o começo da distribuição quando o mint está no deploy, o que é 13 de 17.
Na **C** a primeira transferência vem **98 dias** depois do contrato existir.

Se a janela é sobre um fenômeno de mercado, ela é de TEMPO e se converte para
blocos por rede. Se é sobre orçamento de requisição, ela é de blocos — e aí
escreva ao lado que é orçamento, para ninguém ler o corte como medição.

### 9. Espalhar um array grande como argumento estoura a pilha

`Math.min(...pontos)` passa cada elemento como ARGUMENTO, e a pilha tem teto. Com
as 23 mil linhas de 03/09 cabia; com as 126 mil de 23/09 o `npm run placar`
morria com "Maximum call stack size exceeded" antes de imprimir uma linha — e
como ele não rodava no workflow, a tela mostrou a medição de 03/09 por vinte
dias. O histórico só cresce: sobre ele, é laço.

### 10. O robô gasta a cota de deploy da Vercel, e um deploy perdido não voltava

O plano gratuito da Vercel cria no máximo **100 deployments por dia**, e a
documentação dela diz que o build CANCELADO pelo `ignoreCommand` conta como
deployment inteiro. Cada commit do robô é um: **74 em 24 horas**, medido em
23/09 — três quartos da cota só com retratos de dados. Com mais 14 pushes de
branch naquele dia, a cota estourou, e o merge do PR #2 — o único commit do dia
com código de tela — recebeu "Deployment rate limited". O site ficou na versão
anterior sem erro nenhum na página.

E ele NÃO VOLTARIA SOZINHO. O `ignoreCommand` comparava `HEAD^` com `HEAD`: o
retrato seguinte ao merge só mexia em `data/`, então pulava o build — e o código
do merge nunca iria ao ar até alguém commitar código de novo. Hoje a comparação é
contra `VERCEL_GIT_PREVIOUS_SHA`, o último deploy que FOI ao ar: qualquer commit
depois de um deploy perdido publica o que ficou pendente. Variável vazia ou SHA
fora do clone raso constroem — na dúvida, constrói. Os quatro casos foram
simulados sobre o histórico real antes de entrar.

E as branches `claude/*` não criam deploy de prévia (`git.deploymentEnabled`):
eram elas que empurravam o dia para cima da cota.

**O conserto de fundo: os dados do robô foram para a branch órfã `dados`**, que a
Vercel não vigia (`deploymentEnabled` no `vercel.json` do `main` E no dela), e a
página lê de lá pelo raw. O `main` passa a receber só código, e os 74 deploys por
dia caem para os merges. `scripts/dados.sh` faz tudo, e cada peça foi simulada
contra um remoto falso com clone raso, como o do Actions, antes de entrar:

- **a transição é sozinha:** a primeira execução importa do `main` o commit mais
  novo que ainda tem `data/panorama.json`, e reimporta se o `main` andou enquanto
  a ponta de `dados` ainda for uma importação — nunca por cima de retrato
  próprio. Depois, o próprio robô tira os arquivos do `main`, uma vez: não podia
  ser o PR, porque apagar arquivo que o robô modifica a cada 20 minutos dá
  conflito com cada retrato e trava o merge;
- **o checkout do Actions é de uma branch só:** `git fetch origin dados` sem
  refspec explícito não cria `origin/dados`, e o segundo retrato da simulação
  morreu nisso;
- **o freio nas duas pontas:** sem `baixar`, o workflow não roda o robô; e
  `gravar` recusa jsonl com MENOS linhas do que a branch tem — simulado com uma
  linha contra 99.109, recusado, branch intacta.

Uma branch com código junto teria de receber merge do `main`, e o token do Actions
não pode empurrar commit que mexa em `.github/workflows/`. Por isso órfã.

### 11. `revalidate` numa rota dinâmica serve o velho primeiro

O `next.revalidate` do Next, fora da geração estática, devolve a resposta VENCIDA
e busca a nova em segundo plano. Com visitas a cada 15 s isso são 15 s de atraso;
na primeira visita depois de horas são horas — e as rotas carimbavam `Date.now()`
nela. Visto em 19/12: a página mostrou preços de 10/12 com a hora de agora. E a
resposta ainda dentro da validade pode atravessar a meia-noite UTC: a vela de
ontem, lida às 23h50, chegava como fechada com o preço das 23h50.

`naJanela` (`lib/janela.ts`) põe o número da janela do relógio num cabeçalho, que
faz parte da chave: janela nova é chave nova, sem velho para servir, e nenhuma
janela atravessa a meia-noite. A hora ao lado do preço é a da fonte, não a nossa.

E a PÁGINA inteira tem o mesmo defeito, uma camada acima: a Vercel serve a cópia
vencida ao primeiro visitante e monta a nova em segundo plano (`x-vercel-cache:
STALE`, 24/12). Depois de dias sem visita, eram as posições daqueles dias com o
preço de agora. `Pagina` leva a hora da montagem e `components/Frescor.tsx` pede a
página de novo quando ela chega velha, ou quando a aba volta a ser vista depois
de vencer, dizendo a idade enquanto espera. Página com `revalidate` diferente de
300 passa `validade`.

---

## Como escrever código aqui

**Comentário explica POR QUE, com número.** O padrão do repositório é alto e é
proposital: quase todo corte tem a medição que o justifica escrita ao lado, e
quando não tem, diz que não tem. Um comentário que repete o que o código faz é
pior que nenhum.

Exemplo do tom (de `lib/motor.ts`):

```
 * O custo de não ter isso era concreto. No JCT, seis endereços seguram 99,9% do
 * supply; este módulo lia esse mesmo número como munição intacta e o painel
 * emitiu COMPRA. Agora a concentração é descontada antes do teste de oferta.
```

**Outras convenções:**

- Código e comentários **em português**. Nomes de variáveis também.
- Sem framework de teste. Funções puras se testam com um script em `scripts/`
  que chama e imprime — ver `scripts/testar-carteira.mts`.
- `npx tsc --noEmit` e `npm run lint` antes de commitar. `npm run build` quando
  mexer em página ou componente.
- Em texto JSX, aspas literais (“ ”) e não `&ldquo;`: com a entidade no mesmo
  texto, o compilador desta versão come o espaço logo depois de uma expressão
  ("blocos de 20dias", visto no HTML servido em 10/10).
- **O escuro é a classe `dark` no `<html>`, não o aparelho** (`lib/tema.ts`, `@custom-variant` em `app/globals.css`). Cor pintada por JavaScript (canvas) lê `useEscuro` de `components/Tema.tsx`, nunca `prefers-color-scheme`, e troca por `applyOptions` no gráfico que já existe: refazer o gráfico do `PriceChart` na troca perdia as velas.
- Cores de gráfico e painel: use a skill `dataviz`. Há um validador de paleta, e
  cores já reprovaram nele (`#F0B90B` falha contraste no claro: 1,73:1).
- Mensagem de commit: título curto no imperativo, corpo explicando **o que foi
  medido** e **o que mudou de comportamento**.

---

## O estado, em uma linha

O que funciona: a leitura on-chain (concentração, emissão, custódia), a
identificação de contrato, o estudo por moeda, e a honestidade sobre o resto.

O que **não** está demonstrado: que os vieses do painel tenham vantagem. O placar
mede que não têm, e a carteira fictícia existe para medir isso de novo, com
tamanho de posição e custo dentro da conta.

**Não transforme o painel em recomendação enquanto o placar disser o que ele diz
hoje.**
