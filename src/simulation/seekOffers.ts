import type { League } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';
import { futureAssetValue, validateTrade, tradeableFuturePicks, tradeTolerance } from './gm';
import { arrivals, playerPrice, playersTooMany, weigh } from './pricing';
import { toleranceFor } from './gmTalks';
import { isStuck } from './sticky';
import type { PlayerSeason } from './types';

/*
 * Seek trade: you put players and picks on the block, press the button, and every AI front office answers at once.
 * Each team builds the best package it can from its roster and picks that both sides would sign off on (the same
 * value and salary rules as any trade), so every offer shown can be accepted on the spot.
 */
export interface SoughtOffer { proposal: TradeProposal; yourValue: number; theirValue: number }

interface Asset { kind: 'player' | 'pick'; id: string; you: number; them: number }

/** Every way a team can answer, up to three players plus a pick. */
function combos(assets: Asset[], maxPlayers = 3): Asset[][] {
  const players = assets.filter(a => a.kind === 'player'), picks = assets.filter(a => a.kind === 'pick');
  const out: Asset[][] = [];
  const add = (set: Asset[]) => { out.push(set); for (const pk of picks.slice(0, 4)) out.push([...set, pk]); };
  for (const pk of picks.slice(0, 4)) out.push([pk]);
  for (let i = 0; i < players.length; i++) {
    add([players[i]]);
    for (let j = i + 1; j < players.length; j++) {
      add([players[i], players[j]]);
      if (maxPlayers >= 3) for (let k = j + 1; k < Math.min(players.length, j + 5); k++) add([players[i], players[j], players[k]]);
    }
  }
  return out;
}

export function seekTradeOffers(league: League, extras: GMLeagueExtras, userTeamId: string, wanted = 12, refresh = false): SoughtOffer[] {
  const me = league.teams.find(t => t.teamId === userTeamId);
  if (!me) return [];
  const outPlayers = me.seasons.filter(p => extras.tradeBlock.includes(p.playerId) && !isStuck(p));
  const outPicks = tradeableFuturePicks(extras, userTeamId).filter(p => (extras.picksOnBlock ?? []).includes(p.id));
  if (!outPlayers.length && !outPicks.length) return [];
  const tol = tradeTolerance(extras);
  const pickValue = (id: string, viewer: string) => futureAssetValue(league, extras, id, viewer);
  const mine = [...outPlayers.map(p => playerPrice(p, league, extras, userTeamId)), ...outPicks.map(p => pickValue(p.id, userTeamId))];

  const perTeam: SoughtOffer[][] = [];
  for (const team of league.teams) {
    if (team.teamId === userTeamId) continue;
    // What our package is worth to them, and what each of their assets is worth to each side.
    const theirs = toleranceFor(league, extras, team.teamId), byId = new Map(team.seasons.map(p => [p.playerId, p])), theirPicks = outPicks.map(p => pickValue(p.id, team.teamId));
    const roster: PlayerSeason[] = team.seasons.filter(p => !isStuck(p));
    const assets: Asset[] = [
      ...roster.map(p => ({ kind: 'player' as const, id: p.playerId, you: playerPrice(p, league, extras, userTeamId), them: playerPrice(p, league, extras, team.teamId) })),
      ...tradeableFuturePicks(extras, team.teamId).map(pk => ({ kind: 'pick' as const, id: pk.id, you: pickValue(pk.id, userTeamId), them: pickValue(pk.id, team.teamId) })),
    ].sort((a, b) => b.you - a.you).slice(0, 14);
    const candidates = combos(assets)
      .map(set => {
        const players = set.filter(a => a.kind === 'player');
        const you = weigh(mine, set.map(a => a.you), playersTooMany(extras, me.seasons.length, outPlayers.length, players.length));
        const them = weigh(set.map(a => a.them), [...arrivals(league, extras, team.teamId, outPlayers, players.map(a => byId.get(a.id)!)), ...theirPicks], playersTooMany(extras, team.seasons.length, players.length, outPlayers.length));
        return { set, youGet: you.receive, giveMine: you.give, theyGive: them.give, theirReceive: them.receive };
      })
      // Both sides must be within the league's trade tolerance; the team prefers to give up as little as it can.
      .filter(c => c.youGet >= c.giveMine * (1 - tol) && c.theirReceive >= c.theyGive * (1 - theirs))
      .sort((a, b) => a.theyGive - b.theyGive || b.youGet - a.youGet);
    const valid: SoughtOffer[] = [];
    for (const c of candidates.slice(0, 40)) {
      const proposal: TradeProposal = {
        teamAId: userTeamId, teamBId: team.teamId,
        playersFromA: outPlayers.map(p => p.playerId), picksFromA: outPicks.map(p => p.id),
        playersFromB: c.set.filter(a => a.kind === 'player').map(a => a.id), picksFromB: c.set.filter(a => a.kind === 'pick').map(a => a.id),
        note: `${team.name} answered your trade block.`,
      };
      if (!validateTrade(league, extras, proposal, userTeamId).valid) continue;
      valid.push({ proposal, yourValue: c.youGet, theirValue: c.theyGive });
      if (valid.length >= 4) break;
    }
    perTeam.push(refresh && valid.length > 1 ? [...valid.slice(1), valid[0]] : valid);
  }
  // Every team's best package first, then second choices, until there are enough offers.
  const offers: SoughtOffer[] = [];
  for (let round = 0; round < 4 && offers.length < wanted; round++) {
    const layer = perTeam.map(v => v[round]).filter((o): o is SoughtOffer => !!o).sort((a, b) => b.yourValue - a.yourValue);
    offers.push(...(round === 0 ? layer : layer.slice(0, wanted - offers.length)));
  }
  return offers;
}
