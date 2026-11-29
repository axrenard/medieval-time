import { describe, expect, it } from 'vitest';
import { ageYears, dayFraction, dayInSeason, dayOf, isNight, seasonOf, yearOf } from '../../src/sim/calendar';

describe('calendar', () => {
  it('starts in spring of year 1', () => {
    expect(dayOf(0)).toBe(0);
    expect(seasonOf(0)).toBe(0);
    expect(yearOf(0)).toBe(1);
    expect(dayInSeason(0)).toBe(1);
  });
  it('rolls seasons and years', () => {
    expect(seasonOf(dayOf(30 * 8))).toBe(1);
    expect(seasonOf(31)).toBe(3);
    expect(yearOf(32)).toBe(2);
  });
  it('computes ages in years', () => {
    expect(ageYears(-64, 0)).toBe(2);
  });
  it('knows night from day', () => {
    expect(isNight(0.8)).toBe(true);
    expect(isNight(0.5)).toBe(false);
    expect(dayFraction(45)).toBe(0.5);
  });
});
