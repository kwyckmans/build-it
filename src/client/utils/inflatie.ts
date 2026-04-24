import type { Settings } from '../../shared/types';

export interface InflatieData {
  factor: number;
  pct: number;
  gecorrigeerd: (baseCost: number) => number;
}

export function inflatieData(year: number, settings: Settings): InflatieData {
  const jaren = Math.max(0, year - new Date().getFullYear());
  const factor = jaren === 0 ? 1 : Math.pow(1 + settings.inflatiePercentage / 100, jaren);
  return {
    factor,
    pct: Math.round((factor - 1) * 100),
    gecorrigeerd: (baseCost: number) => Math.round(baseCost * factor),
  };
}

export function formatEur(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount);
}
