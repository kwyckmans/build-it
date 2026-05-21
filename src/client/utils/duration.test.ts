import { describe, test, expect } from 'bun:test';
import { parseDuur, spanWarning, formatSpan } from './duration';

describe('parseDuur', () => {
  test('undefined → 0', () => expect(parseDuur(undefined)).toBe(0));
  test('empty string → 0', () => expect(parseDuur('')).toBe(0));
  test('unparseable → 0', () => expect(parseDuur('een tijdje')).toBe(0));

  test('half dag → 0.5', () => expect(parseDuur('half dag')).toBe(0.5));
  test('1 dag → 1', () => expect(parseDuur('1 dag')).toBe(1));
  test('2 dagen → 2', () => expect(parseDuur('2 dagen')).toBe(2));
  test('1 uur → 0.125', () => expect(parseDuur('1 uur')).toBeCloseTo(0.125));
  test('3 uur → 0.375', () => expect(parseDuur('3 uur')).toBeCloseTo(0.375));
  test('1 week → 7', () => expect(parseDuur('1 week')).toBe(7));
  test('2 weken → 14', () => expect(parseDuur('2 weken')).toBe(14));
  test('1 maand → 30', () => expect(parseDuur('1 maand')).toBe(30));
  test('3 maanden → 90', () => expect(parseDuur('3 maanden')).toBe(90));

  test('range with hyphen: 1-2 weken → avg 1.5*7 = 10.5', () => expect(parseDuur('1-2 weken')).toBe(10.5));
  test('range with en-dash: 2–3 weken → avg 2.5*7 = 17.5', () => expect(parseDuur('2–3 weken')).toBe(17.5));
  test('range: 2–4 maanden → avg 3*30 = 90', () => expect(parseDuur('2–4 maanden')).toBe(90));

  test('case insensitive: 3 Maanden → 90', () => expect(parseDuur('3 Maanden')).toBe(90));
});

describe('spanWarning', () => {
  test('0 days → null', () => expect(spanWarning(0)).toBeNull());
  test('80 days (< 3 months) → null', () => expect(spanWarning(80)).toBeNull());
  test('90 days (= 3 months) → amber', () => expect(spanWarning(90)).toBe('amber'));
  test('120 days (4 months) → amber', () => expect(spanWarning(120)).toBe('amber'));
  test('150 days (= 5 months) → red', () => expect(spanWarning(150)).toBe('red'));
  test('180 days (6 months) → red', () => expect(spanWarning(180)).toBe('red'));
});

describe('formatSpan', () => {
  test('0 days → empty string', () => expect(formatSpan(0)).toBe(''));

  test('3 days (< 7) → ~3 d', () => expect(formatSpan(3)).toBe('~3 d'));
  test('6 days (< 7) → ~6 d', () => expect(formatSpan(6)).toBe('~6 d'));

  test('7 days (1 week) → ~1 wkn', () => expect(formatSpan(7)).toBe('~1 wkn'));
  test('14 days (2 weeks, exact) → ~2 wkn', () => expect(formatSpan(14)).toBe('~2 wkn'));

  test('10.5 days (1.5 weeks, fractional) → ~1.5 wkn', () => expect(formatSpan(10.5)).toBe('~1.5 wkn'));
  test('31.5 days (4.5 weeks) → ~4.5 wkn', () => expect(formatSpan(31.5)).toBe('~4.5 wkn'));

  test('56 days (2 months, boundary) → ~1.9 mnd', () => expect(formatSpan(56)).toBe('~1.9 mnd'));
  test('60 days (2 months, exact) → ~2 mnd', () => expect(formatSpan(60)).toBe('~2 mnd'));

  test('90 days (3 months, exact) → ~3 mnd', () => expect(formatSpan(90)).toBe('~3 mnd'));
  test('135 days (4.5 months, fractional) → ~4.5 mnd', () => expect(formatSpan(135)).toBe('~4.5 mnd'));
});
