import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { chooseMoment, draftResult, findPlayer, isUnrankedCareer, joinDraft, landSeason, newCareerMeta, removeFromLeague, retire } from '../career/career';
import { CATEGORIES, categoryValues } from '../career/categories';
import { startProgress, type Prime } from '../career/create';
import { deleteCareer, readCareerSnapshot, saveCareer, type CareerWorld } from '../career/storage';
import { captureUniverseSeason, type UniverseSeason } from '../career/universe';
import { UniverseLeague } from '../components/career/UniverseLeague';
import { careerCacheOf } from '../profile/profile';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';
import { autoPlayFromDraft, autoPlayToDraft } from '../simulation/autoPlay';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

it('drafts, plays and reloads a Universe rookie season with its league and box scores intact', async () => {
  const history = await loadHistoryForTests();
  const id = 'universe-rookie-test';
  const identity = { name: 'Universe Guard', pos: 'SG' as const, jersey: 8 };
  const start = generateFullLeague(21, 6, 10, 12, '2026');
  const draft = autoPlayToDraft(start.league, start.extras, null, DEFAULT_AWARD_SETTINGS, 1);
  const donor = start.league.teams[0].seasons[0];
  const prime = Object.fromEntries(CATEGORIES.map(category => {
    const base = categoryValues(donor, category.id);
    const values = category.id === 'size' ? base : Object.fromEntries(Object.keys(base).map(key => [key, 95]));
    return [category.id, values];
  })) as Prime;
  const prospect = newCareerMeta(id, 5, 'universe', identity, prime, 'ready', identity.name, draft.league.season!, startProgress());
  const joined = joinDraft(draft.league, draft.extras, prospect);
  const drafted = autoPlayFromDraft(joined.league, joined.extras, null, 2, draft.partial);
  const meta = { ...prospect, draft: draftResult(drafted.league, prospect, drafted.draftPicks) };
  expect(meta.draft?.pick).toBeGreaterThan(0);
  let completed: UniverseSeason | undefined;
  const next = autoPlayToDraft(drafted.league, drafted.extras, null, DEFAULT_AWARD_SETTINGS, 100, league => {
    completed = captureUniverseSeason(league, meta.playerId);
  });
  const landed = landSeason(meta, next.league, next.extras, next.partial.season);
  expect(completed?.season).toBe(landed.year?.season);
  expect(completed!.games).toHaveLength(landed.year!.stats.gamesPlayed);
  expect(completed!.games.length).toBeGreaterThan(0);
  expect(completed!.games.reduce((total, game) => total +
    (game.home.players[meta.playerId]?.points ?? 0) + (game.away.players[meta.playerId]?.points ?? 0), 0)).toBe(landed.year?.stats.points);

  const world: CareerWorld = { id, league: landed.league, extras: landed.extras, partial: next.partial, phase: 'atDraft', lastUniverseSeason: completed };
  try {
    expect(await saveCareer(landed.meta, world)).toBe(true);
    const loaded = await readCareerSnapshot(id);
    expect(loaded?.world.lastUniverseSeason).toEqual(completed);
    expect(loaded?.world.league.franchiseHistory?.at(-1)?.season).toBe(completed?.season);
    const html = renderToStaticMarkup(<UniverseLeague world={loaded!.world} playerId={meta.playerId} />);
    expect(html).toContain('Completed season standings');
    expect(html).toContain(meta.playerId);
    expect(loaded?.meta.pendingMoment).toBeDefined();
    const decision = chooseMoment(loaded!.meta, loaded!.world.league, loaded!.world.extras, 0);
    expect(await saveCareer(decision.meta, { ...world, league: decision.league, extras: decision.extras })).toBe(true);
    expect((await readCareerSnapshot(id))?.meta.pendingMoment).toBeUndefined();

    const retired = retire(decision.meta, history, next.league.season!, 20);
    expect(await saveCareer(retired, { ...world, ...removeFromLeague(decision.league, decision.extras, meta.playerId) })).toBe(true);
    const reopened = await readCareerSnapshot(id);
    expect(reopened?.meta.status).toBe('retired');
    expect(reopened?.world.lastUniverseSeason).toEqual(completed);
    expect(findPlayer(reopened!.world.league, reopened!.world.extras, meta.playerId)).toBeNull();
    expect(isUnrankedCareer(retired)).toBe(true);
    expect(careerCacheOf([retired]).retired).toBe(0);
  } finally {
    await deleteCareer(id);
  }
}, 120_000);
