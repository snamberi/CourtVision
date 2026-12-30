import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'
import { RELEASES } from './src/content/whatsNew.ts'
import { LATEST_RELEASE } from './src/content/whatsNewLatest.ts'

/** The offline Windows edition shows no network ads, so its page drops the AdSense tag. */
const stripAdsense = (): Plugin => ({
  name: 'strip-adsense',
  transformIndexHtml: html => html.replace(/\s*<!-- AdSense publisher tag[\s\S]*?<\/script>/, '')
    .replace(/\s*<!-- PWA -->[\s\S]*?<!-- \/PWA -->/, ''),
})

/**
 * The service worker for the web build (installable app, plays offline): scripts/sw.template.js with the app shell
 * (the page, its entry script, the chunks it imports and their styles) and a version that changes with every build.
 */
const serviceWorker = (): Plugin => ({
  name: 'service-worker',
  apply: 'build',
  generateBundle(_options, bundle) {
    const shell = new Set<string>(['/', '/manifest.webmanifest', '/icons/icon-192.png', '/favicon.png'])
    const add = (file: string) => {
      const item = bundle[file]
      if (!item || shell.has(`/${file}`)) return
      shell.add(`/${file}`)
      if (item.type === 'chunk') {
        for (const css of item.viteMetadata?.importedCss ?? []) shell.add(`/${css}`)
        item.imports.forEach(add)
      }
    }
    for (const [file, item] of Object.entries(bundle)) if (item.type === 'chunk' && item.isEntry) add(file)
    // The scene collection is small and bundled: every look also works on the first offline switch.
    const sceneNames = new Set(['glitch', 'frozen', 'inferno', 'original', 'cartridge', 'scoreboard', 'prodark', 'terminal', 'frontoffice', 'hardwood', 'blacktop', 'playbook', 'handheld', 'broadcast', 'neongrid', 'arcade', 'comicpop', 'championship', 'aurora', 'royalcourt', 'galaxy', 'hallowed', 'eclipse', 'immortal', 'sovereign'])
    for (const [file, item] of Object.entries(bundle)) if (item.type === 'asset' && file.endsWith('.svg') && sceneNames.has(file.split('/').pop()!.split('-')[0])) shell.add(`/${file}`)
    // Relic illustrations are local collectibles: discoveries also work offline.
    for (const [file, item] of Object.entries(bundle)) if (item.type === 'asset' && file.endsWith('.svg') && file.split('/').pop()!.startsWith('relic-')) shell.add(`/${file}`)
    const version = createHash('sha256').update(Object.keys(bundle).sort().join('|')).digest('hex').slice(0, 12)
    const source = readFileSync(new URL('./scripts/sw.template.js', import.meta.url), 'utf8')
      .replace('__VERSION__', version).replace('__SHELL__', JSON.stringify([...shell], null, 2))
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
  },
})

/**
 * The home page in plain HTML: what the game is, its modes, the guides and the Simulation Lab (src/content/homeIntro.json).
 * It stands in #root until the game has loaded, for slow connections and for readers without JavaScript; the game then
 * shows the same text at the foot of its first screen and menu (MenuLearn). Someone coming back to a saved game, or opening
 * a link into the game, sees the plain background instead, so nothing flashes past them.
 */
