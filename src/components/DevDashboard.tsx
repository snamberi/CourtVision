import { useEffect, useState } from 'react';
import { supa, useAccount } from '../cloud/account';
import './DevDashboard.css';
import { DevConsole } from './DevConsole';

type Day = { day:string; new:number; total:number; active:number|null };
type RecordValue = { name:string; value:number|string|null } | null;
type Peak = {day:string;count:number}|null;
type Data = {
  asOf:string; trackingStarted:string; registered:number; newToday:number; new7:number; previous7:number; new30:number;
  signedInToday:number; syncedToday:number; activeToday:number; active7:number; active30:number; returningToday:number;
  hours:number|null; rankedPlayers:number; titles:number|null; seasons:number|null; createdPlayers:number;
  peakRegistrations:Peak; peakVisits:Peak; scoreRecord:RecordValue; hoursRecord:RecordValue;
  huntRecord:RecordValue; perfectRecord:RecordValue; legacyRecord:RecordValue;
  series:Day[]; leaderboard:{rank:number;username:string;level:number;xp:number}[];
  modes:{mode:string;hours:number}[]; recent:{username:string;joined:string}[];
};
const fmt = (v:number|string|null|undefined) => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-US',{maximumFractionDigits:1});
const pct = (a:number,b:number) => b ? ((a-b)/b*100).toFixed(1)+'%' : '—';
const dayLabel = (day:string) => day.slice(5);
function Tile({label,value,detail}:{label:string;value:number|string|null;detail?:string}) {
  return <div className="cvd-tile"><span>{label}</span><strong>{typeof value==='string'?value:fmt(value)}</strong>{detail&&<small>{detail}</small>}</div>;
}
function Graph({days,field,title}:{days:Day[];field:'new'|'total'|'active';title:string}) {
  const values=days.map(d=>d[field]);
  const max=Math.max(1,...values.map(v=>v??0));
  const step=days.length>1?1000/(days.length-1):1000;
  const path=values.map((v,i)=>v==null?'':(i===0||values[i-1]==null?'M':'L')+(i*step)+' '+(145-v/max*130)).join(' ');
  return <section className="cvd-panel"><div className="cvd-sectionhead"><h2>{title}</h2><small>Peak {fmt(max===1&&values.every(v=>!v)?0:max)}</small></div>
    {values.every(v=>v==null)?<p>Not tracked for this range.</p>:<><svg className="cvd-chart" viewBox="0 0 1000 155" role="img" aria-label={title} preserveAspectRatio="none">
      {[15,47.5,80,112.5,145].map(y=><line key={y} x1="0" x2="1000" y1={y} y2={y} stroke="#29313d" vectorEffect="non-scaling-stroke"/>)}
      {field==='total'?<path d={path} fill="none" stroke="#7dd3a7" strokeWidth="2" vectorEffect="non-scaling-stroke"/>:values.map((v,i)=>v==null?null:<rect key={days[i].day} x={i*1000/days.length+1} y={145-v/max*130} width={Math.max(1,1000/days.length-2)} height={v/max*130} rx="2" fill={field==='active'?'#7dd3a7':'#8bb9e7'}><title>{days[i].day}: {v}</title></rect>)}
    </svg><div className="cvd-axis"><span>{dayLabel(days[0]?.day??'')}</span><span>{dayLabel(days.at(-1)?.day??'')}</span></div></>}
  </section>;
}
export default function DevDashboard() {
  const account=useAccount();
  const [state,setState]=useState<{user:string;data:Data|null;error:string|null}|null>(null);
  const [refresh,setRefresh]=useState(0);
  const [range,setRange]=useState(30);
  useEffect(()=>{
    let cancelled=false;
    if(account.status!=='signedIn'||!account.userId){setState(null);return;}
    const user=account.userId;
    setState(null);
    void (async()=>{
      try {
        const c=await supa();
        // Authenticated RPC independently checks the owner allowlist and current role in Postgres.
        const {data,error}=await c.rpc('cv_dev_dashboard');
        if(cancelled)return;
        if(error){setState({user,data:null,error:error.code==='42501'?'Not found.':'Dashboard unavailable.'});return;}
        if(!data||typeof data.registered!=='number')throw new Error('Invalid dashboard response');
        setState({user,data:data as Data,error:null});
      } catch {if(!cancelled)setState({user,data:null,error:'Dashboard unavailable.'});}
    })();
    return()=>{cancelled=true;};
  },[account.status,account.userId,refresh]);
  // Do not retain analytics in storage or expose a stale owner's result after sign-out.
  const current=account.status==='signedIn'&&state?.user===account.userId?state:null;
  if(account.status==='idle'||account.status==='loading'||(account.status==='signedIn'&&!current))
    return <main className="cvd-shell"><p>Loading…</p></main>;
  if(!current?.data) return <main className="cvd-shell"><h1>{current?.error==='Dashboard unavailable.'?'Unavailable':'404'}</h1><p>{current?.error??'Not found.'}</p></main>;
  const d=current.data;
  const days=d.series.slice(-range);
  const full7=d.trackingStarted<d.series.at(-7)!.day;
  const full30=d.trackingStarted<d.series.at(-30)!.day;
  const records:[string,RecordValue][]=[['Court Score',d.scoreRecord],['Playtime (hours)',d.hoursRecord],['Hunt wins',d.huntRecord],['82–0 titles',d.perfectRecord],['Created player legacy',d.legacyRecord]];
  return <main className="cvd-shell"><DevConsole key={current.user}><div className="cvd-header"><div><div className="cvd-eyebrow">COURTVISION / PRIVATE</div><h1>Community dashboard</h1><p>Owner only · Tbilisi time · {new Date(d.asOf).toLocaleString('en-GB',{timeZone:'Asia/Tbilisi'})}</p></div><button onClick={()=>setRefresh(n=>n+1)}>Refresh</button></div>
    <div className="cvd-grid">
      <Tile label="Registered accounts" value={d.registered} detail="Current non-anonymous accounts"/>
      <Tile label="New today" value={d.newToday}/>
      <Tile label="New in 7 days" value={d.new7} detail={`Previous 7: ${fmt(d.previous7)} · ${pct(d.new7,d.previous7)} change`}/>
      <Tile label="New in 30 days" value={d.new30}/>
      <Tile label="Signed-in visitors today" value={d.activeToday} detail="Tracked after dashboard update"/>
      <Tile label="Returning today" value={d.returningToday}/>
      <Tile label="Active in 7 days" value={full7?d.active7:null} detail={full7?'Distinct tracked accounts':'Collecting history'}/>
      <Tile label="Active in 30 days" value={full30?d.active30:null} detail={full30?'Distinct tracked accounts':'Collecting history'}/>
      <Tile label="Last sign-in today" value={d.signedInToday} detail="Auth sign-in timestamp"/>
      <Tile label="Cloud syncs today" value={d.syncedToday} detail="Accounts whose latest sync is today"/>
      <Tile label="Ranked community" value={d.rankedPlayers} detail="Eligible leaderboard profiles"/>
      <Tile label="Total tracked hours" value={d.hours}/>
      <Tile label="Titles (synced)" value={d.titles}/>
      <Tile label="Seasons (synced)" value={d.seasons}/>
      <Tile label="Created player records" value={d.createdPlayers}/>
    </div>
    <div className="cvd-sectionhead"><h2>Growth</h2><div className="cvd-range">{[7,30,90].map(n=><button key={n} aria-pressed={range===n} onClick={()=>setRange(n)}>{n}D</button>)}</div></div>
    <div className="cvd-charts"><Graph days={days} field="total" title="Registered accounts over time"/><Graph days={days} field="new" title="New accounts per day"/><Graph days={days} field="active" title="Signed-in visitors per day"/></div>
    <div className="cvd-grid">
      <Tile label="Registration record" value={d.peakRegistrations?.count??null} detail={d.peakRegistrations?.day}/>
      <Tile label="Daily visit record" value={d.peakVisits?.count??null} detail={d.peakVisits?.day}/>
    </div>
    <section className="cvd-panel"><h2>Community records</h2>{records.map(([label,r])=><div className="cvd-line" key={label}><span>{label}</span><span>{r?.name??'—'}</span><strong>{fmt(r?.value)}</strong></div>)}</section>
    <section className="cvd-panel"><h2>Playtime by area</h2>{d.modes.length?d.modes.map(m=><div className="cvd-line" key={m.mode}><span>{m.mode}</span><span>{fmt(m.hours)} h</span></div>):<p>Not tracked.</p>}</section>
    <section className="cvd-panel"><h2>Recent registrations</h2>{d.recent.map((r,i)=><div className="cvd-line" key={i}><span>{r.username}</span><span>{r.joined}</span></div>)}</section>
    <section className="cvd-panel"><h2>Top 100 · Court Score</h2><div className="cvd-tablewrap"><table><thead><tr><th>Rank</th><th>GM</th><th>Level</th><th>Score</th></tr></thead><tbody>{d.leaderboard.map(r=><tr key={r.rank}><td>{r.rank}</td><td>{r.username}</td><td>{fmt(r.level)}</td><td>{fmt(r.xp)}</td></tr>)}</tbody></table></div></section>
    <p className="cvd-note">Supabase account, profile and leaderboard data. Account history is reconstructed from currently existing accounts (deletions are not historical snapshots). Activity tracking starts {d.trackingStarted}; today is partial. Signed-out guests and browsers with Do Not Track or Global Privacy Control enabled are not counted in signed-in visit tracking. Owner/banned accounts are excluded from activity and competitive records. No retention or ranking-change history is inferred.</p>
  </DevConsole></main>;
}
