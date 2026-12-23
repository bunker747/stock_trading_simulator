/** Korean stock market color semantics: Red = gain/up, Blue = loss/down */
export function pnlTextColor(value: number): string {
  if (value > 0.0001) return 'text-[#F04452]';
  if (value < -0.0001) return 'text-[#3182F6]';
  return 'text-[#4E5968]';
}

export function pnlBgBadge(value: number): string {
  if (value > 0.0001) return 'bg-[#FFECEE] text-[#F04452]';
  if (value < -0.0001) return 'bg-[#E8F3FF] text-[#1B64DA]';
  return 'bg-[#F2F4F6] text-[#4E5968]';
}
