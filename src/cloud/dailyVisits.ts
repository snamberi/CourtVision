import { getAccount, supa, SIGNED_IN_EVENT } from './account';
/** One server-timed heartbeat covers online status, distinct visits and visible-tab playtime. */
export function startDailyVisits() {
  let pending=false;
  let lastHeartbeat=0, heartbeatUser='', generation=0, lastGeneration=-1;
  async function note() {
    const a=getAccount();
    const nav=navigator as Navigator & {globalPrivacyControl?:boolean;msDoNotTrack?:string};
    if(nav.globalPrivacyControl||nav.doNotTrack==='1'||nav.msDoNotTrack==='1'||(window as Window & {doNotTrack?:string}).doNotTrack==='1')return;
    if(document.visibilityState!=='visible'||a.status!=='signedIn'||!a.userId||pending)return;
    const user=a.userId, g=generation, elapsed=Date.now()-lastHeartbeat;
    if(heartbeatUser===user&&lastGeneration===g&&elapsed<40_000)return;
    const continuous=heartbeatUser===user&&lastGeneration===g&&elapsed>=0&&elapsed<=75_000;
    pending=true;
    try{
      const c=await supa();
      if(getAccount().userId!==user||document.visibilityState!=='visible'||generation!==g)return;
      const {error}=await c.rpc('cv_note_engagement',{continuous});
      if(!error&&getAccount().userId===user&&generation===g){
        heartbeatUser=user;lastHeartbeat=Date.now();lastGeneration=g;
      }else{lastGeneration=-1;}
    }catch{lastGeneration=-1;}finally{pending=false;}
  }
  const reset=()=>{generation++;lastGeneration=-1;void note();};
  window.addEventListener(SIGNED_IN_EVENT,reset);
  document.addEventListener('visibilitychange',reset);
  window.addEventListener('pageshow',reset);
  window.setInterval(()=>void note(),45_000);
  void note();
}
