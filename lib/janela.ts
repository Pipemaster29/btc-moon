/**
 * O cache do servidor por JANELA DE RELÓGIO, e a hora em que a resposta foi
 * lida de verdade.
 *
 * Existe porque o `next.revalidate` sozinho mentia de dois jeitos, achados em
 * 24/12 numa foto da aba Robôs que mostrava o Momento a US$ 565 enquanto o
 * retrato de onze minutos antes dizia US$ 634:
 *
 * 1. Numa rota dinâmica, o Next devolve a resposta VENCIDA e busca a nova por
 *    trás (`patch-fetch.js`: só a geração estática espera a nova). A primeira
 *    consulta depois de um tempo sem ninguém recebia o preço da última visita —
 *    na foto, o de nove dias antes —, e a rota carimbava `Date.now()` em cima.
 * 2. Mesmo dentro da validade, um cache de uma hora atravessa a meia-noite: a
 *    vela diária lida às 23h50 ainda estava aberta, e às 00h10 passava por
 *    fechada, com o fechamento das 23h50. É a regra "só vela fechada decide"
 *    furada por fora do motor.
 *
 * A janela entra na CHAVE do cache (o Next põe os cabeçalhos nela): janela nova
 * é chave nova, e resposta de outra janela nunca é servida. As janelas são
 * alinhadas ao relógio UTC, então nenhuma de até 24 h atravessa a meia-noite. A
 * deduplicação continua: dez abas na mesma janela são uma requisição.
 */

/** O `init` do `fetch` com a validade de `segundos`, alinhada ao relógio. */
export function naJanela(segundos: number, agora = Date.now()): { next: { revalidate: number }; headers: Record<string, string> } {
  return { next: { revalidate: segundos }, headers: { "x-janela": String(Math.floor(agora / 1000 / segundos)) } };
}

/**
 * Quando a fonte respondeu, em MILISSEGUNDOS, pelo cabeçalho `Date` dela, que o
 * cache guarda junto do corpo. Sem ele, `null`: "não sei quando foi lido" não
 * vira "agora".
 */
export function lidoEm(res: Pick<Response, "headers">): number | null {
  const t = Date.parse(res.headers.get("date") ?? "");
  return Number.isFinite(t) ? t : null;
}
