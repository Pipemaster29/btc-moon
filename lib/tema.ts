/**
 * O TEMA DO SITE, escolhido por quem olha (pedido de 04/12: "uma opção de cor
 * pra eu trocar branco ou escuro o fundo e as paletas"). Até então ele seguia
 * o aparelho (`prefers-color-scheme`) e não havia como trocar.
 *
 * O escuro é a classe `dark` no `<html>`, e o `dark:` do Tailwind lê a classe
 * (`@custom-variant` em `app/globals.css`). As paletas dos gráficos não mudam:
 * cada cor já tem o passo claro e o escuro validados (`validate_palette.js`),
 * e os dois trocam junto com o fundo. O único que pinta por JavaScript, o
 * gráfico de velas (`PriceChart`), lê a mesma classe (`useEscuro`).
 *
 * "Automático" é o de antes, e o padrão: segue o aparelho, e muda junto se o
 * aparelho mudar com a página aberta. A escolha mora no `localStorage` do
 * navegador — não há conta nem servidor que a guarde.
 *
 * Puro e sem React: o layout raiz (servidor) põe `SCRIPT_DO_TEMA` no `<head>`,
 * e o botão (`components/Tema.tsx`) usa `escolherTema`.
 */

export type Tema = "claro" | "escuro" | "auto";

export const CHAVE_DO_TEMA = "tema";
const CONSULTA = "(prefers-color-scheme: dark)";

/**
 * Roda no `<head>`, antes de a página pintar: sem ele, quem escolheu escuro
 * veria a página clara piscar até o React acordar. Também segue o aparelho no
 * automático, e a escolha feita noutra aba aberta. O `try` cobre o navegador sem `localStorage` (modo privado
 * antigo): fica o automático. É texto porque vai inline no HTML; a mesma regra
 * está em `aplicarTema`.
 */
export const SCRIPT_DO_TEMA = `(function(){try{var d=document.documentElement,q=window.matchMedia(${JSON.stringify(CONSULTA)});function a(){var t=null;try{t=localStorage.getItem(${JSON.stringify(CHAVE_DO_TEMA)})}catch(e){}d.classList.toggle("dark",t==="escuro"||(t!=="claro"&&q.matches))}a();q.addEventListener("change",a);window.addEventListener("storage",function(e){if(e.key===null||e.key===${JSON.stringify(CHAVE_DO_TEMA)})a()})}catch(e){}})()`;

/** A escolha guardada; sem escolha (ou sem `localStorage`), o automático. */
export function temaSalvo(): Tema {
  try {
    const t = localStorage.getItem(CHAVE_DO_TEMA);
    return t === "claro" || t === "escuro" ? t : "auto";
  } catch {
    return "auto";
  }
}

/** Põe ou tira a classe `dark` conforme a escolha guardada e o aparelho — a mesma regra do script do `<head>`. */
export function aplicarTema(): void {
  const t = temaSalvo();
  const escuro = t === "escuro" || (t === "auto" && window.matchMedia(CONSULTA).matches);
  document.documentElement.classList.toggle("dark", escuro);
}

/** Guarda a escolha e aplica. O evento avisa o botão das outras partes da mesma aba. */
export function escolherTema(t: Tema): void {
  try {
    if (t === "auto") localStorage.removeItem(CHAVE_DO_TEMA);
    else localStorage.setItem(CHAVE_DO_TEMA, t);
  } catch {
    // Sem `localStorage` a escolha vale só até recarregar; aplicar ainda funciona.
    document.documentElement.classList.toggle("dark", t === "escuro" || (t === "auto" && window.matchMedia(CONSULTA).matches));
    window.dispatchEvent(new Event("tema"));
    return;
  }
  aplicarTema();
  window.dispatchEvent(new Event("tema"));
}
