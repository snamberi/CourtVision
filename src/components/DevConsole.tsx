import { useEffect, useState, type ReactNode } from 'react';
import { LivePlayers } from './DevLivePlayers';
import { getAccount, supa } from '../cloud/account';
import { publishGiveaway, sendOwnerGift } from '../cloud/social';
import { setOwnerLuck, setOwnerSpinBonus } from '../profile/ownerLuck';
import { usernameProblem } from '../lib/names';
import { RELICS } from '../relics/relics';
import { SHOP_COSMETICS, SECRET_COSMETICS } from '../relics/shopCosmetics';
import { calculatedBreakdown, type DevMetric } from '../analytics/devDashboardMetrics';
import { BalancePresets, GiveawayDashboard, ModeProgressDashboard, OperationalDashboard, ReleaseWorkspace } from './DevExpansion';
import { CommunityDesk } from './devCommunity/CommunityDesk';
import { DeveloperBoostTools, DeveloperTitleEditor, PendingGiftCleanup } from './DevRewardsTools';

type Value = number|string|null;
type Metric = DevMetric;
type Career = {name:string;gm:string;legacy:number;seasons:number;titles:number;mvps:number;all_stars:number;ppg:number;rpg:number;apg:number;points:number};
type Player = {id:string;username:string|null;level:number;xp:number;banned:boolean;role:string|null;created_at:string;last_seen:string|null;play_seconds:number|null;titles:number|null;wins:number|null;seasons:number|null;careers:number|null;hunt_wins:number|null;perfect_titles:number|null};
type Gift = {sender:string;recipient:string;coins:number;gems:number;spins:number;lucky:number;items:string[];cosmetics:string[];claimed:boolean;created_at:string};
type Audit = {gm:string;action:string;reason:string;before_value:unknown;after_value:unknown;created_at:string};
type Details = {community:Metric[];simulation:Metric[];modes:Metric[];social:Metric[];careers:Career[];careerRecords:({label:string;name:string;gm:string;value:Value}|null)[];giftHistory:Gift[];audit:Audit[];inventory:{table_name:string;columns:number}[]};
const navigation = [
  { label: 'Analytics', tabs: ['Overview','Live players','Community','Simulation','Game modes','In-game records','Social & economy'] },
  { label: 'Manage', tabs: ['Players','Gifts','Release workspace','Database','Luck override','Audit log'] },
  { label: 'Player input', tabs: ['Community Desk'] },
] as const;
type Tab=typeof navigation[number]['tabs'][number];
const num=(v:Value|undefined)=>v==null||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:2});
const stamp=(s:string|null)=>s?new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Tbilisi'}):'—';
const itemOptions=RELICS.map(r=>({id:r.id,name:r.name+' · '+r.rarity}));
const cosmeticOptions=[...SHOP_COSMETICS,...SECRET_COSMETICS].map(c=>({id:c.key,name:c.name+' · '+c.kind}));
function Metrics({items}:{items:Metric[]}){return <div className="cvd-grid cvd-metrics">{items.map(m=><div className="cvd-tile" key={m.label}><span>{m.label}</span><strong>{num(m.value)}{m.value!=null?m.suffix:undefined}</strong>{m.detail&&<small>{m.detail}</small>}</div>)}</div>}
function DataTable({headers,rows}:{headers:string[];rows:ReactNode[][]}){return <div className="cvd-tablewrap"><table><thead><tr>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.length?rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>):<tr><td colSpan={headers.length}>No records.</td></tr>}</tbody></table></div>}
function PlayerTools({giftMode,changed}:{giftMode:boolean;changed:()=>void}){
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(0),[rows,setRows]=useState<Player[]>([]),[total,setTotal]=useState(0),[selected,setSelected]=useState<Player|null>(null);
 const [eligible,setEligible]=useState<number|null>(null);
 useEffect(() => {
   if (!giftMode) return;
   let live = true;
   void import('../cloud/devExpansion').then(m => m.loadGiveaways()).then(data => {
     if (live) setEligible(data.eligible);
   }, () => {});
   return () => { live = false; };
 }, [giftMode]);
 const [loading,setLoading]=useState(true),[revision,setRevision]=useState(0),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[name,setName]=useState(''),[reason,setReason]=useState('');
 const [amounts,setAmounts]=useState({coins:'0',gems:'0',spins:'0',lucky:'0'}),[message,setMessage]=useState(''),[items,setItems]=useState<string[]>([]),[cosmetics,setCosmetics]=useState<string[]>([]),[item,setItem]=useState(''),[cosmetic,setCosmetic]=useState('');
 const [giveaway,setGiveaway]=useState(false),[title,setTitle]=useState('');
 useEffect(()=>{let live=true;setLoading(true);void(async()=>{try{const c=await supa();const {data,error}=await c.rpc('cv_dev_players',{q:query,page_no:page});if(!live)return;if(error)throw error;setRows(data.rows as Player[]);setTotal(data.total);setSelected(old=>old?(data.rows as Player[]).find(p=>p.id===old.id)??old:null);}catch{if(live){setRows([]);setTotal(0);setStatus('Player directory unavailable.');}}finally{if(live)setLoading(false);}})();return()=>{live=false}},[query,page,revision]);
 function choose(p:Player){setSelected(p);setName(p.username??'');setReason('');setStatus('');setAmounts({coins:'0',gems:'0',spins:'0',lucky:'0'});setItems([]);setCosmetics([]);setMessage('');setItem('');setCosmetic('');}
 async function edit(operation:'rename'|'ban'|'unban'){
  if(!selected||selected.role==='owner'||busy)return;
  if(reason.trim().length<3){setStatus('Enter a reason (at least 3 characters).');return;}
  if(operation==='rename'){const problem=usernameProblem(name);if(problem){setStatus(problem);return;}}
  if(!window.confirm(operation+' '+(selected.username??'this account')+'? This change is audited.'))return;
  setBusy(true);setStatus('');
  try{const c=await supa();const {error}=await c.rpc('cv_dev_edit_player',{target_id:selected.id,operation,new_name:operation==='rename'?name.trim():null,reason_text:reason.trim()});if(error)throw error;setStatus('Saved.');setSelected({...selected,...(operation==='rename'?{username:name.trim()}:{banned:operation==='ban'})});setRevision(n=>n+1);changed();}catch(e){setStatus('Change rejected: '+(typeof e==='object'&&e&&'message'in e?String(e.message):'Unknown error'));}finally{setBusy(false);}
 }
 async function send(){
  if(busy||(!giveaway&&(!selected||selected.role==='owner'||selected.banned)))return;
  const values={coins:Number(amounts.coins),gems:Number(amounts.gems),spins:Number(amounts.spins),lucky:Number(amounts.lucky)};
  const caps={coins:10000000,gems:100000,spins:10000,lucky:10000};
  if((Object.keys(values) as (keyof typeof values)[]).some(k=>!Number.isSafeInteger(values[k])||values[k]<0||values[k]>caps[k])){setStatus('Invalid amounts.');return;}
  if(!Object.values(values).some(Boolean)&&!items.length&&!cosmetics.length){setStatus('Add at least one reward.');return;}
  const giveawayTitle=title.trim();
  if(giveaway&&(giveawayTitle.length<3||giveawayTitle.length>60)){setStatus('Enter a giveaway title between 3 and 60 characters.');return;}
  if(giveaway&&message.trim().length>237){setStatus('Keep the giveaway message to 237 characters.');return;}
  const summary=`${num(values.coins)} coins · ${num(values.gems)} gems · ${num(values.spins)} spins · ${num(values.lucky)} Lucky Spins · ${items.length} relics · ${cosmetics.length} cosmetics`;
  const question=giveaway
    ? `Publish “${giveawayTitle}” to every currently registered account? Each receives ${summary}. This sends immediately.`
    : `Send a gift to ${selected?.username??'unnamed GM'}? ${summary}. This sends immediately.`;
  if(!window.confirm(question))return;
  const reward={...values,items,cosmetics,message:message.trim()};
  setBusy(true);setStatus('');
  try{
   if(giveaway){
    const result=await publishGiveaway({...reward,title:giveawayTitle});
    setStatus(result.alreadyPublished
      ? `“${giveawayTitle}” was already sent to ${num(result.recipients)} accounts.`
      : `“${giveawayTitle}” sent to ${num(result.recipients)} accounts. Players can claim it in their Gifts inbox.`);
   }else if(selected){
    await sendOwnerGift({...reward,to:selected.id});
    setStatus('Gift sent. The recipient can claim it in-game.');
   }
   setAmounts({coins:'0',gems:'0',spins:'0',lucky:'0'});setItems([]);setCosmetics([]);setMessage('');setTitle('');changed();
  }catch(e){setStatus(e instanceof Error?e.message:'Gift failed.');}finally{setBusy(false);}
 }
 const selectable=!!selected&&selected.role!=='owner';
 return <div className="cvd-tools">
  <section className="cvd-panel">
   <h2>{giftMode?'Gift audience':'Player directory'}</h2>
   {giftMode&&<div className="cvd-formrow" role="group" aria-label="Gift audience">
    <button className={!giveaway?'cvd-primary':undefined} disabled={busy} aria-pressed={!giveaway} onClick={()=>{setGiveaway(false);setStatus('')}}>One player</button>
    <button className={giveaway?'cvd-primary':undefined} disabled={busy} aria-pressed={giveaway} onClick={()=>{setGiveaway(true);setStatus('')}}>All registered players</button>
   </div>}
   {giveaway?<p>Everyone with a registered account when you publish gets one claim in their Gifts inbox. Offline players can claim it after signing in.</p>:<>
    <form className="cvd-formrow" onSubmit={e=>{e.preventDefault();setQuery(search.trim());setPage(0);setSelected(null);}}>
     <input aria-label="Search username" placeholder="Search GM name" value={search} onChange={e=>setSearch(e.target.value)}/><button type="submit">Search</button>
    </form>
    <p>{loading?'Loading…':num(total)+' matching profiles'}</p>
    <div className="cvd-tablewrap"><table><thead><tr><th>GM</th><th>Level</th><th>Court Score</th><th>Status</th><th></th></tr></thead>
     <tbody>{rows.map(p=><tr key={p.id} className={selected?.id===p.id?'cvd-selected':''}><td>{p.username??'Unnamed GM'}</td>
      <td>{num(p.level)}</td><td>{num(p.xp)}</td><td>{p.role==='owner'?'Owner':p.banned?'Banned':'Player'}</td>
      <td><button disabled={busy} onClick={()=>choose(p)}>Select</button></td></tr>)}</tbody>
    </table></div>
    <div className="cvd-formrow"><button disabled={page===0||loading||busy} onClick={()=>setPage(p=>p-1)}>Previous</button>
     <span>Page {page+1} of {Math.max(1,Math.ceil(total/100))}</span>
     <button disabled={(page+1)*100>=total||loading||busy} onClick={()=>setPage(p=>p+1)}>Next</button>
    </div>
   </>}
  </section>
  <section className="cvd-panel">
   <h2>{giveaway?'New giveaway':selected?.username??(selected?'Unnamed GM':'Select a player')}</h2>
   {!giveaway&&selected&&<>
    <p>Joined {stamp(selected.created_at)} · Last seen {stamp(selected.last_seen)}</p>
    <Metrics items={[['Level',selected.level],['Court Score',selected.xp],['Playtime (h)',selected.play_seconds==null?null:selected.play_seconds/3600],['Titles',selected.titles],['Wins',selected.wins],['Seasons',selected.seasons],['Careers',selected.careers],['Hunt wins',selected.hunt_wins],['Perfect titles',selected.perfect_titles]].map(([label,value])=>({label:String(label),value:value as Value,detail:''}))}/>
   </>}
   {giftMode&&(giveaway||selected)&&<fieldset disabled={busy||(!giveaway&&(!selectable||!!selected?.banned))}>
    <legend>{giveaway?'Reward per account':'Reward'}</legend>
    {giveaway && <p className="cvd-note">{eligible == null ? 'Checking eligible accounts…' : `${eligible.toLocaleString()} registered accounts eligible right now.`}</p>}
    {giveaway&&<label>Giveaway title<input minLength={3} maxLength={60} value={title} onChange={e=>setTitle(e.target.value)}/></label>}
    <div className="cvd-fields">{(Object.keys(amounts) as (keyof typeof amounts)[]).map(k=><label key={k}>
     {{coins:'Coins',gems:'Gems',spins:'Spins',lucky:'Lucky Spins'}[k]}
     <input type="number" min="0" step="1" max={k==='coins'?10000000:k==='gems'?100000:10000} value={amounts[k]} onChange={e=>setAmounts(a=>({...a,[k]:e.target.value}))}/>
    </label>)}</div>
    <label>Relics<select value={item} onChange={e=>setItem(e.target.value)}><option value="">Choose relic</option>
     {itemOptions.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
    </select></label>
    <button disabled={!item||items.includes(item)||items.length>=20} onClick={()=>{setItems(a=>[...a,item]);setItem('')}}>Add relic</button>
    <div className="cvd-chips">{items.map(id=><button key={id} onClick={()=>setItems(a=>a.filter(x=>x!==id))}>{itemOptions.find(o=>o.id===id)?.name??id} ×</button>)}</div>
    <label>Cosmetics<select value={cosmetic} onChange={e=>setCosmetic(e.target.value)}><option value="">Choose cosmetic</option>
     {cosmeticOptions.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
    </select></label>
    <button disabled={!cosmetic||cosmetics.includes(cosmetic)||cosmetics.length>=20} onClick={()=>{setCosmetics(a=>[...a,cosmetic]);setCosmetic('')}}>Add cosmetic</button>
    <div className="cvd-chips">{cosmetics.map(id=><button key={id} onClick={()=>setCosmetics(a=>a.filter(x=>x!==id))}>{cosmeticOptions.find(o=>o.id===id)?.name??id} ×</button>)}</div>
    <label>Gift message<textarea maxLength={giveaway?237:300} value={message} onChange={e=>setMessage(e.target.value)}/></label>
    <button className="cvd-primary" onClick={()=>void send()}>{busy?'Sending…':giveaway?'Review & publish giveaway':'Review & send gift'}</button>
   </fieldset>}
   {!giftMode&&selected&&!selected.banned&&<DeveloperTitleEditor key={selected.id} player={selected} />}
   {!giftMode&&selected&&<fieldset disabled={!selectable||busy}>
    <legend>Moderation</legend>
    <label>New username<input maxLength={18} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Reason (required)<textarea maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <div className="cvd-formrow"><button onClick={()=>void edit('rename')}>Rename</button>
     <button className="cvd-danger" onClick={()=>void edit(selected.banned?'unban':'ban')}>{selected.banned?'Unban':'Ban from leaderboard'}</button></div>
    <p>Only name and leaderboard moderation status can be edited. Scores, entitlements and authentication are protected.</p>
   </fieldset>}
   <p role="status" aria-live="polite">{status}</p>
  </section>
 </div>;
}
function LuckTools(){
 const [value,setValue]=useState('100000'),[current,setCurrent]=useState<number|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 useEffect(()=>{let live=true;void(async()=>{try{const c=await supa();const {data,error}=await c.rpc('cv_dev_get_luck');if(!live)return;if(error)throw error;const v=data==null?null:Number(data);setCurrent(v);if(v!=null)setValue(String(v));setReady(true);}catch{if(live)setStatus('Could not load owner setting.');}})();return()=>{live=false};},[]);
 async function save(reset=false){
  if(!ready||busy)return;
  const n=reset?null:Number(value);
  if(!reset&&(!value.trim()||n==null||!Number.isFinite(n)||n<0||n>100000000)){setStatus('Enter a percentage from 0 to 100,000,000.');return;}
  const ownerId=getAccount().userId;if(!ownerId)return;
  setBusy(true);setStatus('');
  try{const c=await supa();const {data,error}=await c.rpc('cv_dev_set_luck',{luck_percent:n});if(error)throw error;if(getAccount().userId!==ownerId)return;const v=data==null?null:Number(data);setCurrent(v);setOwnerLuck(v);setStatus(v==null?'Normal relic luck restored.':'Owner luck saved. Start a new solo run to use the new setting.');}catch(e){setStatus(typeof e==='object'&&e&&'message'in e?String(e.message):'Save failed.');}finally{setBusy(false);}
 }
 return <section className="cvd-panel"><h2>Personal luck override</h2><p>Only your owner account. Overrides total relic luck for modes that use it; includes the Career Cursed Dice reroll; shared-seed fairness rules and fixed relic-draw odds remain unchanged.</p><div className="cvd-tile"><span>Current override</span><strong>{!ready?'Loading…':current==null?'Normal':num(current)+'%'}</strong></div><fieldset disabled={!ready||busy}><legend>Test luck percentage</legend><label>Luck (%)<input type="number" min="0" max="100000000" step="0.01" value={value} onChange={e=>setValue(e.target.value)}/></label><div className="cvd-chips">{[100,10000,100000,1000000,10000000,100000000].map(n=><button key={n} onClick={()=>setValue(String(n))}>{num(n)}%</button>)}</div><div className="cvd-formrow"><button className="cvd-primary" onClick={()=>void save()}>Save override</button><button onClick={()=>void save(true)}>Reset to normal</button></div></fieldset><p role="status">{status}</p></section>;
}

function SpinBonusTools(){
 const [value,setValue]=useState('10'),[current,setCurrent]=useState<number|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 useEffect(()=>{let live=true;void(async()=>{try{const c=await supa();const {data,error}=await c.rpc('cv_dev_get_spin_bonus');if(!live)return;if(error||data==null)throw error??new Error('No setting');const n=Number(data);setValue(String(n));setCurrent(n);}catch{if(live)setStatus('Could not load spin bonus.');}})();return()=>{live=false};},[]);
 async function save(n:number){
  if(current==null||busy||!Number.isInteger(n)||n<0||n>100){setStatus('Enter a whole number from 0 to 100.');return;}
  const ownerId=getAccount().userId;if(!ownerId)return;setBusy(true);setStatus('');
  try{const c=await supa();const {data,error}=await c.rpc('cv_dev_set_spin_bonus',{spin_bonus:n});if(error)throw error;if(getAccount().userId!==ownerId)return;setCurrent(Number(data));setValue(String(data));setOwnerSpinBonus(Number(data));setStatus('Saved. Start a new solo run to use the new bonus.');}catch(e){setStatus(typeof e==='object'&&e&&'message'in e?String(e.message):'Save failed.');}finally{setBusy(false);}
 }
 return <section className="cvd-panel"><h2>Spun-player OVR bonus</h2><p>Boosts your own solo Hunt, 82–0 and Survival players and Career wheel categories, not opponents. Ratings are capped at 125; competitive shared-seed runs stay unchanged.</p><div className="cvd-tile"><span>Current bonus</span><strong>{current==null?'Loading…':'+'+current+' OVR'}</strong></div><fieldset disabled={current==null||busy}><legend>Owner spin bonus</legend><label>Extra rating points<input type="number" min="0" max="100" step="1" value={value} onChange={e=>setValue(e.target.value)}/></label><div className="cvd-chips">{[0,10,25,50,100].map(n=><button key={n} onClick={()=>setValue(String(n))}>+{n}</button>)}</div><div className="cvd-formrow"><button className="cvd-primary" onClick={()=>void save(value.trim()?Number(value):NaN)}>Save bonus</button><button onClick={()=>void save(0)}>Disable bonus</button></div></fieldset><p role="status">{status}</p></section>;
}

export function DevConsole({children}:{children:(showLivePlayers:()=>void)=>ReactNode}){
 const [tab,setTab]=useState<Tab>('Overview'),[details,setDetails]=useState<Details|null>(null),[revision,setRevision]=useState(0),[error,setError]=useState('');
 const [filter,setFilter]=useState('');
 useEffect(()=>{let live=true;void(async()=>{try{const c=await supa();const {data,error}=await c.rpc('cv_dev_console_details');if(!live)return;if(error)throw error;setDetails(data as Details);setError('');}catch{if(live){setDetails(null);setError('Expanded statistics unavailable. Refresh to retry.');}}})();return()=>{live=false};},[revision]);
 const refresh=()=>setRevision(n=>n+1);
 const metrics=tab==='Community'?details?.community:tab==='Simulation'?details?.simulation:tab==='Game modes'?details?.modes:tab==='Social & economy'?details?.social:undefined;
 const selectTab=(next:Tab)=>{setTab(next);setFilter('');if(next!==tab)window.scrollTo(0,0);};
 const display=(list:Metric[])=>list.filter(m=>m.label.toLowerCase().includes(filter.trim().toLowerCase()));
 const calculated=metrics ? display(calculatedBreakdown(tab,metrics)) : [];
 const visibleMetrics=metrics ? display(metrics) : [];
 return <div className="cvd-console"><aside className="cvd-sidebar">
   <div className="cvd-sidebar-brand"><span>CourtVision</span><h2>Dev Panel</h2></div>
   <nav aria-label="Developer categories">{navigation.map(group=><div key={group.label} className="cvd-nav-group">
     <span>{group.label}</span>
     {group.tabs.map(t=><button key={t} aria-current={tab===t?'page':undefined} onClick={()=>selectTab(t)}>{t}</button>)}
   </div>)}</nav>
 </aside><div className="cvd-content">
 {tab==='Overview'?children(()=>selectTab('Live players')):<><header className="cvd-header cvd-hero"><h1>{tab}</h1><button className="cvd-refresh" onClick={refresh}>Refresh data</button></header>
 {error&&<p role="alert">{error}</p>}
 {metrics&&<><input className="cvd-search" aria-label="Filter statistics" placeholder="Filter statistics…" value={filter} onChange={e=>setFilter(e.target.value)}/>
 {calculated.length>0&&<section className="cvd-block"><h2>Calculated rates</h2><Metrics items={calculated}/></section>}
 {visibleMetrics.length>0&&<Metrics items={visibleMetrics}/>}
 {!calculated.length&&!visibleMetrics.length&&<p role="status">No statistics match the filter.</p>}
 <p className="cvd-note">Missing values are shown as —. Profile totals and career records exclude owner/banned accounts; operational table counts may include all stored rows. Synced figures are not a census of offline games.</p></>}
 {tab==='Simulation'&&<p className="cvd-note">Career averages are unweighted across stored career records; PvP averages use recorded score pairs. These are not league-wide engine benchmarks. Local franchise possession data, shooting percentages and pace are not uploaded.</p>}
 {tab==='In-game records'&&details&&<><section className="cvd-panel"><h2>Career record holders</h2><DataTable headers={['Record','Player','GM','Value']} rows={details.careerRecords.filter(r=>r!==null).map(r=>[r.label,r.name,r.gm,num(r.value)])}/></section><section className="cvd-panel"><h2>Top 100 stored careers by legacy</h2><DataTable headers={['Player','GM','Legacy','Seasons','Titles','MVP','AS','PPG','RPG','APG','Points']} rows={details.careers.map(r=>[r.name,r.gm,num(r.legacy),num(r.seasons),num(r.titles),num(r.mvps),num(r.all_stars),num(r.ppg),num(r.rpg),num(r.apg),num(r.points)])}/></section></>}
 {tab==='Live players'&&<LivePlayers/>}
 {tab==='Game modes'&&<><ModeProgressDashboard revision={revision}/><OperationalDashboard revision={revision}/><BalancePresets/></>}
 {tab==='Release workspace'&&<ReleaseWorkspace/>}
 {tab==='Community Desk'&&<CommunityDesk refresh={revision} openTool={selectTab}/>}
 {tab==='Luck override'&&<><DeveloperBoostTools changed={refresh}/><LuckTools/><SpinBonusTools/></>}
 {(tab==='Players'||tab==='Gifts')&&<PlayerTools key={tab} giftMode={tab==='Gifts'} changed={refresh}/>}
 {tab==='Gifts'&&<PendingGiftCleanup changed={refresh}/>}
 {tab==='Gifts'&&<GiveawayDashboard revision={revision}/>}
 {tab==='Gifts'&&details&&<section className="cvd-panel"><h2>Recent gift history (up to 100)</h2><DataTable headers={['Sender','Recipient','Coins','Gems','Spins','Lucky','Relics','Cosmetics','Status','Date']} rows={details.giftHistory.map(g=>[g.sender,g.recipient,num(g.coins),num(g.gems),num(g.spins),num(g.lucky),g.items?.join(', ')||'—',g.cosmetics?.join(', ')||'—',g.claimed?'Claimed':'Pending',stamp(g.created_at)])}/></section>}
 {tab==='Database'&&details&&<section className="cvd-panel"><h2>Public schema inventory</h2><p>Metadata only. Private saves, emails, credentials, chat contents and payment data are intentionally excluded.</p><DataTable headers={['Table / view','Columns']} rows={details.inventory.map(r=>[r.table_name,num(r.columns)])}/></section>}
 {tab==='Audit log'&&details&&<section className="cvd-panel"><h2>Recent owner actions</h2><DataTable headers={['GM','Action','Reason','Before','After','Date']} rows={details.audit.map(a=>[a.gm,a.action,a.reason,JSON.stringify(a.before_value),JSON.stringify(a.after_value),stamp(a.created_at)])}/></section>}
 {!details&&!error&&tab!=='Players'&&tab!=='Gifts'&&<p>Loading statistics…</p>}</>}
 </div></div>;
}
