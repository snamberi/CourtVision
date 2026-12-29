import { Fold, FoldList } from '../page/Fold';
import { Tip } from '../page/Tip';
import { displayRating } from '../../simulation/engine/overall';
import { ModeIcon } from '../ModeIcon';
import { RecordBookPanel } from './RunStats';
import { ViewToggles } from '../ChallengeOptions';
import { challengePrefs, defaultLevel, saveChallengePrefs } from '../../retention/challenge';
import { useMemo, useState } from 'react';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { cardPool, seasonLabel, RARITY_LABEL, type HuntCard } from '../../hunt/cards';
import { ERAS, eraOf } from '../../hunt/eras';
import { DECKS, DIFFICULTIES, SQUAD_SIZE, SERIES_COUNT, ENEMY_EDGE, SQUAD_EDGE, MAX_BOOSTS, type DeckId, type Difficulty, type NewRunOptions } from '../../hunt/run';
import { DifficultyCards } from '../DifficultyCards';
import { PixelIcon } from '../PixelIcon';
import { MAX_ITEMS } from '../../hunt/items';
import { DECK_IDS, DIFFICULTY_IDS, deckUnlocked, difficultyUnlocked, loadAlbum, todayUtc, dailySeed, weeklyHunt, type HuntRecords } from '../../hunt/storage';
import { weekKey } from '../../retention/week';
import { dreamGame, teamsIn, seasonEnds, type DreamGame } from '../../hunt/matchup';
import { BoxScoreTable } from '../BoxScoreTable';
import { WatchGame } from '../WatchGame';
import { LegendChallenges } from './LegendChallenges';

type HubTab = 'hunt' | 'weekly' | 'daily' | 'legend' | 'album' | 'dream';

/** The League Hunt home: big tiles for each mode, then the chosen one in a centred panel. */
export function HuntHub({ h, records, onStart, initialTab = 'hunt' }: { h: NbaHistory; records: HuntRecords; initialTab?: HubTab; onStart: (seed: number, opts: NewRunOptions) => void }) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const today = todayUtc(), week = weekKey();
  const weekBest = records.weekly?.[week], dayDone = records.daily?.[today];
  const tiles: { id: HubTab; icon: string; name: string; sub: string; badge?: string }[] = [
    { id: 'hunt', icon: 'play', name: 'New Hunt', sub: 'Spin a squad, beat ten teams', badge: records.runs ? `${records.wins} won` : undefined },
    { id: 'weekly', icon: 'trophy', name: 'Weekly Hunt', sub: 'One hunt for everyone, all week', badge: weekBest ? (weekBest.won ? 'Beaten' : `Best: series ${weekBest.stop + 1}`) : 'New' },
    { id: 'daily', icon: 'calendar', name: 'Daily Legend', sub: 'One try a day', badge: dayDone ? 'Done today' : 'Ready' },
    { id: 'legend', icon: 'crown', name: 'Legend Challenges', sub: 'Famous teams, special rules' },
    { id: 'album', icon: 'list', name: 'Album', sub: 'Every card you have owned' },
    { id: 'dream', icon: 'court', name: 'Dream Matchup', sub: 'Any two teams in history' },
  ];
  return <section className="hunt-hub hunt-hub-centered">
    <nav className="hunt-modes" aria-label="League Hunt modes">{tiles.map(t => <button key={t.id} className={`hunt-mode-tile ${tab === t.id ? 'on' : ''}`} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
      <span className="hunt-mode-icon"><ModeIcon mode={`hunt-${t.id}`} size={64} /></span><b>{t.name}</b><small>{t.sub}</small>{t.badge && <em>{t.badge}</em>}</button>)}</nav>
    <div className="hunt-hub-panel">
      {tab === 'hunt' ? <NewHunt records={records} onStart={opts => onStart(Math.floor(Math.random() * 1_000_000_000), opts)} />
        : tab === 'weekly' ? <Weekly records={records} onStart={(seed, opts) => onStart(seed, opts)} />
        : tab === 'daily' ? <Daily records={records} onStart={(seed, opts) => onStart(seed, opts)} />
        : tab === 'legend' ? <LegendChallenges h={h} />
        : tab === 'album' ? <Album h={h} />
        : <DreamMatchup h={h} />}
    </div>
    {tab === 'hunt' && <RecordBookPanel />}
  </section>;
}

