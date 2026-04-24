export function parseDuur(s: string | undefined): number {
  if (!s) return 0;
  const lower = s.trim().toLowerCase();

  if (/^half\s+dag$/.test(lower)) return 0.5;

  // range: "2–3 weken", "1-2 maanden"
  const rangeMatch = lower.match(/^(\d+)\s*[–-]\s*(\d+)\s+(dag|dagen|week|weken|maand|maanden|uur)$/);
  if (rangeMatch) {
    const avg = (parseInt(rangeMatch[1]!, 10) + parseInt(rangeMatch[2]!, 10)) / 2;
    return avg * unitToDays(rangeMatch[3]!);
  }

  // single: "3 maanden", "1 dag", "2 weken"
  const single = lower.match(/^(\d+)\s+(dag|dagen|week|weken|maand|maanden|uur)$/);
  if (single) {
    return parseInt(single[1]!, 10) * unitToDays(single[2]!);
  }

  return 0;
}

function unitToDays(unit: string): number {
  if (unit === 'dag' || unit === 'dagen') return 1;
  if (unit === 'uur') return 1 / 8;
  if (unit === 'week' || unit === 'weken') return 7;
  if (unit === 'maand' || unit === 'maanden') return 30;
  return 0;
}

export type SpanWarning = 'amber' | 'red' | null;

export function spanWarning(totalDays: number): SpanWarning {
  const months = totalDays / 30;
  if (months >= 5) return 'red';
  if (months >= 3) return 'amber';
  return null;
}
