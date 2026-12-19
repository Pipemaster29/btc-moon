import RobosAoVivo from "@/components/RobosAoVivo";
import { getCarteira } from "@/lib/carteira";
import { getMedicaoRobos, getRobos } from "@/lib/robos";

// O estado dos robôs muda quando o workflow roda; a marcação de agora vem do
// navegador, pelo WebSocket da Binance, e não depende desta régua.
export const revalidate = 300;

export default async function RobosAgora() {
  const [robos, medicao, carteira] = await Promise.all([
    getRobos().catch(() => null),
    getMedicaoRobos().catch(() => null),
    getCarteira().catch(() => null),
  ]);
  // Dos ~300 KB da medição, o ao vivo só usa a curva de cada robô (a faixa
  // medida de cada cartão): o resto não precisa viajar até o navegador.
  // E o nível de desligar: o pior 1 em 40 da queda máxima no bootstrap (a ponta
  // de baixo do intervalo de 95%), escrito em 19/12 antes de algum robô chegar nele.
  const medidas = (medicao?.robos ?? []).map((m) => ({
    id: m.id,
    curva: m.curva,
    desligarEm: medicao?.quant?.fichas.find((f) => f.id === m.id)?.intervalo?.queda[0] ?? null,
  }));
  return <RobosAoVivo arquivo={robos} medidas={medidas} carteira={carteira?.curva} />;
}