/** Build a hunt in two picks (deck, difficulty) and start: the rules wait behind "How a hunt works". */
function NewHunt({ records, onStart }: { records: HuntRecords; onStart: (opts: NewRunOptions) => void }) {
  const [deck, setDeck] = useState<DeckId>('classic');
  const [difficulty, setDifficulty] = useState<Difficulty>(() => { const d = defaultLevel(); return difficultyUnlocked(records, d) ? d : 'pro'; });
  const [view, setView] = useState(() => challengePrefs('hunt').view);
  const d = DECKS[deck], diff = DIFFICULTIES[difficulty];
  return <div className="hunt-builder">
    <div className="hunt-builder-head"><h2>Build your hunt</h2>
      <p>Spin {SQUAD_SIZE} players and a coach, then win ten series.</p></div>
    <div className="hunt-step"><span className="hunt-step-n">1</span><h3>Starting deck</h3>
      <div className="hunt-pills" role="radiogroup" aria-label="Starting deck">{DECK_IDS.map(id => { const open = deckUnlocked(records, id); return <button key={id} role="radio" aria-checked={deck === id} className={`hunt-pill ${deck === id ? 'on' : ''}`} disabled={!open} title={open ? DECKS[id].blurb : `Locked: ${DECKS[id].unlock}`} onClick={() => setDeck(id)}>
        <ModeIcon mode={`deck-${id}`} size={32} />{!open && <PixelIcon name="lock" size={12} />} {DECKS[id].name}</button>; })}</div>
      <p className="hunt-step-note">{d.blurb}</p></div>
    <div className="hunt-step"><span className="hunt-step-n">2</span><h3>Difficulty</h3>
      <DifficultyCards value={difficulty} onChange={setDifficulty} options={DIFFICULTY_IDS.map((id, i) => ({ id, name: DIFFICULTIES[id].name, blurb: DIFFICULTIES[id].blurb, level: i + 1 + (i === 2 ? 1 : 0), extra: `${DIFFICULTIES[id].lives} lives`, locked: difficultyUnlocked(records, id) ? undefined : DIFFICULTIES[id].unlock }))} /></div>
    <div className="hunt-summary"><span><b>{d.name}</b> deck</span><span><b>{diff.name}</b></span><span><b>{diff.lives}</b> lives</span><span>Boss rated <b>{diff.bossRating}</b></span></div>
    <button className="primary hunt-start hunt-start-big" onClick={() => onStart({ deck, difficulty, view })}><PixelIcon name="play" size={20} /> Start the hunt</button>
    <FoldList label="More about the hunt">
      <Fold title="Challenge yourself" icon="dial" note="Show ratings, hide rarity colours"><ViewToggles value={view} onChange={v => { setView(v); saveChallengePrefs('hunt', { view: v }); }} note="Show ratings: see every player's number on the reels before you lock. Hide rarity colours: Stars and bench players look the same. The Daily Legend and the Weekly Hunt always use the standard view." /></Fold>
      <Fold title="How a hunt works" icon="news" note="Cards, boosts, eras and the shop">
      <div className="hunt-how"><p>Series 5 is a semi-boss, series 10 the boss.</p><ul className="hunt-rules">
        <li><b>The slot machine.</b> All seven slots (PG, SG, SF, PF, C, sixth man and coach) spin at once. Hit <b>STOP</b>, lock one, and the rest spin again, until everyone is locked. Ratings stay hidden until you lock.</li>
        <li><b>Cards are player-seasons.</b> 1996 Jordan and 2003 Jordan are different cards, ranked within their season so every era is fair.</li>
        <li><b>Team rating, 0-100.</b> 70 is about 40 wins, 90 a 55-62 win team, 100 a 68-win all-time great. Your players play +{SQUAD_EDGE} above their cards; every team you face plays {ENEMY_EDGE} above its rating.</li>
        <li><b>Boosts and the shop.</b> Pick a boost after a series win ({MAX_BOOSTS} per hunt). The shop sells players, coaches, training and shop boosts ({MAX_ITEMS} per hunt).</li>
        <li><b>Era rules and chemistry.</b> No three-point line before the 1980 season, hand-checking in the 90s. Real teammates and rivals play better together.</li>
      </ul></div></Fold>
      {records.runs > 0 && <Fold title="Your hunts" icon="shelf" note={`${records.runs} played · ${records.wins} won`}><div className="hunt-over-stats hunt-builder-stats"><div><small>HUNTS</small><b>{records.runs}</b></div><div><small>WON</small><b>{records.wins}</b></div><div><small>FURTHEST</small><b>{records.bestStop + 1}/{SERIES_COUNT}</b></div></div></Fold>}
    </FoldList>
  </div>;
}

