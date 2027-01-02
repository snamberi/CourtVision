import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import type { ClutchRound, RankedPassState } from '../cloud/rankedChallenges';
import { PASS_FRAMES, PASS_ICONS, PASS_NAME_COLORS } from '../profile/rankedPassCosmetics';

const player = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const owner = '00000000-0000-4000-8000-000000000003';

it('scores Clutch wins once, keeps pass XP separate, and grants the 45-tier track safely across seasons', { tags: 'long' }, async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create schema cv_dev_private;
      grant usage on schema auth, cv_dev_private to authenticated;
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.profiles(id uuid primary key, banned boolean default false, role text, icon text, color text);
      grant select, update on public.profiles to authenticated;
      create table public.ranked_events(user_id uuid not null, event text not null, season text not null, points int not null, primary key(user_id,event));
      create table public.daily_legend(user_id uuid not null, day date not null, won boolean not null, primary key(user_id, day));
      insert into public.profiles(id,role) values ('${player}','player'),('${other}','player'),('${owner}','owner');
    `);
    const deliveries = readFileSync(new URL('../../supabase/migrations/2026-11-02-deliveries.sql', import.meta.url), 'utf8');
    await db.exec(deliveries.split('create or replace function public.claim_gifts_v2')[0] + 'commit;');
    await db.exec(readFileSync(new URL('../../supabase/migrations/20261210200615_ranked_pass_and_clutch_calls.sql', import.meta.url), 'utf8'));

    const asPlayer = async (id: string) => db.exec(`reset role; set request.jwt.claim.sub = '${id}'; set role authenticated;`);
    const read = async <T>(sql: string, params?: unknown[]) => (await db.query<{ value: T }>(sql, params)).rows[0]?.value;
    const call = (action: string, run?: ClutchRound, pick?: number) => read<ClutchRound | null>(
      'select public.cv_clutch_calls($1,$2,$3,$4) as value', [action,run?.id ?? null,run?.step ?? null,pick ?? null]);
    const month = await read<string>("select to_char(now() at time zone 'UTC','YYYY-MM') as value");
    const previous = await read<string>("select to_char((now() at time zone 'UTC')-interval '1 month','YYYY-MM') as value");
    const pass = (claim = false, season = month) => read<RankedPassState>('select public.cv_ranked_pass($1,$2) as value', [season, claim]);
    await db.query("insert into public.ranked_events values ($1,'cc:'||$2,$2,10)", [player, previous]);
    await db.exec(readFileSync(new URL('../../supabase/migrations/20261211045350_ranked_pass_xp_and_cosmetics.sql', import.meta.url), 'utf8'));
    await asPlayer(owner);
    await expect(call('start')).rejects.toMatchObject({ code: '42501' });

    await asPlayer(player);
    await expect(db.exec('select * from cv_dev_private.clutch_prompts')).rejects.toMatchObject({ code: '42501' });
    expect(await call('status')).toBeNull();
    expect((await pass(true)).receipts).toHaveLength(0);

    const answer = async (run: ClutchRound, hit: boolean) => {
      await db.exec('reset role');
      const index = await read<number>('select mod(3-rotations[$1],3) as value from cv_dev_private.clutch_rounds where player=$2', [run.step+1,player]);
      await asPlayer(player);
      const pick = hit ? index : (index+1)%3;
      return { next: (await call('answer',run,pick))!, pick };
    };
    for (let n=0; n<6; n++) {
      let run = (await call('start'))!;
      expect((await call('start'))?.id).toBe(run.id);
      for (let s=0; s<5; s++) {
        expect(run.question?.choices).toHaveLength(3);
        expect(Object.keys(run.last ?? {})).not.toContain('index');
        const { next,pick } = await answer(run,n>0 && s!==0);
        if (s===4) {
          expect(next.points).toBe(n===0 ? 0 : 5);
          const repeated = await call('answer',run,pick);
          expect(repeated).toEqual(next);
        }
        run=next;
      }
    }

    const claim = await pass(true);
    expect(claim.xp).toBe(125);
    expect(claim.receipts).toMatchObject([{ coins: 125, gems: 0 }, { spins: 1 }]);
    expect(claim.rewards.filter(reward => reward.claimed)).toHaveLength(2);
    expect(claim.rewards).toHaveLength(45);
    expect(claim.rewards.slice(30).map(reward => reward.cosmetic)).toEqual(
      [...PASS_ICONS, ...PASS_NAME_COLORS, ...PASS_FRAMES].sort((a, b) => a.tier - b.tier).map(cosmetic => cosmetic.id),
    );
    expect(await pass(true, previous)).toMatchObject({ xp: 50, receipts: [{ coins: 125 }] });
    expect((await pass(true)).receipts).toEqual(claim.receipts);
    await asPlayer(other);
    expect((await pass(true)).receipts).toHaveLength(0);
    expect(await call('status')).toBeNull();
    expect(await read<number>('select count(*)::int as value from public.reward_receipts')).toBe(0);
    await expect(db.query("update public.profiles set icon = 'ranked-pass-clock' where id=$1", [other])).rejects.toMatchObject({ code: '42501' });
    await db.exec('reset role');
    await db.query(`insert into public.ranked_events values
      ($1, 'rh:win', $2, 120), ($1, 'rh:partial', $2, 36), ($1, 'rh:loss', $2, 0),
      ($1, 'wc:score', $2, 100), ($1, 'dg:score', $2, 20), ($1, 'wr:won', $2, 100), ($1, 'wr:lost', $2, 50),
      ($1, 'cc:'||$2, $2, 500)
      on conflict (user_id,event) do update set points = excluded.points`, [player, month]);
    await db.query(`insert into public.daily_legend values ($1, ($2||'-01')::date, true), ($1, ($2||'-02')::date, false)`, [player, month]);
    await asPlayer(player);
    expect((await pass()).xp).toBe(125 + 250 + 45 + 75 + 150);

    await db.exec('reset role');
    await db.query(`insert into cv_dev_private.ranked_pass_clutch_wins values ($1, $2, 60), ($1, $3, 120)`, [other, month, previous]);
    await asPlayer(other);
    const base = await pass(true);
    expect(base.xp).toBe(1500);
    expect(base.receipts).toHaveLength(30);
    expect(base.rewards[30]).toMatchObject({ tier: 31, xp: 1600, cosmetic: 'ranked-pass-clock', claimed: false });
    await db.exec('reset role');
    await db.query(`update cv_dev_private.ranked_pass_clutch_wins set wins=64 where user_id=$1 and season=$2`, [other, month]);
    await asPlayer(other);
    const cosmetics = await pass(true);
    expect(cosmetics.receipts.filter(receipt => receipt.cosmetics.length)).toMatchObject([{ cosmetics: ['ranked-pass-clock'] }]);
    await db.query("update public.profiles set icon = 'ranked-pass-clock' where id=$1", [other]);
    await expect(db.query("update public.profiles set color = 'ranked-pass-mint|gold' where id=$1", [other])).rejects.toMatchObject({ code: '42501' });
    const all = await pass(true, previous);
    expect(all.xp).toBe(3000);
    expect(all.rewards.every(reward => reward.claimed)).toBe(true);
    expect(all.receipts.filter(receipt => receipt.cosmetics.length)).toHaveLength(15);
    expect(all.receipts.some(receipt => receipt.cosmetics.includes('ranked-pass-lastshot'))).toBe(true);
    await db.query("update public.profiles set color = 'ranked-pass-mint|gold' where id=$1", [other]);
    expect(await pass(true, previous)).toEqual(all);
    expect(await read<number>("select count(*)::int as value from public.reward_receipts where cosmetics ? 'ranked-pass-clock'")).toBe(1);
  } finally { await db.close(); }
});
