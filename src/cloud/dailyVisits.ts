import { getAccount, supa, SIGNED_IN_EVENT } from './account';
/** Best-effort daily signed-in visits: a single account/day, no device or page details. */
export function startDailyVisits() {
  let last = '';
  let pending = false;
  let presencePending = false;
  let lastHeartbeat = 0;
  let heartbeatUser = '';
  async function note() {
    const a=getAccount();
    const nav=navigator as Navigator & {globalPrivacyControl?:boolean;msDoNotTrack?:string};
    if(nav.globalPrivacyControl||nav.doNotTrack==='1'||nav.msDoNotTrack==='1'||(window as Window & {doNotTrack?:string}).doNotTrack==='1')return;
    if(document.visibilityState!=='visible'||a.status!=='signedIn'||!a.userId)return;
    const user=a.userId;
    if (!presencePending && (heartbeatUser!==user || Date.now()-lastHeartbeat>=40_000)) {
      presencePending=true;
      void (async()=>{try{const c=await supa();if(getAccount().userId!==user)return;const {error}=await c.rpc('cv_note_presence');if(!error&&getAccount().userId===user){heartbeatUser=user;lastHeartbeat=Date.now();}}catch{/* best effort */}finally{presencePending=false;}})();
    }
    if(pending)return;
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tbilisi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const key=a.userId+':'+day;
    if(last===key)return;
    pending=true;
    try{const c=await supa();const {error}=await c.rpc('cv_note_daily_visit');if(!error)last=key;}catch{/* Offline or older schema: never block the game. */}finally{pending=false;}
  }
  window.addEventListener(SIGNED_IN_EVENT,()=>void note());
  document.addEventListener('visibilitychange',()=>void note());
  window.addEventListener('pageshow',()=>void note());
  window.setInterval(()=>void note(),45_000);
  void note();
}