const homePage = (desktop: boolean): Plugin => ({
  name: 'home-page',
  transformIndexHtml: html => html.replace(/<!-- HOME[\s\S]*?-->/, () => {
    if (desktop) return ''
    const home = JSON.parse(readFileSync(new URL('./src/content/homeIntro.json', import.meta.url), 'utf8')) as typeof import('./src/content/homeIntro.json')
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const link = (l: { path: string; name: string }) => `<a href="/${l.path}">${esc(l.name)}</a>`
    return `<style>.cv-home{max-width:820px;margin:0 auto;padding:28px 20px 56px;font:17px/1.6 system-ui,sans-serif;color:#d3d7df}.cv-home h1{font-size:2rem;line-height:1.2;color:#f4f0e6}.cv-home h2{margin-top:32px;font-size:1.3rem;color:#ffd166}.cv-home a{color:#ff9d3d}.cv-home li{margin:8px 0}.cv-back .cv-home{visibility:hidden}</style>
      <script>try{if(/^#\\/(?!menu)/.test(location.hash)||localStorage.getItem('courtvision:lastActiveSaveId'))document.documentElement.className+=' cv-back'}catch(e){}</script>
      <div class="cv-home"><h1>${esc(home.title)}</h1><p>${esc(home.lead)}</p><noscript><p><strong>The game itself needs JavaScript. Turn it on to play; everything below can be read without it.</strong></p></noscript>
      ${home.sections.map(s => `<h2>${esc(s.title)}</h2>${(s.paragraphs ?? []).map(p => `<p>${esc(p)}</p>`).join('')}<ul>${s.links.map(l => `<li>${link(l)}: ${esc(l.text)}</li>`).join('')}</ul>`).join('\n      ')}
      <p>${esc(home.about)}</p><p>${home.more.map(link).join(' · ')}</p></div>`
  }),
})

/** The live site, used when the build is not told another address (SITE_URL). */
const PRODUCTION_SITE = 'https://courtvisiongame.com'

/**
 * robots.txt and sitemap.xml for the web build: the game plus the crawlable guide pages (see scripts/generate-site-pages.mjs).
 * The sitemap needs the site's address: SITE_URL (set it on Cloudflare), or the production address Vercel provides at build time.
 */
