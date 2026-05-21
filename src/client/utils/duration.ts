const UNIT_DAYS: Record<string, number> = {
  dag: 1, dagen: 1,
  week: 7, weken: 7,
  maand: 30, maanden: 30,
  uur: 1 / 8,
};

export function parseDuur(s: string | undefined): number {
  if (!s) return 0;
  const lower = s.trim().toLowerCase();

  if (/^half\s+dag$/.test(lower)) return 0.5;

  // range: "2–3 weken", "1-2 maanden"
  const rangeMatch = lower.match(/^(\d+)\s*[–-]\s*(\d+)\s+(dag|dagen|week|weken|maand|maanden|uur)$/);
  if (rangeMatch) {
    const avg = (parseInt(rangeMatch[1]!, 10) + parseInt(rangeMatch[2]!, 10)) / 2;
    return avg * (UNIT_DAYS[rangeMatch[3]!] ?? 0);
  }

  // single: "3 maanden", "1 dag", "2 weken"
  const single = lower.match(/^(\d+)\s+(dag|dagen|week|weken|maand|maanden|uur)$/);
  if (single) {
    return parseInt(single[1]!, 10) * (UNIT_DAYS[single[2]!] ?? 0);
  }

  return 0;
}

export type SpanWarning = 'amber' | 'red' | null;

export function spanWarning(totalDays: number): SpanWarning {
  const months = totalDays / 30;
  if (months >= 5) return 'red';
  if (months >= 3) return 'amber';
  return null;
}

export function formatSpan(days: number): string {
  if (days === 0) return '';

  if (days < 7) {
    return `~${Math.round(days)} d`;
  }

  if (days < 56) {
    const weeks = days / 7;
    const rounded = Math.round(weeks * 10) / 10;
    const formatted = rounded % 1 === 0 ? rounded.toString() : rounded.toFixed(1);
    return `~${formatted} wkn`;
  }

  const months = days / 30;
  const rounded = Math.round(months * 10) / 10;
  const formatted = rounded % 1 === 0 ? rounded.toString() : rounded.toFixed(1);
  return `~${formatted} mnd`;
}
