import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import type { ClutchRound, RankedPassState } from '../cloud/rankedChallenges';

const player = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const owner = '00000000-0000-4000-8000-000000000003';

it('scores completed Clutch rounds once and issues durable pass claims from confirmed points', async () => {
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
      create table public.profiles(id uuid primary key, banned boolean default false, role text);
      create table public.ranked_events(user_id uuid not null, event text not null, season text not null, points int not null, primary key(user_id,event));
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
    const pass = (claim = false) => read<RankedPassState>('select public.cv_ranked_pass($1,$2) as value',[month,claim]);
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
    expect(claim.points).toBe(25);
    expect(claim.receipts).toMatchObject([{ coins: 100, gems: 0 }]);
    expect(claim.rewards.filter(reward => reward.claimed)).toHaveLength(1);
    expect((await pass(true)).receipts).toEqual(claim.receipts);
    await asPlayer(other);
    expect((await pass(true)).receipts).toHaveLength(0);
    expect(await call('status')).toBeNull();
    expect(await read<number>('select count(*)::int as value from public.reward_receipts')).toBe(0);
    await db.exec('reset role');
    const previous = await read<string>("select to_char((now() at time zone 'UTC')-interval '1 month','YYYY-MM') as value");
    await db.query("insert into public.ranked_events(user_id,event,season,points) values($1,'last-season',$2,75)", [player,previous]);
    await asPlayer(player);
    const previousClaim = await read<RankedPassState>('select public.cv_ranked_pass($1,true) as value', [previous]);
    expect(previousClaim.rewards.filter(reward => reward.claimed)).toHaveLength(2);
    expect((await pass()).receipts).toHaveLength(1);
  } finally { await db.close(); }
}, 35_000);
