import { describe, it, expect } from 'vitest';
import { simplifyIngredient } from './ingredient-utils.js';

describe('simplifyIngredient', () => {
  it('strips quantity + unit + prep notes', () => {
    expect(simplifyIngredient('2 cloves garlic, minced')).toBe('garlic');
  });

  it('strips unit with "of"', () => {
    expect(simplifyIngredient('1 cup of flour')).toBe('flour');
  });

  it('strips unicode fractions', () => {
    expect(simplifyIngredient('½ cup milk')).toBe('milk');
    expect(simplifyIngredient('¼ teaspoon salt')).toBe('salt');
  });

  it('strips slash fractions', () => {
    expect(simplifyIngredient('1/2 cup butter')).toBe('butter');
  });

  it('strips "to taste" suffix', () => {
    expect(simplifyIngredient('salt and pepper to taste')).toBe('salt and pepper');
  });

  it('strips bare numbers without a recognized unit', () => {
    expect(simplifyIngredient('3 eggs')).toBe('eggs');
  });

  it('preserves hyphenated ingredient names', () => {
    expect(simplifyIngredient('1 cup all-purpose flour')).toBe('all-purpose flour');
  });

  it('handles multiple units correctly', () => {
    expect(simplifyIngredient('2 tablespoons olive oil')).toBe('olive oil');
    expect(simplifyIngredient('1 lb chicken breast')).toBe('chicken breast');
    expect(simplifyIngredient('100 g dark chocolate')).toBe('dark chocolate');
    expect(simplifyIngredient('250 ml heavy cream')).toBe('heavy cream');
  });

  it('returns trimmed lowercase result for plain ingredient', () => {
    expect(simplifyIngredient('  Butter  ')).toBe('butter');
  });

  it('strips trailing prep with nested commas', () => {
    expect(simplifyIngredient('1 lb chicken breast, cubed and seasoned')).toBe('chicken breast');
  });
});
