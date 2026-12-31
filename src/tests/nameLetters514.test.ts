import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../theme/themes';
import { pixelTextWidth, plainCapitals } from '../visuals/pixelFont';
import { handleOf } from '../social/courtChat';

describe('names keep every letter', () => {
  it('every font weight the game loads brings its č, š, ş and ū along', () => {
    for (const file of ['src/main.tsx', 'src/theme/themes.ts']) {
      const text = readFileSync(file, 'utf8');
      const files = [...text.matchAll(/@fontsource\/([\w-]+)\/latin-(\d+)\.css/g)];
      expect(files.length).toBeGreaterThan(8);
      for (const [, font, weight] of files) if (existsSync(`node_modules/@fontsource/${font}/latin-ext-${weight}.css`)) expect(text, `${font} ${weight}`).toContain(`@fontsource/${font}/latin-ext-${weight}.css`);
    }
    // The two fonts without those letters fall back to Inter, which is always loaded, everywhere they are used.
    for (const font of ['Orbitron', 'Permanent Marker']) for (const t of THEMES) for (const stack of Object.values(t.fonts ?? {})) if (stack?.includes(font)) expect(stack).toContain(`'${font}', 'Inter'`);
  });
  it('the painted letters turn đ, ł and ø into a plain letter, never a gap', () => {
    expect(['Aleksandar Đorđević', 'Luka Dončić', 'Tomislav Žižić', 'Ömer Aşık', 'Tibor Pleiß', 'Łukasz Bjørn'].map(plainCapitals)).toEqual(['ALEKSANDAR DORDEVIC', 'LUKA DONCIC', 'TOMISLAV ZIZIC', 'OMER ASIK', 'TIBOR PLEISS', 'LUKASZ BJORN']);
    expect(pixelTextWidth('Đorđe')).toBe(pixelTextWidth('Dorde'));
    expect(handleOf('Aleksandar Đorđević', 4)).toBe('@adordevic4');
  });
});
