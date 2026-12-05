import { useEffect, useState } from 'react';
import { supa, useAccount } from '../cloud/account';
import './DevDashboard.css';
import { DevConsole } from './DevConsole';
import { LivePlayers } from './DevLivePlayers';
import { activityInsights, playtimeMix, type ActivityDay, type PlayArea } from '../analytics/devDashboardMetrics';
import { AREA_LABEL, type PlayArea as KnownPlayArea } from '../retention/playTime';

type RecordValue = { name:string; value:number|string|null } | null;
type Peak = {day:string;count:number}|null;
type Data = {
  asOf:string; trackingStarted:string|null; registered:number; newToday:number; new7:number; new30:number;
  signedInToday:number; syncedToday:number; activeToday:number; active7:number; active30:number; returningToday:number;
  hours:number|null; rankedPlayers:number; titles:number|null; seasons:number|null; createdPlayers:number;
  peakRegistrations:Peak; peakVisits:Peak; scoreRecord:RecordValue; hoursRecord:RecordValue;
  huntRecord:RecordValue; perfectRecord:RecordValue; legacyRecord:RecordValue;
  series:ActivityDay[]; leaderboard:{rank:number;username:string;level:number;xp:number}[];
  modes:PlayArea[]; recent:{username:string;joined:string}[];
};
const fmt = (v:number|string|null|undefined) => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-US',{maximumFractionDigits:1});
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const signedPercent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const signedCount = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero' });
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Tbilisi' });
const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tbilisi' });
const dayLabel = (day: string) => day ? dayFormat.format(new Date(day + 'T12:00:00Z')) : '';
const asPercent = (value: number | null) => value == null ? '—' : percent.format(value);

function Tile({label,value,detail,accent}:{label:string;value:number|string|null;detail?:string;accent?:'violet'|'mint'|'blue'|'warm'}) {
  return <div className="cvd-tile" data-accent={accent}><span>{label}</span><strong>{typeof value==='string'?value:fmt(value)}</strong>{detail&&<small>{detail}</small>}</div>;
}