function Daily({ records, onStart }: { records: HuntRecords; onStart: (seed: number, opts: NewRunOptions) => void }) {
  const today = todayUtc();
  const done = records.daily?.[today];
  const past = Object.entries(records.daily ?? {}).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
  const streak = (() => { let n = 0; const d = new Date(`${today}T00:00:00Z`); for (;;) { const key = d.toISOString().slice(0, 10); if (!records.daily?.[key]) break; n++; d.setUTCDate(d.getUTCDate() - 1); } return n; })();
  return <div className="hunt-intro">
    <p className="hunt-lede">One hunt a day, the same for everyone: the same stops, the same boss and the same cards on the table. Classic deck, Pro difficulty, one try.</p>
    <p><b>{today}</b> (UTC){streak > 1 ? ` · ${streak}-day streak` : ''}</p>
    {done ? <p className="hunt-note">Today's hunt is done: {done.won ? 'you beat the boss' : `you reached series ${done.stop + 1} of ${SERIES_COUNT}`} ({done.wins}-{done.losses}). A new one arrives at midnight UTC.</p>
      : <button className="primary hunt-start" onClick={() => onStart(dailySeed(today), { deck: 'classic', difficulty: 'pro', daily: today })}>Play today's Daily Legend</button>}
    {past.length > 0 && <><h3 className="hunt-subhead">Your recent days</h3>
      <ol className="hunt-log">{past.map(([date, r]) => <li key={date} className={r.won ? 'won' : 'lost'}>{date} · {r.won ? 'Beat the boss' : `Series ${r.stop + 1}`} · {r.wins}-{r.losses}</li>)}</ol></>}
  </div>;
}

function Weekly({ records, onStart }: { records: HuntRecords; onStart: (seed: number, opts: NewRunOptions) => void }) {
  const [now] = useState(() => new Date());
  const week = weekKey(now);
  const w = weeklyHunt(week), best = records.weekly?.[week];
  const end = new Date(now); end.setUTCDate(end.getUTCDate() + ((8 - (end.getUTCDay() || 7)) % 7 || 7)); end.setUTCHours(0, 0, 0, 0);
  const days = Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86_400_000));
  const past = Object.entries(records.weekly ?? {}).filter(([k]) => k !== week).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 8);
  return <div className="hunt-intro">
    <p className="hunt-lede">One hunt for the whole week, the same for everyone: the same reels, the same ten teams and the same boss. Play it as often as you like; your <b>best</b> attempt counts on the Weekly Hunt board. Finish in the <b>top 10%</b> when the week ends to win the <b>Weekly Hunter</b> title and the hunter's flame aura for your character.</p>
    <div className="hunt-over-stats"><div><small>THIS WEEK</small><b>{week}</b></div><div><small>DECK</small><b>{DECKS[w.deck].name}</b></div><div><small>DIFFICULTY</small><b>{DIFFICULTIES[w.difficulty].name}</b></div><div><small>ENDS IN</small><b>{days} day{days === 1 ? '' : 's'}</b></div></div>
    {best && <p className="hunt-note">Your best this week: {best.won ? 'beat the boss' : `reached series ${best.stop + 1} of ${SERIES_COUNT}`} ({best.wins}-{best.losses}){best.tries ? ` · ${best.tries} attempt${best.tries === 1 ? '' : 's'}` : ''}.</p>}
    <button className="primary hunt-start" onClick={() => onStart(w.seed, { deck: w.deck, difficulty: w.difficulty, weekly: week })}>{best ? 'Try the Weekly Hunt again' : "Play this week's hunt"}</button>
    <Tip>The board is in Community → Leaderboards → Weekly Hunt. A new hunt arrives every Monday (UTC).</Tip>
    {past.length > 0 && <><h3 className="hunt-subhead">Your past weeks</h3>
      <ol className="hunt-log">{past.map(([k, r]) => <li key={k} className={r.won ? 'won' : 'lost'}>{k} · {r.won ? 'Beat the boss' : `Series ${r.stop + 1}`} · {r.wins}-{r.losses}</li>)}</ol></>}
  </div>;
}

function Album({ h }: { h: NbaHistory }) {
  const pool = cardPool(h);
  const album = useMemo(() => loadAlbum(), []);
  const [eraId, setEraId] = useState(ERAS[0].id);
  const era = ERAS.find(e => e.id === eraId)!;
  const inEra = (c: HuntCard) => eraOf(c.end).id === era.id;
  const stars = pool.cards.filter(c => (c.rarity === 'legendary' || c.rarity === 'epic') && inEra(c));
  const mine = [...album].map(id => pool.byId.get(id)).filter((c): c is HuntCard => !!c);
  const mineHere = mine.filter(inEra).sort((a, b) => b.ovr - a.ovr);
  const starsHave = stars.filter(c => album.has(c.id)).length;
  const legendaryHave = mine.filter(c => c.rarity === 'legendary').length;
  return <div className="hunt-album">
    <p className="hunt-lede">Every card you have had on a squad. Complete an era by collecting its Great and Star cards.</p>
    <div className="hunt-over-stats"><div><small>CARDS</small><b>{mine.length}</b></div><div><small>LEGENDARY</small><b>{legendaryHave}</b></div><div><small>ERAS STARTED</small><b>{ERAS.filter(e => mine.some(c => eraOf(c.end).id === e.id)).length} / {ERAS.length}</b></div></div>
    <div className="stats-view-toggle" role="tablist" aria-label="Eras">{ERAS.map(e => { const n = mine.filter(c => eraOf(c.end).id === e.id).length; return <button key={e.id} role="tab" aria-selected={e.id === eraId} className={e.id === eraId ? 'active' : ''} onClick={() => setEraId(e.id)}>{e.label} ({n})</button>; })}</div>
    <div className="hunt-album-progress"><span>{era.label}: {starsHave} of {stars.length} stars</span><div className="hunt-cap-bar"><i style={{ width: `${stars.length ? starsHave / stars.length * 100 : 0}%` }} /></div></div>
    {mineHere.length === 0 ? <p className="empty-state">No cards from {era.label} yet. Draft some on your next hunt.</p>
      : <ul className="hunt-album-grid">{mineHere.map(c => <li key={c.id} className={`rarity-${c.rarity}`}><b>{displayRating(c.ovr)}</b><span>{c.name}</span><small>{seasonLabel(c.end)} · {c.teamName} · {RARITY_LABEL[c.rarity]}</small></li>)}</ul>}
  </div>;
}

