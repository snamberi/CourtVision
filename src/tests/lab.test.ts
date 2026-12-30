import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import siteAds from '../../public/site-ads.js?raw';
import viteConfig from '../../vite.config.ts?raw';
import { AD_CONFIG } from '../ads/adConfig';
import home from '../content/homeIntro.json';
import lab from '../content/labPages.json';
import saved from '../content/labResults.json';

const pages = Object.fromEntries(Object.entries(import.meta.glob('../../public/**/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
  .map(([k, v]) => [k.replace('../../public/', ''), v]));
type Series = { a: number; b: number };
const R = saved.results as unknown as Record<string, Record<string, unknown>>;
const of = <T>(start: string) => Object.entries(R).filter(([k]) => k.startsWith(start)).map(([k, v]) => [k.slice(start.length), v as unknown as T] as const);
const text = (path: string) => JSON.stringify(lab.pages.find(p => p.path === path));

/** After `npm run lab` on a changed engine these fail where an article no longer matches its own tables. */
describe('Simulation Lab', () => {
  it('says what its tables say', () => {
    const share = (w: string) => { const s = of<Series>(`match/CHI@1996/${w}/`), a = s.reduce((n, [, v]) => n + v.a, 0), b = s.reduce((n, [, v]) => n + v.b, 0); return a / (a + b); };
    expect(text('lab/1996-bulls-vs-2017-warriors.html')).toContain(`**${Math.round((1 - share('GSW@2017')) * 100)}%**`);
    expect(text('lab/1996-bulls-vs-2017-warriors.html')).toContain(`**${Math.round(share('GSW@2016') * 100)}%**`);
    const finals = of<{ championPct: number }>('finals/'), won = finals.reduce((n, [, v]) => n + v.championPct, 0) / finals.length;
    expect(finals).toHaveLength(47);
    expect(text('lab/replaying-the-nba-finals.html')).toContain(`**${Math.round(won)}%** of the replays. In ${finals.filter(([, v]) => v.championPct > 50).length} of them`);
    const best = of<{ best: number }>('season/').sort((a, b) => b[1].best - a[1].best)[0];
    expect(best[0]).toBe('MIL@1971');
    expect(text('lab/can-an-nba-team-go-82-0.html')).toContain(`**${best[1].best}-${82 - best[1].best}**`);
    const worst = of<{ winPct: number }>('awful/season/').sort((a, b) => a[1].winPct - b[1].winPct)[0];
    expect(worst[0]).toBe('DAL@1993');
  });
  it('is built, dated, linked from the home page and in the sitemap', () => {
    for (const p of [lab.index, ...lab.pages]) {
      expect(pages[p.path], p.path).toContain(`<h1>${p.h1}</h1>`);
      expect(viteConfig).toContain(`'${p.path.replace('index.html', '')}'`);
    }
    for (const p of lab.pages) { expect(JSON.stringify(home)).toContain(p.path); expect(pages[p.path]).not.toMatch(/undefined|NaN/); }
    expect(indexHtml).toContain('<!-- HOME');
    for (const s of home.sections) for (const l of s.links) expect(pages[l.path], l.path).toBeTruthy();
  });
  it('puts one ad under full articles only, with the same ids and sites as the game', () => {
    const withAd = Object.keys(pages).filter(p => pages[p].includes('class="site-ad"'));
    expect(withAd.every(p => /^(guides|lab)\/(?!index)/.test(p))).toBe(true);
    expect(withAd).toHaveLength(13 + lab.pages.length);
    for (const p of withAd) { expect(pages[p].match(/class="site-ad"/g)).toHaveLength(1); expect(pages[p]).toContain('id="cookie-settings"'); }
    expect(siteAds).toContain(AD_CONFIG.adsenseClient);
    expect(siteAds).toContain(AD_CONFIG.adsenseSlots.menu);
    for (const h of AD_CONFIG.siteHosts) expect(siteAds).toContain(`'${h}'`);
    expect(siteAds.indexOf('globalPrivacyControl')).toBeLessThan(siteAds.indexOf('adsbygoogle.js'));
  });
});