function Graph({days,field,title}:{days:ActivityDay[];field:'new'|'total'|'active';title:string}) {
  const [selected,setSelected]=useState<number|null>(null);
  const values=days.map(d=>d[field]);
  const max=Math.max(1,...values.map(v=>v??0));
  const step=days.length>1?1000/(days.length-1):1000;
  const pointX=(i:number)=>field==='total'?i*step:(i+0.5)*1000/days.length;
  const pointY=(v:number)=>145-v/max*130;
  const path=values.map((v,i)=>v==null?'':(i===0||values[i-1]==null?'M':'L')+pointX(i)+' '+pointY(v)).join(' ');
  const index=selected==null||!days.length?null:Math.max(0,Math.min(days.length-1,selected));
  const hovered=index==null?null:days[index];
  const hoverValue=hovered?.[field]??null;
  const x=index==null?0:pointX(index);
  return <section className={`cvd-panel cvd-graph cvd-graph-${field}`}><div className="cvd-sectionhead"><h3>{title}</h3><small>Peak {values.every(v=>v==null)?'—':fmt(max===1&&values.every(v=>!v)?0:max)}</small></div>
    {values.every(v=>v==null)?<p>Not tracked for this range.</p>:<><div className="cvd-chart-wrap">
    <svg className="cvd-chart" viewBox="0 0 1000 155" role="img" aria-label={title+' — hover, tap or use arrow keys to inspect values'} tabIndex={0} preserveAspectRatio="none"
      onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();const fraction=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)));setSelected(Math.min(days.length-1,field==='total'?Math.round(fraction*(days.length-1)):Math.floor(fraction*days.length)));}}
      onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();const fraction=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)));setSelected(Math.min(days.length-1,field==='total'?Math.round(fraction*(days.length-1)):Math.floor(fraction*days.length)));}}
      onPointerLeave={()=>setSelected(null)} onBlur={()=>setSelected(null)} onFocus={()=>setSelected(i=>i??days.length-1)}
      onKeyDown={e=>{if(e.key==='Escape'){setSelected(null);return;}if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();setSelected(i=>e.key==='Home'?0:e.key==='End'?days.length-1:Math.max(0,Math.min(days.length-1,(i??days.length-1)+(e.key==='ArrowLeft'?-1:1))));}}}>
      {[15,47.5,80,112.5,145].map(y=><line key={y} x1="0" x2="1000" y1={y} y2={y} stroke="var(--cvd-line)" vectorEffect="non-scaling-stroke"/>)}
      {field==='total'?<path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>:values.map((v,i)=>v==null?null:<rect key={days[i].day} x={i*1000/days.length+3} y={pointY(v)} width={Math.max(1,1000/days.length-6)} height={v/max*130} rx="2" fill="currentColor"/>)}
      {index!=null&&<><line x1={x} x2={x} y1="0" y2="145" stroke="var(--cvd-ink)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke"/>{hoverValue!=null&&<circle cx={x} cy={pointY(hoverValue)} r="4" fill="var(--cvd-ink)" stroke="var(--cvd-bg)" vectorEffect="non-scaling-stroke"/>}</>}
    </svg>
    {hovered&&<div className="cvd-chart-tooltip" style={{left:Math.max(0,Math.min(100,x/10))+'%',transform:x<180?'translateX(0)':x>820?'translateX(-100%)':'translateX(-50%)'}} role="status"><strong>{new Date(hovered.day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Tbilisi'})}</strong><span>{title}: <b>{hoverValue==null?'Not tracked':fmt(hoverValue)}</b></span><small>Registered: {fmt(hovered.total)} · New: {fmt(hovered.new)}</small></div>}
    </div><div className="cvd-axis"><span>{dayLabel(days[0]?.day??'')}</span><span>{dayLabel(days.at(-1)?.day??'')}</span></div></>}
  </section>;
}
export default function DevDashboard() {
  const account=useAccount();
  if(account.status==='idle'||account.status==='loading') return <main className="cvd-shell"><p>Loading…</p></main>;
  if(account.status!=='signedIn'||!account.userId) return <main className="cvd-shell"><h1>404</h1><p>Not found.</p></main>;
  // Each owner session has a separate dashboard instance, so no snapshot survives account changes.
  return <OwnerDashboard key={account.userId}/>;
}

function OwnerDashboard() {
  const [state,setState]=useState<{data:Data|null;error:string|null}|null>(null);
  const [refresh,setRefresh]=useState(0);
  const [range,setRange]=useState(30);
  useEffect(()=>{
    let cancelled=false;
    void (async()=>{
      try {
        const c=await supa();
        // Authenticated RPC independently checks the owner allowlist and current role in Postgres.
        const {data,error}=await c.rpc('cv_dev_dashboard');
        if(cancelled)return;
        if(error){setState({data:null,error:error.code==='42501'?'Not found.':'Dashboard unavailable.'});return;}
        if(!data||typeof data.registered!=='number'||!Array.isArray(data.series))throw new Error('Invalid dashboard response');
        setState({data:data as Data,error:null});
      } catch {if(!cancelled)setState({data:null,error:'Dashboard unavailable.'});}
    })();
    return()=>{cancelled=true;};
  },[refresh]);
  if(!state) return <main className="cvd-shell"><p>Loading…</p></main>;
  if(!state.data) return <main className="cvd-shell"><h1>{state.error==='Dashboard unavailable.'?'Unavailable':'404'}</h1><p>{state.error??'Not found.'}</p></main>;
  const d=state.data;
  const days=d.series.slice(-range);
  const insights=activityInsights(d.series,range,d.trackingStarted,d.active7,d.returningToday,d.activeToday);
  const signupChange=insights.signupChange!=null?signedPercent.format(insights.signupChange)
    :insights.signupDelta!=null?`${signedCount.format(insights.signupDelta)} accounts`:null;
  const modes=playtimeMix(d.modes);
  const records:[string,RecordValue][]=[['Court Score',d.scoreRecord],['Playtime (hours)',d.hoursRecord],['Hunt wins',d.huntRecord],['82–0 titles',d.perfectRecord],['Created player legacy',d.legacyRecord]];
  return <main className="cvd-shell"><DevConsole>{showLivePlayers=><>
    <header className="cvd-header cvd-hero">
      <div><h1>Community overview</h1><p>Updated {dateTime.format(new Date(d.asOf))} · Tbilisi time</p></div>
      <button className="cvd-refresh" onClick={()=>{setState(null);setRefresh(n=>n+1);}}>Refresh data</button>
    </header>
    <div className="cvd-grid cvd-headline">
      <Tile label="Registered accounts" value={d.registered} detail={`+${fmt(d.newToday)} today`} accent="violet"/>
      <Tile label="Signed-in visitors today" value={d.activeToday} detail={`${fmt(d.returningToday)} returning`} accent="mint"/>
      <Tile label="Active accounts · 7 days" value={insights.fullWeek?d.active7:null} detail={insights.fullWeek?'Distinct signed-in visitors':'Collecting a full week'} accent="blue"/>
      <Tile label="Tracked playtime" value={d.hours==null?null:`${fmt(d.hours)} h`} detail="Lifetime synced playtime" accent="warm"/>
    </div>

    <section className="cvd-block" aria-labelledby="cvd-growth-title">
      <div className="cvd-sectionhead"><h2 id="cvd-growth-title">Growth & activity</h2>
        <div className="cvd-range" role="group" aria-label="Date range">{[7,30,90].map(n=><button key={n} aria-pressed={range===n} onClick={()=>setRange(n)}>{n} days</button>)}</div>
      </div>
      <div className="cvd-grid cvd-insights">
        <Tile label="Weekly signup change" value={signupChange}
          detail={insights.recentSignups==null?'Needs 14 complete days':`${fmt(insights.recentSignups)} vs ${fmt(insights.previousSignups)} · complete weeks`}/>
        <Tile label="Average daily visitors" value={insights.averageDailyVisitors} detail={`${insights.trackedDays} of ${insights.completedDays} complete days tracked`}/>
        <Tile label="Returning share today" value={asPercent(insights.returningShare)} detail="Visitors who registered before today"/>
        <Tile label="Visits per weekly visitor" value={insights.visitsPerWeeklyVisitor} detail="Signed-in visit-days per distinct visitor"/>
      </div>
      <div className="cvd-charts">
        <Graph key={range+"-total"} days={days} field="total" title="Registered accounts"/>
        <Graph key={range+"-new"} days={days} field="new" title="Daily registrations"/>
        <Graph key={range+"-active"} days={days} field="active" title="Daily signed-in visitors"/>
      </div>
    </section>

    <LivePlayers compact onViewAll={showLivePlayers}/>

    <div className="cvd-split">
      <section className="cvd-panel cvd-mode-mix">
        <div className="cvd-sectionhead"><h2>Playtime by area</h2><small>Share of tracked area hours</small></div>
        {modes.length ? <ul>{modes.map(m=><li key={m.mode}>
          <div className="cvd-mode-label"><span>{Object.hasOwn(AREA_LABEL,m.mode)?AREA_LABEL[m.mode as KnownPlayArea]:m.mode.replace(/[-_]/g,' ')}</span><small>{fmt(m.hours)} h <b>{asPercent(m.share)}</b></small></div>
          <div className="cvd-meter" aria-hidden="true"><i style={{width:`${m.share*100}%`}}/></div>
        </li>)}</ul> : <p>Playtime by area is unavailable.</p>}
      </section>
      <section className="cvd-panel"><h2>Community records</h2>{records.map(([label,r])=><div className="cvd-line" key={label}><span>{label}</span><span>{r?.name??'—'}</span><strong>{fmt(r?.value)}</strong></div>)}</section>
    </div>

    <details className="cvd-panel cvd-more">
      <summary>Account & game totals</summary>
      <div className="cvd-grid">
        <Tile label="New accounts · 7 days" value={d.new7}/>
        <Tile label="New accounts · 30 days" value={d.new30}/>
        <Tile label="Active accounts · 30 days" value={insights.fullMonth?d.active30:null}/>
        <Tile label="Last sign-in today" value={d.signedInToday}/>
        <Tile label="Cloud syncs today" value={d.syncedToday}/>
        <Tile label="Ranked profiles" value={d.rankedPlayers}/>
        <Tile label="Titles (synced)" value={d.titles}/>
        <Tile label="Seasons (synced)" value={d.seasons}/>
        <Tile label="Created player records" value={d.createdPlayers}/>
        <Tile label="Registration record" value={d.peakRegistrations?.count??null} detail={d.peakRegistrations?.day}/>
        <Tile label="Daily visit record" value={d.peakVisits?.count??null} detail={d.peakVisits?.day}/>
      </div>
    </details>
    <div className="cvd-split">
      <section className="cvd-panel"><h2>Recent registrations</h2>{d.recent.map((r,i)=><div className="cvd-line" key={i}><span>{r.username}</span><span>{dayLabel(r.joined)}</span></div>)}</section>
      <section className="cvd-panel"><h2>Top 100 · Court Score</h2><div className="cvd-tablewrap"><table><thead><tr><th>Rank</th><th>GM</th><th>Level</th><th>Score</th></tr></thead><tbody>{d.leaderboard.map(r=><tr key={r.rank}><td>{r.rank}</td><td>{r.username}</td><td>{fmt(r.level)}</td><td>{fmt(r.xp)}</td></tr>)}</tbody></table></div></section>
    </div>
    <p className="cvd-note">Account history is reconstructed from existing accounts. {d.trackingStarted? `Activity tracking began ${dayLabel(d.trackingStarted)}. `:''}Today is partial. Visit stats count signed-in players. They exclude guests, owners, banned accounts and privacy opt-outs.</p>
  </>}</DevConsole></main>;
}