/** Any two real team-seasons, under any era's rules. Also the "Dream Matchup" page in the main game. */
export function DreamMatchup({ h }: { h: NbaHistory }) {
  const ends = useMemo(() => seasonEnds(h), [h]);
  const [endA, setEndA] = useState(1996), [endB, setEndB] = useState(2017);
  const teamsA = useMemo(() => teamsIn(h, endA), [h, endA]), teamsB = useMemo(() => teamsIn(h, endB), [h, endB]);
  const [a, setA] = useState<string>(''), [b, setB] = useState<string>('');
  const idA = teamsA.some(t => t.id === a) ? a : teamsA[0]?.id ?? '', idB = teamsB.some(t => t.id === b) ? b : teamsB[0]?.id ?? '';
  const [eraId, setEraId] = useState<string>('home');
  const [game, setGame] = useState<DreamGame | null>(null);
  const [watching, setWatching] = useState(false);
  const eraFor = () => (eraId === 'home' ? eraOf(endA) : ERAS.find(e => e.id === eraId)!);
  const play = (watch: boolean) => { const g = dreamGame(h, idA, idB, eraFor(), Math.floor(Math.random() * 1_000_000)); setGame(g); setWatching(!!g && watch); };
  if (watching && game) return <div className={`hunt-watch era-${game.era.id}`}><WatchGame game={game.result} home={game.home} away={game.away} homeRoster={game.home.seasons} awayRoster={game.away.seasons} onBoxScore={() => setWatching(false)} /></div>;
  const picker = (label: string, end: number, setEnd: (n: number) => void, teams: ReturnType<typeof teamsIn>, id: string, setId: (s: string) => void) => <fieldset className="hunt-dream-side"><legend>{label}</legend>
    <label>Season <select value={end} onChange={e => { setEnd(Number(e.target.value)); setGame(null); }}>{ends.map(y => <option key={y} value={y}>{seasonLabel(y)}</option>)}</select></label>
    <label>Team <select value={id} onChange={e => { setId(e.target.value); setGame(null); }}>{teams.map(t => <option key={t.id} value={t.id}>{t.name} ({t.w}-{t.l}{t.champion ? ', champions' : ''})</option>)}</select></label>
  </fieldset>;
  return <div className="hunt-dream">
    <p className="hunt-lede">Any two real team-seasons, under the rules of any era.</p>
    <div className="hunt-dream-pickers">{picker('Home', endA, setEndA, teamsA, idA, setA)}{picker('Away', endB, setEndB, teamsB, idB, setB)}</div>
    <label className="hunt-dream-era">Rules <select value={eraId} onChange={e => { setEraId(e.target.value); setGame(null); }}>
      <option value="home">The home team's era</option>{ERAS.map(e => <option key={e.id} value={e.id}>{e.label}: {e.blurb}</option>)}</select></label>
    <div className="contest-actions"><button className="primary" disabled={!idA || !idB || idA === idB} onClick={() => play(true)}>Watch it</button><button disabled={!idA || !idB || idA === idB} onClick={() => play(false)}>Sim it</button></div>
    {game && <>
      <div className="hunt-result"><span className="pixel-eyebrow">{game.era.label.toUpperCase()} RULES</span><strong className="hunt-score">{game.result.homeScore} — {game.result.awayScore}</strong><p>{game.home.name} vs {game.away.name}</p>
        <div className="contest-actions"><button onClick={() => setWatching(true)}>Watch the replay</button><button onClick={() => play(false)}>Run it back</button></div></div>
      <div className="feature-table-scroll"><BoxScoreTable box={game.result.homeBox} title={game.home.name} /><BoxScoreTable box={game.result.awayBox} title={game.away.name} /></div>
    </>}
  </div>;
}
