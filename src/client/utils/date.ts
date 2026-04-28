import type { FuzzyDate } from '../../shared/types';
import { MONTH_ABBR } from './i18n';

export function formatFuzzyDate(d: FuzzyDate): string {
  if (d.maand !== undefined) {
    return `${MONTH_ABBR[d.maand - 1]} ${d.jaar}`;
  }
  return `${d.jaar}`;
}
