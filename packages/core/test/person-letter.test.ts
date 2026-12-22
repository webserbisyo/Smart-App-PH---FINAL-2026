import { describe, expect, it } from 'vitest';
import { LETTER_THEMES, letterTheme, personLetter } from '../src/index.js';

describe('letter circles for customers with no picture (T191)', () => {
  it('shows the first letter of the first name', () => {
    expect(personLetter('Maria Santos')).toBe('M');
    expect(personLetter('  ñora ')).toBe('Ñ');
    expect(personLetter('')).toBe('');
  });

  it('gives one person one colour, however the name is typed', () => {
    expect(letterTheme('Maria Santos')).toBe(letterTheme(' maria santos '));
  });

  it('spreads names over all 5 colours', () => {
    const names = ['Ana', 'Ben', 'Carlo', 'Dina', 'Ella', 'Finn', 'Grace', 'Hana', 'Ivan', 'Juan'];
    expect(new Set(names.map(letterTheme)).size).toBe(LETTER_THEMES.length);
  });

  it('colours unnamed walk-ins in a row differently', () => {
    expect(letterTheme('#004')).not.toBe(letterTheme('#005'));
  });
});
