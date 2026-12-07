"use client";

/**
 * O ALERTA da estratégia do ciclo de 2026 na página, sobre a vela de hoje do
 * perpétuo ao vivo (`useVelaPerp`). A régua é `lerAlerta`, a mesma do aviso do
 * Telegram. O quadro LÊ e não decide: a conta de verdade é a da montagem.
 *
 * O aviso do navegador é opcional (o botão pede a permissão) e só dispara
 * quando o alerta SOBE no mesmo dia — de longe para perto, de perto para
 * executou —, uma vez por estado, lembrado no `localStorage`. Com a aba oculta
 * a assinatura dorme e o navegador não avisa: quem vigia com a aba fechada é o
 * Telegram, que roda no workflow.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import { GRAU, lerAlerta, PERTO } from "@/lib/alertaEstrategia";
import { useVelaPerp, type VelaPerp } from "./velaPerpViva";

const usd = (x: number) => `US$ ${x.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
const pct = (x: number) => `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
const hora = (t: number) => new Date(t * 1000).toLocaleTimeString("pt-BR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });

export default function AlertaDaEstrategia({ inicial, nivel, escorregada }: { inicial: VelaPerp | null; nivel: number | null; escorregada: number }) {
  const { vela, canal } = useVelaPerp(inicial);
  // A permissão lida do navegador (no servidor, "default"); a resposta do pedido passa por cima.
  const lida = useSyncExternalStore(
    () => () => {},
    () => (typeof Notification === "undefined" ? "sem suporte" : Notification.permission),
    () => "default" as const,
  );
  const [pedida, setPedida] = useState<NotificationPermission | null>(null);
  const permissao = pedida ?? lida;
  const diaDaPagina = inicial?.t ?? null;
  const outroDia = vela !== null && diaDaPagina !== null && vela.t > diaDaPagina;
  const leitura = lerAlerta(outroDia ? null : nivel, vela);

  useEffect(() => {
    if (!vela || outroDia || permissao !== "granted" || GRAU[leitura.estado] === 0 || nivel === null) return;
    const chave = `alerta-estrategia:${vela.t}`;
    const avisado = Number(localStorage.getItem(chave) ?? "0");
    if (GRAU[leitura.estado] <= avisado) return;
    localStorage.setItem(chave, String(GRAU[leitura.estado]));
    new Notification(leitura.estado === "executou" ? "A estratégia comprou" : "A estratégia está perto de comprar", {
      body:
        leitura.estado === "executou"
          ? `A máxima do perpétuo passou da compra parada a ${usd(nivel)}. Fecha a vendida e compra 60% a 3x.`
          : `O BTC está a ${pct(leitura.falta ?? 0)} da compra parada a ${usd(nivel)}.`,
      tag: chave,
    });
  }, [vela, outroDia, permissao, leitura.estado, leitura.falta, nivel]);

  const pedir = async () => {
    if (typeof Notification === "undefined") return;
    setPedida(await Notification.requestPermission());
  };

  if (nivel === null) {
    return (
      <div className="rounded-xl border border-black/10 dark:border-white/15 p-4 text-sm">
        A estratégia não tem compra parada no livro hoje: ela não está procurando o fundo.
      </div>
    );
  }
  if (!vela) return <p className="text-sm text-black/45 dark:text-white/45">A vela de hoje do perpétuo não respondeu; a ordem é a compra parada a {usd(nivel)}.</p>;

  const cor =
    leitura.estado === "executou"
      ? "border-[#199e70] dark:border-[#1baf7a] bg-[#1baf7a]/10"
      : leitura.estado === "perto"
        ? "border-[#d95926] dark:border-[#eb6834] bg-[#eb6834]/10"
        : "border-black/10 dark:border-white/15";
  const titulo =
    outroDia
      ? "A vela em que esta ordem valia fechou"
      : leitura.estado === "executou"
        ? "✓ Comprou hoje: a máxima passou da compra parada"
        : leitura.estado === "perto"
          ? `⚠ Perto de comprar: falta ${pct(leitura.falta ?? 0)}`
          : `Ainda não comprou: falta ${pct(leitura.falta ?? 0)}`;

  return (
    <div className={`rounded-xl border-2 p-4 ${cor}`} role="status" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-semibold">{titulo}</p>
        <p className="text-xs text-black/45 dark:text-white/45">
          {canal === "websocket" ? "ao vivo, pelo WebSocket da Binance" : canal === "consulta" ? "pela consulta de 15 s" : `lida às ${hora(vela.lidaEm)} UTC`}
        </p>
      </div>
      {outroDia ? (
        <p className="mt-2 text-sm">Recarregue a página: a ordem de hoje sai do fechamento de ontem, e o nível pode ter andado.</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-sm tabular-nums">
            <div>
              <dt className="text-xs text-black/45 dark:text-white/45">compra parada</dt>
              <dd className="font-semibold">{usd(nivel)}</dd>
            </div>
            <div>
              <dt className="text-xs text-black/45 dark:text-white/45">agora</dt>
              <dd>{usd(vela.ultimo)}</dd>
            </div>
            <div>
              <dt className="text-xs text-black/45 dark:text-white/45">máxima de hoje</dt>
              <dd>
                {usd(vela.alta)} <span className="text-black/45 dark:text-white/45">({pct(vela.alta / nivel - 1)})</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-black/45 dark:text-white/45">execução suposta</dt>
              <dd>{usd(nivel * (1 + escorregada))}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-black/60 dark:text-white/60">
            {leitura.estado === "executou"
              ? "A ordem executou dentro da vela: a vendida fecha e a comprada abre (60% do patrimônio a 3x). A conta abaixo muda na próxima montagem da página, até 5 minutos."
              : `“Perto” é a ${pct(PERTO)} do nível, escolha de tela e não medição. A ordem só executa se a MÁXIMA do perpétuo chegar a ${usd(nivel)} antes das 00h UTC; se não, o nível de amanhã sai do fechamento de hoje.`}
          </p>
        </>
      )}
      <div className="mt-3 text-sm">
        {permissao === "granted" ? (
          <span className="text-black/55 dark:text-white/55">Este navegador avisa quando ficar perto e quando executar, com a aba aberta.</span>
        ) : permissao === "denied" ? (
          <span className="text-black/55 dark:text-white/55">O navegador recusou os avisos; o Telegram do workflow avisa mesmo assim.</span>
        ) : permissao === "sem suporte" ? null : (
          <button type="button" onClick={pedir} className="rounded-lg border border-black/15 dark:border-white/20 px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10">
            Avisar neste navegador
          </button>
        )}
      </div>
    </div>
  );
}
