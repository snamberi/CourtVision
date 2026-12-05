import { useEffect, useState } from 'react';
import { supa } from '../cloud/account';

type PresenceRow={id:string;username:string|null;status:'online'|'offline'|'unknown';last_online:string|null;last_account_activity:string|null;activity_source:string|null};
type Snapshot={asOf:string;online:number;offline:number;unknown:number;total:number;rows:PresenceRow[]};
const stamp=(v:string|null)=>v?new Date(v).toLocaleString('en-GB',{timeZone:'Asia/Tbilisi',dateStyle:'medium',timeStyle:'medium'}):'—';
const count = new Intl.NumberFormat('en-US');
function ago(v:string|null,asOf:string){
 if(!v)return 'Not observed';
 const n=Math.max(0,Math.floor((Date.parse(asOf)-Date.parse(v))/1000));
 if(n<60)return n+'s ago';
 if(n<3600)return Math.floor(n/60)+'m ago';
 if(n<86400)return Math.floor(n/3600)+'h ago';
 return Math.floor(n/86400)+'d ago';
}
export function LivePlayers({compact=false,onViewAll}:{compact?:boolean;onViewAll?:()=>void}){
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[onlyOnline,setOnlyOnline]=useState(compact),[page,setPage]=useState(0);
 const [revision,setRevision]=useState(0);
 const [snapshot,setSnapshot]=useState<{key:string;data:Snapshot|null;error:string}|null>(null);
 const key=JSON.stringify([query,page,onlyOnline,revision]);
 const current=snapshot?.key===key?snapshot:null;
 const result=current?.data;
 const error=current?.error;
 useEffect(()=>{
  let live=true,busy=false;
  async function load(){
   if(!live||busy)return;busy=true;
   try{
    const c=await supa();const {data,error}=await c.rpc('cv_dev_presence',{q:query,page_no:page,online_only:onlyOnline});
    if(!live)return;
    if(error||!data||!Array.isArray(data.rows))throw error??new Error('Invalid response');
    setSnapshot({key,data:data as Snapshot,error:''});
   }catch{if(live)setSnapshot({key,data:null,error:'Live presence unavailable. Retrying automatically.'});}
   finally{busy=false;}
  }
  void load();
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load();},15000);
  const wake=()=>{if(document.visibilityState==='visible')void load();};
  document.addEventListener('visibilitychange',wake);
  return()=>{live=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',wake);};
 },[query,page,onlyOnline,key]);
 const rows=compact?result?.rows.slice(0,4):result?.rows;
 return <section className={`cvd-panel cvd-presence${compact?' cvd-presence-compact':''}`}><div className="cvd-sectionhead"><h2>Live players</h2>
 {compact?<button onClick={onViewAll}>View live players</button>:<button onClick={()=>setRevision(n=>n+1)}>Refresh</button>}</div>
 <div className="cvd-grid cvd-presence-counts">
 {([{label:'Online now',value:result?.online,kind:'online'},{label:'Offline',value:result?.offline,kind:'offline'},{label:'No heartbeat yet',value:result?.unknown,kind:'unknown'}]).map(x=><div className="cvd-tile" key={x.label}><span><i className={'cvd-status-dot '+x.kind}/>{x.label}</span><strong>{x.value==null?'—':count.format(x.value)}</strong></div>)}
 </div>
 <p className="cvd-note">{compact?'Refreshes every 15 seconds while this tab is visible.':'Online means a visible signed-in game heartbeat within 120 seconds. Refreshes every 15 seconds while this tab is visible. Online tracking excludes guests, owners, banned accounts and privacy opt-outs.'}</p>
 {!compact&&<div className="cvd-formrow cvd-presence-controls"><form className="cvd-formrow" onSubmit={e=>{e.preventDefault();setPage(0);setQuery(search.trim());}}><input aria-label="Search player" placeholder="Search GM name" value={search} onChange={e=>setSearch(e.target.value)}/><button type="submit">Search</button></form><button aria-pressed={!onlyOnline} onClick={()=>{setOnlyOnline(false);setPage(0);}}>All players</button><button aria-pressed={onlyOnline} onClick={()=>{setOnlyOnline(true);setPage(0);}}>Online only</button></div>}
 {error?<p role="alert">{error}</p>:!result?<p>Loading presence…</p>:<><div className="cvd-tablewrap"><table><thead><tr><th>GM</th><th>Status</th><th>Last seen online</th>{!compact&&<th>Last account activity</th>}</tr></thead><tbody>{rows?.length?rows.map(p=><tr key={p.id}><td>{p.username??'Unnamed GM'}</td><td><span className={'cvd-status '+p.status}><i className={'cvd-status-dot '+p.status}/>{p.status==='online'?'Online':p.status==='offline'?'Offline':'Unknown'}</span></td><td>{p.last_online?<><span className="cvd-seen-time">{stamp(p.last_online)}</span><small className="cvd-relative">{ago(p.last_online,result.asOf)}</small></>:'Not observed'}</td>{!compact&&<td>{p.last_account_activity?<>{stamp(p.last_account_activity)}<small className="cvd-relative">{p.activity_source} · {ago(p.last_account_activity,result.asOf)}</small></>:'—'}</td>}</tr>):<tr><td colSpan={compact?3:4}>{onlyOnline?'No players currently reporting online.':'No matching players.'}</td></tr>}</tbody></table></div>
 {!compact&&<><div className="cvd-formrow"><button disabled={page===0} onClick={()=>setPage(n=>n-1)}>Previous</button><span>{result.total} matching · Page {page+1} of {Math.max(1,Math.ceil(result.total/100))}</span><button disabled={(page+1)*100>=result.total} onClick={()=>setPage(n=>n+1)}>Next</button></div><p className="cvd-note">Last refreshed {stamp(result.asOf)} (Tbilisi time).</p></>}</>}
 </section>;
}
