// Conformidade acumulada em cada um dos últimos 7 dias (o gráfico pequeno do Início).
// Só conta a partir do dia em que já havia 3 vistorias, para uma nota isolada não virar um salto falso de tendência.
// 11/12: cliente sem nenhuma vistoria dava 0 ÷ 0 e o gráfico recebia números inválidos (erro no console em todas as telas).
// Fica num arquivo sem dependências para a trava (scripts/travas.mjs) conferir que o erro não volta.
export type Feita = { data: string; nota: string }
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function tendenciaDe(feitas: Feita[], hoje: Date = new Date()): number[] {
  const t: number[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(hoje); d.setDate(d.getDate() - i)
    const ate = feitas.filter((x) => x.data <= isoLocal(d))
    if (ate.length && ate.length >= Math.min(3, feitas.length)) t.push(Math.round((ate.filter((x) => x.nota === 'Bom').length / ate.length) * 100))
  }
  return t
}
