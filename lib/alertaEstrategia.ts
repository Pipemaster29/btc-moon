/**
 * O ALERTA da estratégia do ciclo de 2026 (07/12, a pedido: "deixar ela no ao
 * vivo com alerta de que iria comprar"). A página (`AlertaDaEstrategia`) e o
 * aviso do Telegram (`scripts/plano-alerta.mts`) chamam esta função, que é a
 * mesma régua nos dois lugares.
 *
 * A compra da estratégia é a ordem PARADA do ciclo: o fundo candidato × 1,2,
 * armada no fechamento da véspera, executa dentro da vela quando a MÁXIMA do
 * perpétuo chega ao nível (`lib/alavancado.ts`). O alerta só lê isso:
 *
 * - "executou": a máxima de hoje passou do nível. A estratégia comprou hoje,
 *   e a conta da página entra na próxima montagem;
 * - "perto": o último negócio está a menos de `PERTO` do nível;
 * - "longe": a ordem está no livro, mais longe que isso;
 * - "sem ordem": a estratégia não procura fundo (comprada, ou sem candidato).
 *
 * Os 3% de `PERTO` NÃO são medidos: são uma escolha de tela, perto de um
 * desvio diário do BTC (no perpétuo, de 09/2019 a 12/2026, o desvio do
 * retorno diário é 3,2% e a mediana do movimento de um dia, 1,4%).
 * O alerta não muda nenhuma decisão da estratégia, só avisa antes.
 *
 * O nível anda: a cada mínima nova do fundo candidato, a ordem do dia seguinte
 * desce junto (× 1,2). Um "perto" de hoje pode virar "longe" amanhã sem o preço
 * mexer.
 */

export const PERTO = 0.03;

export type EstadoAlerta = "executou" | "perto" | "longe" | "sem ordem";

export interface LeituraAlerta {
  estado: EstadoAlerta;
  /** Quanto o último negócio precisa subir até o nível (fração do preço); nulo sem ordem ou sem vela. */
  falta: number | null;
}

export function lerAlerta(nivel: number | null, vela: { alta: number; ultimo: number } | null, perto = PERTO): LeituraAlerta {
  if (nivel === null || !Number.isFinite(nivel) || nivel <= 0) return { estado: "sem ordem", falta: null };
  if (!vela || !Number.isFinite(vela.alta) || !Number.isFinite(vela.ultimo) || vela.ultimo <= 0) return { estado: "longe", falta: null };
  if (vela.alta >= nivel) return { estado: "executou", falta: 0 };
  const falta = nivel / vela.ultimo - 1;
  return { estado: falta <= perto ? "perto" : "longe", falta };
}

/** A ordem dos estados, para avisar só quando o alerta SOBE no mesmo dia. */
export const GRAU: Record<EstadoAlerta, number> = { "sem ordem": 0, longe: 0, perto: 1, executou: 2 };

/**
 * O patrimônio AO VIVO de uma conta da carteira do zero, pelo último negócio do
 * perpétuo: `caixa + qtd × (preço − entrada)`, a mesma conta do motor. Se a
 * conta está fora da comprada e a máxima de hoje passou da compra parada, a
 * conta já é a da compra (`seComprar`, montada no servidor ao nível com a
 * escorregada). O financiamento de dentro do dia não entra: ele é cobrado no
 * fechamento, e a montagem seguinte da página o traz.
 */
export function patrimonioAoVivo(
  conta: {
    agora: { qtd: number; entrada: number; caixa: number } | null;
    seComprar: { qtd: number; preco: number; patrimonio: number } | null;
  },
  nivel: number | null,
  vela: { alta: number; ultimo: number } | null,
): { v: number; comprou: boolean } | null {
  const a = conta.agora;
  if (!a) return null;
  const precoOk = vela !== null && Number.isFinite(vela.ultimo) && vela.ultimo > 0;
  const sc = conta.seComprar;
  if (a.qtd <= 0 && sc && nivel !== null && precoOk && Number.isFinite(vela.alta) && vela.alta >= nivel) {
    return { v: sc.patrimonio + sc.qtd * (vela.ultimo - sc.preco), comprou: true };
  }
  if (a.qtd === 0) return { v: a.caixa, comprou: false };
  if (!precoOk) return null;
  return { v: a.caixa + a.qtd * (vela.ultimo - a.entrada), comprou: false };
}
