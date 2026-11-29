import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/sim/rng';
import { drawWeather, WEATHER_EFFECTS } from '../../src/sim/weather';

describe('weather', () => {
  it('only draws winter weathers in winter, and never those outside winter', () => {
    const r = createRng(4);
    for (let i = 0; i < 200; i++) expect(['snow', 'bitter', 'mild']).toContain(drawWeather(3, r));
    for (let i = 0; i < 200; i++) expect(['snow', 'bitter', 'mild']).not.toContain(drawWeather(1, r));
  });
  it('stops farming in winter weathers', () => {
    expect(WEATHER_EFFECTS.snow.farm).toBe(0);
    expect(WEATHER_EFFECTS.drought.farm).toBe(0.5);
    expect(WEATHER_EFFECTS.bitter.heat).toBe(1.6);
  });
});