const siteMaps = (): Plugin => ({
  name: 'site-maps',
  apply: 'build',
  generateBundle() {
    const raw = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') || PRODUCTION_SITE;
    const site = raw.replace(/\/$/, '');
    type Pages = { updated: string; pages: { path: string; updated?: string }[] };
    const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')) as Pages;
    const written = read('./src/content/sitePages.json'), lab = read('./src/content/labPages.json');
    const dates = new Map([...written.pages, ...lab.pages].map(p => [p.path, p.updated ?? written.updated]));
    const newest = [...dates.values()].sort().at(-1)!;
    // The home page, the lists of guides and studies, and the policy carry the newest date; every other page its own.
    const updatedOf = (path: string) => dates.get(path) ?? newest;
    const pages: [string, number][] = [['', 1], ['guides/', 0.8], ['guides/82-0-challenge.html', 0.8], ['guides/league-hunt.html', 0.8], ['guides/career-mode.html', 0.8],
      ['guides/all-time-draft.html', 0.7], ['guides/rebuild-challenge.html', 0.7], ['guides/real-nba-history.html', 0.7], ['guides/ratings-explained.html', 0.6],
      ['guides/how-the-simulation-works.html', 0.7], ['guides/badges-explained.html', 0.6], ['guides/survival.html', 0.7], ['guides/your-career.html', 0.7],
      ['guides/story-mode.html', 0.7], ['guides/coaching-and-development.html', 0.6],
      ['lab/', 0.8], ['lab/1996-bulls-vs-2017-warriors.html', 0.8], ['lab/greatest-nba-teams-simulated.html', 0.8], ['lab/replaying-the-nba-finals.html', 0.8],
      ['lab/can-an-nba-team-go-82-0.html', 0.7], ['lab/worst-nba-teams-ever.html', 0.7],
      ['how-to-play.html', 0.8], ['faq.html', 0.8], ['about.html', 0.6], ['changelog.html', 0.5], ['privacy.html', 0.3], ['terms.html', 0.3], ['contact.html', 0.5]];
    // Search engines and AI assistants (ChatGPT, Claude, Perplexity, Gemini...) may read every page; the API is not for crawling.
    const aiBots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'DuckAssistBot', 'meta-externalagent'];
    const robots = ['User-agent: *', 'Allow: /', 'Disallow: /api/', '', ...aiBots.flatMap(b => [`User-agent: ${b}`, 'Allow: /', 'Disallow: /api/', '']), `Sitemap: ${site}/sitemap.xml`, ''].join('\n');
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots });
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(([p, pr]) => `  <url><loc>${site}/${p}</loc><lastmod>${updatedOf(p)}</lastmod><priority>${pr.toFixed(1)}</priority></url>`).join('\n')}\n</urlset>\n` });
  },
})

/** This build's stamp ("4e4292c · 2026-10-09 12:30 UTC"): shown in Settings and in the page (<meta name="cv-build">), so
 *  you can tell which version an address is serving. Cloudflare Workers Builds gives the commit; locally, git does. */
const buildCommit = (() => {
  const ci = process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA
  if (ci) return ci.slice(0, 7)
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return 'local' }
})()
const buildStamp = `${buildCommit} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`
const buildStampPlugin = (): Plugin => ({
  name: 'build-stamp',
  transformIndexHtml: html => html.replace('</head>', `  <meta name="cv-build" content="${buildStamp}">\n  </head>`),
})

/**
 * version.json for the web build: the newest What's New release and this build's stamp. The Windows edition reads it
 * from the live site (CORS is open for it in public/_headers) to tell players a newer version is out.
 */
const versionFile = (): Plugin => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    const latest = RELEASES.findIndex(entry => entry.id === LATEST_RELEASE)
    const publishedUpdates = latest === -1 ? [] : RELEASES.slice(latest).flatMap(entry => {
      const titleNumber = /^Update (\d+(?:\.\d+)?)(?=\s|:|$)/i.exec(entry.title)?.[1]
      const number = entry.number ?? (titleNumber ? Number(titleNumber) : undefined)
      return number !== undefined && Number.isFinite(number) ? [number] : []
    })
    this.emitFile({ type: 'asset', fileName: 'version.json',
      source: JSON.stringify({ release: LATEST_RELEASE, build: buildStamp, publishedUpdates }) + '\n' })
  },
})

/** The production domain, for share-card footers (a preview deployment's address changes with every deploy). */
const siteHost = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/^https?:\/\//, '').replace(/\/$/, '')

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define: mode === 'desktop' ? {} : {
    'import.meta.env.VITE_SITE_HOST': JSON.stringify(siteHost),
    'import.meta.env.VITE_BUILD_STAMP': JSON.stringify(buildStamp),
    // Which host built this (Vercel sets VERCEL, Cloudflare Pages CF_PAGES, Cloudflare Workers Builds WORKERS_CI): Vercel's own analytics only runs there.
    'import.meta.env.VITE_HOST_PLATFORM': JSON.stringify(process.env.VERCEL ? 'vercel' : process.env.CF_PAGES || process.env.WORKERS_CI ? 'cloudflare' : ''),
    // Accounts: the Supabase address and public key (safe to ship; row level security guards the data).
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ''),
  },
  plugins: mode === 'desktop' ? [react(), homePage(true), stripAdsense()] : [react(), homePage(false), siteMaps(), serviceWorker(), buildStampPlugin(), versionFile()],
  // `--mode desktop` is the offline Windows package: relative asset paths, its own output folder.
  base: mode === 'desktop' ? './' : '/',
  build: {
    ...(mode === 'desktop' ? { outDir: 'dist-desktop', emptyOutDir: true } : {}),
    // No <link rel=modulepreload>: once the service worker controls the page, Chrome refuses to match preloads with the
    // real script requests ("cross-world service worker resource mismatch") and warns that each one went unused. The
    // service worker serves the chunks from its cache, so the preloads bought nothing on return visits anyway.
    modulePreload: false,
    // Libraries get their own chunks: they change rarely, so returning players keep them cached across game updates.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'dexie', test: /node_modules[\\/]dexie[\\/]/ },
          ],
        },
      },
    },
  },
}))
