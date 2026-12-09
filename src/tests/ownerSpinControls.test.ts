import { describe, expect, it } from 'vitest';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';
import { cardPool, cardPlayer, ownerSpinCard, ownerSpinPlayer } from '../hunt/cards';
import { newRun } from '../hunt/run';
import { newPerfectRun, quickSpinCard } from '../perfect/run';
import { newSurvivalRun } from '../survival/run';
import { newWheel, spin, landed, wheelCategories, takenValues } from '../career/wheel';
import { calculateOverall } from '../simulation/engine/overall';
import { getDevBoosts, setDevBoosts } from '../profile/devBoosts';
import { relicRunOpts } from '../relics/apply';
import { getOwnerLuck, setOwnerLuck, getOwnerSpinBonus, setOwnerSpinBonus } from '../profile/ownerLuck';

describe('owner spin controls',()=>{
 it('accepts 100 million percent and clears session state',()=>{
   try {
     setOwnerLuck(100000000); expect(getOwnerLuck()).toBe(100000000);
     setOwnerSpinBonus(25); expect(getOwnerSpinBonus()).toBe(25);
     setOwnerLuck(100000001); expect(getOwnerLuck()).toBeNull();
   } finally { setOwnerLuck(null); setOwnerSpinBonus(0); }
 });
 it('boosts real player attributes without mutating cards or height',async()=>{
   const h=await loadHistoryForTests();
   const c=cardPool(h).cards.find(x=>x.ovr>=65&&x.ovr<=80)!;
   const p=cardPlayer(h,c,'HUNT');
   const boosted=ownerSpinPlayer(p,25);
   expect(ownerSpinCard(c,25).ovr).toBe(c.ovr+25);
   expect(boosted.attributes.physical.heightInches).toBe(p.attributes.physical.heightInches);
   expect(boosted.attributes.offense.threePoint).toBe(Math.min(125,p.attributes.offense.threePoint+25));
   expect(calculateOverall(boosted)).toBeGreaterThan(calculateOverall(p));
   expect(p.highRatings).not.toBe(true);
   expect(ownerSpinPlayer(p,0)).toBe(p);
 },120000);
 it('snapshots solo bonuses but ignores daily and weekly run bonuses',async()=>{
   const h=await loadHistoryForTests();
   const options={ownerOvr:25,luck:1000000};
   expect(newRun(h,42,options).ownerOvr).toBe(25);
   expect(newRun(h,42,{...options,daily:'2026-12-05'}).ownerOvr).toBeUndefined();
   expect(newRun(h,42,{...options,weekly:'2026-W49'}).ownerOvr).toBeUndefined();
   const normal=newPerfectRun(h,'quick',42);
   const owner=newPerfectRun(h,'quick',42,undefined,{ownerOvr:25});
   const a=quickSpinCard(h,normal), b=quickSpinCard(h,owner);
   expect(b.id).toBe(a.id);
   expect(b.ovr).toBe(Math.min(125,a.ovr+25));
   expect(newPerfectRun(h,'quick',42,'2026-12-05',options).ownerOvr).toBeUndefined();
   expect(newSurvivalRun(h,42,'pro',undefined,options).ownerOvr).toBe(25);
   expect(newSurvivalRun(h,42,'pro','2026-12-05',options).ownerOvr).toBeUndefined();
 },120000);
 it('uses the strongest unexpired boost in each solo mode', async () => {
   const expires = Date.now() + 60_000;
   const expires_at = new Date(expires).toISOString();
   setDevBoosts([
     { kind: 'luck', amount: 100, expires_at: null },
     { kind: 'luck', amount: 500, expires_at },
     { kind: 'ovr', amount: 20, expires_at: null },
     { kind: 'respin', amount: 1, expires_at: null },
     { kind: 'comeback', amount: 1, expires_at: null },
     { kind: 'extra_pick', amount: 1, expires_at: null },
     { kind: 'shield', amount: 1, expires_at: null },
   ]);
   try {
     expect(getDevBoosts(expires - 1).luck).toBe(500);
     expect(getDevBoosts(expires).luck).toBe(100);
     const h = await loadHistoryForTests();
     const opts = relicRunOpts(() => null);
     expect(opts).toMatchObject({ luck: 5, ownerOvr: 20, ownerLuck: true, eternalSpin: true });
     expect(newWheel(42, undefined, opts).respins).toBe(newWheel(42).respins + 1);
     expect(newRun(h, 42, opts).lives).toBe(newRun(h, 42).lives + 1);
     expect(newPerfectRun(h, 'quick', 42, undefined, opts).rerolls.spin)
       .toBe((newPerfectRun(h, 'quick', 42).rerolls.spin ?? 0) + 1);
     expect(newSurvivalRun(h, 42, 'pro', undefined, opts).shields)
       .toBe(newSurvivalRun(h, 42).shields + 1);
     const daily = '2026-12-05';
     expect(newRun(h, 42, { ...opts, daily })).toEqual(newRun(h, 42, { daily }));
     expect(newPerfectRun(h, 'quick', 42, daily, opts)).toEqual(newPerfectRun(h, 'quick', 42, daily));
     expect(newSurvivalRun(h, 42, 'pro', daily, opts)).toEqual(newSurvivalRun(h, 42, 'pro', daily));
   } finally { setDevBoosts([]); }
 }, 120_000);
 it('boosts Career wheel skills without changing body measurements',async()=>{
   const h=await loadHistoryForTests();
   const w=spin(h,newWheel(42,undefined,{ownerOvr:25})).current![0];
   const id=landed(w), cats=wheelCategories(h,w), base=takenValues(h,id,'threePoint');
   for(const [k,v] of Object.entries(base)) expect(cats.threePoint[k]).toBe(Math.max(v,Math.min(125,v+25)));
   expect(cats.size).toEqual(takenValues(h,id,'size'));
 },120000);
});
