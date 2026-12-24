/**
 * O cache por janela de relógio (`lib/janela.ts`). Cada caso é um dos dois
 * defeitos de 24/12: resposta vencida servida como nova, e vela diária lida
 * antes da meia-noite passando por fechada depois dela.
 *
 * Rode com: npm run testar-janela  (e, com `npm run dev` de pé, `-- --rota`)
 */
import { ESPERAS_MS, esperaParaRefazer } from "../lib/frescor";
import { lidoEm, naJanela } from "../lib/janela";

let falhas = 0;
const confere = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "ok  " : "FALHA"} ${nome}${extra ? ` — ${extra}` : ""}`);
  if (!ok) falhas++;
};
const chave = (s: number, iso: string) => naJanela(s, Date.parse(iso)).headers["x-janela"];

confere("a mesma janela tem a mesma chave (deduplica)", chave(10, "2026-12-24T12:00:01Z") === chave(10, "2026-12-24T12:00:09Z"));
confere("janela nova, chave nova (o vencido nunca é servido)", chave(10, "2026-12-24T12:00:09Z") !== chave(10, "2026-12-24T12:00:10Z"));
for (const s of [10, 15, 120, 300, 3600]) {
  confere(`${s} s não atravessa a meia-noite UTC`, chave(s, "2026-12-23T23:59:59Z") !== chave(s, "2026-12-24T00:00:00Z"));
}
confere("a validade segue no `next.revalidate`", naJanela(300).next.revalidate === 300);
confere("a hora da leitura é a do cabeçalho Date", lidoEm(new Response("", { headers: { date: "Thu, 24 Dec 2026 12:00:00 GMT" } })) === Date.parse("2026-12-24T12:00:00Z"));
confere("sem Date, é nulo e não agora", lidoEm(new Response("")) === null);

const M = 60_000;
confere("página dentro da validade não se refaz", esperaParaRefazer(0, 5 * M, 300, 0) === null);
confere("página de horas atrás se refaz logo", esperaParaRefazer(0, 180 * M, 300, 0) === ESPERAS_MS[0]);
confere("depois das tentativas, desiste (não vira laço)", esperaParaRefazer(0, 180 * M, 300, ESPERAS_MS.length) === null);
confere("a aba Bitcoin, de 1 h, não se refaz com 30 min", esperaParaRefazer(0, 30 * M, 3600, 0) === null);
confere("sem a hora da montagem, não pede nada", esperaParaRefazer(NaN, 180 * M, 300, 0) === null);

if (process.argv.includes("--rota")) {
  // A leitura depois de um silêncio maior que a janela: é aqui que o vencido aparecia.
  const base = process.env.BASE ?? "http://localhost:3000";
  const ler = async () => (await (await fetch(`${base}/api/vivo`)).json()) as { em: number };
  await ler();
  await new Promise((r) => setTimeout(r, 25_000));
  const idade = Date.now() - (await ler()).em;
  confere("depois de 25 s sem ninguém, a primeira leitura é nova", idade < 12_000, `${(idade / 1000).toFixed(1)} s de idade`);
}
if (falhas) process.exit(1);
