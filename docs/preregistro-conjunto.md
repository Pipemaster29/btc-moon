# Pré-registro: o Momento sem escolher a janela (o conjunto)

Escrito em 24/12/2026, **antes** de rodar. Pedido: "revise o código, as
análises, as decisões [...] melhore os modelos, sempre deixando eles reais para
serem replicados".

## Por que esta hipótese

A mesa de risco já mostrou que a publicada do Momento é a melhor de 144
variações, e que escolher em tempo real (+977%) rende quase o mesmo que a
variação mediana (+902%) nos mesmos dias: a escolha não agrega. Ao vivo, de
08/10 a 30/11, o motor da medição reproduz o robô (−23,4% contra −21,3%): a
perda não é defeito, é a regra num período que ela não viu. O que dá para
melhorar sem olhar o resultado é parar de depender da escolha.

## A regra, uma só

Nove subcontas iguais, cada uma com o Momento publicado e uma combinação das
janelas da grade que já existia: compra em 30, 45 ou 60 dias × venda em 7, 14
ou 21. Todas as outras peças ficam como estão. Sem repartir de novo depois do
começo. O capital é US$ 10 mil (com US$ 1 mil, a ordem de cada subconta não
chega ao mínimo da Binance).

## As janelas

- **inteira**: 08/01/2024 a 30/11/2026;
- **em tempo real**: do primeiro trimestre do walk-forward de 365 dias entre as
  MESMAS nove até 30/11/2026;
- **nova**: 01/10 a 30/11/2026, que nenhuma escolha de regra usou.

## Passa se as quatro forem verdade

1. em tempo real, o conjunto tem Sharpe maior que o do walk-forward;
2. em tempo real, a queda máxima diária dele é menor que a do walk-forward;
3. na janela inteira, a queda máxima diária dele é menor que a da publicada;
4. na janela nova, ele não perde mais que a publicada.

O retorno da publicada na janela inteira **não** é a régua: ela foi escolhida
sobre ele. Reprovou uma, reprovou. Nenhuma variação do conjunto será tentada
depois de ver o resultado. Soma 1 tentativa à pesquisa.

## Junto, só para o registro

Os cinco robôs e o fundo na janela nova; e a régua de custo contra o livro de
ofertas lido em cada entrada ao vivo.
