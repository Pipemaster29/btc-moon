/**
 * Quando pedir a página de novo. Puro, para `npm run testar-janela` travar.
 *
 * Toda aba é guardada pela Vercel e servida VELHA ao primeiro visitante depois
 * da validade, enquanto a nova é montada em segundo plano (visto em 24/12:
 * `x-vercel-cache: STALE` nas abas dos robôs). Com visitas seguidas são minutos;
 * na primeira depois de dias, são dias: as posições de um robô daquela data,
 * com o preço ao vivo por cima, que é o pior jeito de estar errado.
 */

/** As esperas entre os pedidos: a montagem nova leva de 2 a 15 s. Depois da última, desiste. */
export const ESPERAS_MS = [4_000, 15_000, 40_000] as const;

/** A folga sobre a validade: uma página no fim dela ainda é a certa. */
const FOLGA_MS = 60_000;

/** Em quantos ms pedir a página de novo; nulo é não pedir (está fresca, ou já se pediu o bastante). */
export function esperaParaRefazer(montadaEm: number, agora: number, validadeSeg: number, tentativas: number): number | null {
  if (!Number.isFinite(montadaEm) || agora - montadaEm <= validadeSeg * 1000 + FOLGA_MS) return null;
  return ESPERAS_MS[tentativas] ?? null;
}
