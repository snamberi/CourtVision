import { readScreen, usePhone } from '../phone/screen';
import { Segments } from '../phone/Segments';
import { PhoneWatchBar } from '../phone/PhoneWatchBar';
import { rivalText } from '../simulation/engine/rivalCoach';
import { Tip } from './page/Tip';
import { ArenaNightPanel, useArenaNight } from './ArenaNight';
import type { NightKeys } from '../arena/arenaNight';
import './seasonRooms.css';
import { liveRecordChases50 } from '../simulation/replayStories50';
import { OccasionBanner } from './OccasionBanner';
import { HalftimeSpeech } from './HalftimeSpeech';
import { refCrew, type CoachLook } from '../visuals/coachLook';
import { TeamLink, TeamText } from './TeamLink';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { FilmMoment } from '../simulation/filmRoom';
import type { GameResult } from '../simulation/boxscore';
import type { PlayerSeason } from '../simulation/types';
import { hotHand, playbackClock, playbackForEntry } from '../simulation/gamePlayback';
import { advanceCursor, arenaMoment, broadcastClocks, broadcastScore, playProgress, sampleSegment, watchTimeline } from '../visuals/watchTimeline';
import { limitZoom, MAX_ZOOM } from '../visuals/watchCamera';
import { courtBallAt, courtFrame, courtShot, type CourtFrame } from '../simulation/courtMotion';
import { courtProfiles } from '../simulation/courtProfiles';
import { boxAtEvent } from '../visuals/watchBox';
import type { PossessionLogEntry, PossessionPlayback } from '../simulation/boxscore';
import { PixelIcon } from './PixelIcon';
import { Modal } from './Modal';
import { WatchCourt, type CourtCamera, type CourtSprites } from './WatchCourt';
import { detectHighlights, reelFor, formatGameClock, HIGHLIGHT_LABEL, HIGHLIGHT_MIN, type Highlight } from '../simulation/highlights';
import { liveBoxScore } from '../simulation/liveBox';
import { CourtAudio } from '../audio/courtAudio';
import { CoachPanel, HighlightsPanel, LiveBoxPanel, PlayerOfGameCard, ShotSplitsPanel, WinChanceLine, type CoachingProps } from './WatchPanels';
import { shotSplits } from '../simulation/shotSplits';
import { winChanceLine } from '../simulation/winChance';
import { playerOfGame } from '../simulation/playerOfGame';
import { currentRun, lastShotMoment, crunchMoment, crunchStart, momentum } from '../simulation/coachMoments';
import { canRecordReel, startReelRecording, type ReelRecording } from './reelRecorder';
import type { ClipWriter } from '../share/clipGif';
import { track } from '../analytics/track';
import { readWatchQuality, saveWatchQuality, WATCH_QUALITIES, type WatchQuality } from '../visuals/watchQuality';

const EMPTY_ROSTER: PlayerSeason[] = [];

const THREES=['corner3','aboveBreak3','pullUp3','catchAndShoot3','stepback'];
/** Broadcast-style call for the current phase. Names come only from the recorded possession. */
function liveCall(frame:CourtFrame,play:PossessionPlayback,entry:PossessionLogEntry):string{
  const shooter=play.shooterId??entry.ballHandlerId,handler=frame.carrier??entry.ballHandlerId,three=THREES.includes(play.shotType??'');
  const ph=frame.phase;
  if(ph.startsWith('Free throw'))return `${shooter} at the line · ${ph.replace('Free throw ','').replace(' of ','/')}`;
  switch(ph){
    case 'Bring it up':return `${handler} brings it up the floor.`;
    case 'Second chance':return `Second chance! ${handler} resets it after the offensive board.`;
    case 'Pick and roll':return `${handler} comes off the ball screen…`;
    case 'Pass':case 'Bounce pass':case 'Swing pass':return frame.passing ? `${frame.passing.from} finds ${frame.passing.to}.` : 'Moving the ball.';
    case 'Drive & gather':return `${shooter} attacks the basket…`;
    case 'Set for the shot':return `${shooter} squares up…`;
    case 'Three-point attempt':return `${shooter} fires ${play.shotType==='corner3'?'from the corner':'from deep'}…`;
    case 'Shot in the air':return `${shooter} lets it go…`;
    case 'At the rim':return `${shooter} takes flight!`;
    case 'Blocked':return `REJECTED! ${play.blockerId} sends it away.`;
    case 'Basket':return three?`BANG! ${shooter} buries the three.`:`${shooter} scores.`;
    case 'Dunk!':return `${shooter} throws it DOWN!`;
    case 'Off the rim':return `${shooter}'s shot is no good.`;
    case 'Rebound':return entry.debug?.offensiveRebound===true?`${play.rebounderId} crashes the offensive glass!`:`${play.rebounderId} cleans up the glass.`;
    case 'Loose ball':return 'Loose ball on the floor!';
    case 'Steal':case 'Breakaway':return `${play.stealerId} picks it off and he's gone!`;
    case 'Turnover':return `Turnover — ${entry.ballHandlerId} gives it away.`;
    case 'Whistle':return `Whistle! ${shooter} is fouled.`;
    case 'Inbound':return 'Ball inbounded.';
    case 'Outlet':return 'Outlet pass, pushing the other way.';
    case 'Keep possession':return 'Second chance — they keep it.';
    default:return `${frame.carrier??shooter} · ${ph}`;
  }
}
/** Current unanswered scoring run among revealed possessions only (no spoilers). */
function scoringRun(log:PossessionLogEntry[],completed:number):{home:boolean;points:number}|null{
  let home=0,away=0;
  for(let i=completed-1;i>=0;i--){const prev=log[i-1],h=log[i].homeScoreAfter-(prev?.homeScoreAfter??0),a=log[i].awayScoreAfter-(prev?.awayScoreAfter??0);
    if(h>0&&away>0||a>0&&home>0)break;home+=h;away+=a;}
  const points=Math.max(home,away);return points>=7?{home:home>away,points}:null;
}
/** Who has the game's momentum right now: the last dozen possessions, with a timeout wiping the slate. */
function MomentumMeter({value,homeName,awayName}:{value:number;homeName:string;awayName:string}){
  const who=Math.abs(value)<15?'Even':value>0?homeName:awayName,label=Math.abs(value)>=70?'ON FIRE':Math.abs(value)>=35?'ROLLING':Math.abs(value)>=15?'EDGE':'';
  return <div className="watch-momentum" role="meter" aria-label="Momentum" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={value} aria-valuetext={who==='Even'?'Even':`${who}, ${label.toLowerCase()}`}>
    <small>MOMENTUM</small><i className="watch-momentum-bar"><i className={value>0?'home':'away'} style={{width:`${Math.abs(value)/2}%`,[value>0?'right':'left']:'50%'}}/></i>
    <small>{who==='Even'?'EVEN':`${label} · ${who}`}</small></div>;
}
const GameFlow=memo(function GameFlow({log,completed,total,onSeek,homeName,awayName,markers}:{log:PossessionLogEntry[];completed:number;total:number;onSeek:(v:number)=>void;homeName:string;awayName:string;markers:Highlight[]}){
  const shown=log.slice(0,completed),max=Math.max(8,...shown.map(e=>Math.abs(e.homeScoreAfter-e.awayScoreAfter)));
  const x=(i:number)=>(i/Math.max(1,total))*1000,y=(m:number)=>30-m/max*26;
  const d=shown.length?`M0 30${shown.map((e,i)=>`L${x(i+1).toFixed(1)} ${y(e.homeScoreAfter-e.awayScoreAfter).toFixed(1)}`).join('')}`:'';
  const quarters=shown.map((e,i)=>i>0&&e.quarter!==shown[i-1].quarter?i:-1).filter(i=>i>0);
  return <div className="watch-flow"><div className="watch-flow-legend"><span>▲ {homeName}</span><span>GAME FLOW</span><span>▼ {awayName}</span></div>
    <svg viewBox="0 0 1000 60" preserveAspectRatio="none" role="img" aria-label="Score margin so far" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();onSeek(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*total);}}>
      <rect width="1000" height="60" fill="#0b1422"/><path d="M0 30H1000" stroke="#2a3546"/>
      {quarters.map(i=><path key={i} d={`M${x(i)} 0V60`} stroke="#2a3546" strokeDasharray="3 3"/>)}
      {d&&<><path d={`${d}L${x(completed)} 30Z`} fill="#f47b20" opacity=".18"/><path d={d} fill="none" stroke="#f47b20" strokeWidth="2" vectorEffect="non-scaling-stroke"/></>}
      {markers.map(h=><rect key={h.index} className={`flow-marker hl-${h.kind}`} x={x(h.index)-3} y={h.score>=7?1:4} width="6" height={h.score>=7?9:6} fill={h.score>=7?'#ffd166':'#f4f0e6'}><title>{HIGHLIGHT_LABEL[h.kind]}: {h.text}</title></rect>)}
      <path d={`M${x(completed)} 0V60`} stroke="#ffd166" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    </svg></div>;
});

interface Props {
  game: GameResult;
  myTeamId?: string | null;
  onBookmark?: (moment: FilmMoment) => void;
  home: { teamId: string; name: string };
  away: { teamId: string; name: string };
  homeRoster?: PlayerSeason[];
  awayRoster?: PlayerSeason[];
  onBoxScore: () => void;
  /** Start at this possession (e.g. opened from a news highlight). */
  startAt?: number;
  /** Present only while the person is coaching this game live. */
  coaching?: CoachingProps;
  /** Rivalry between the two teams, if any: the crowd is louder and the broadcast says so. */
  rivalry?: { level: string; seriesText?: string } | null;
  /** A big game (playoffs, Game 7, the Cup final): the broadcast and the crowd rise to it. */
  occasion?: import('../simulation/bigGames').Occasion | null;
  crowdFill?: number;
  /** What the court shows beyond the game: the home arena's upgrades, Rivalry Week, strong duos. */
  court?: CourtExtras;
  /** Series reels: play this game's best few moments straight away, then hand back. */
  autoReel?: { maxPlays: number; label: string; onDone: () => void };
  /** The final buzzer has gone, and a moment has passed to take it in. */
  onFinished?: () => void;
}
export interface CourtExtras { /** Your own home game: it can be dressed up (arena/arenaNight.ts). */ night?: NightKeys | null; arena?: Partial<Record<'scoreboard'|'lights'|'crowd'|'mascot',number>>; rivalryWeek?: { hype: number } | null; duos?: Set<string>; coaches?: { home?: CoachLook; away?: CoachLook }; /** An owner's arena (Owner's Box): its name on the scorer's table, skyboxes up top. */ building?: { name: string; suites: number } }
const SOUND_KEY='cv-watch-sound';
const readSound=()=>{try{return localStorage.getItem(SOUND_KEY)==='on';}catch{return false;}};
const writeSound=(on:boolean)=>{try{localStorage.setItem(SOUND_KEY,on?'on':'off');}catch{/* private mode: keep the in-memory choice */}};
type Tab='box'|'coach'|'highlights';
/** Plays that get the big-moment camera, what the arena shouts, and the replay pace. */
const BIG_KINDS=new Set<Highlight['kind']>(['gameWinner','dunk','block','clutchThree','andOne']);
const BIG_CALL:Partial<Record<Highlight['kind'],string>>={gameWinner:'GAME-WINNER!',dunk:'SLAM!',block:'REJECTED!',clutchThree:'BANG!',andOne:'AND ONE!'};
const BIG_HIT_MS=1300,BIG_SLOW=.35;

export function WatchGame({game,home,away,homeRoster=EMPTY_ROSTER,awayRoster=EMPTY_ROSTER,onBoxScore,startAt,coaching,rivalry,occasion,crowdFill,court,autoReel,myTeamId,onBookmark,onFinished}:Props) {
  // The game's officiating crew: the same three for the same game.
  const crew=useMemo(()=>refCrew(game.seed??`${home.teamId}-${away.teamId}`),[game.seed,home.teamId,away.teamId]);
  const occasionBoost=occasion?({game7:.4,final:.32,cupFinal:.28,elimination:.25,playoff:.15,cup:.12} as const)[occasion.stakes]:0;
  const rivalryBoost=Math.min(.45,(rivalry?(rivalry.level==='Bitter rivals'?.3:rivalry.level==='Rivals'?.2:.12):0)+occasionBoost);
  const total=game.possessionLog.length;
  const night=useArenaNight(court?.night);
  const [cursor,setCursor]=useState(()=>startAt!=null?Math.max(0,Math.min(total,startAt)):0);
  const [playing,setPlaying]=useState(()=>!(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion')));
  const [labels,setLabels]=useState(false);
  const [numbers,setNumbers]=useState(true);
  const [clean,setClean]=useState(false);
  const [showFPS,setShowFPS]=useState(false);
  const [volume,setVolume]=useState(()=>{
    try { const n=Number(localStorage.getItem('cv-watch-volume')??55); return Number.isFinite(n)?Math.min(100,Math.max(0,n)):55; }
    catch { return 55; }
  });
  const [statStrip,setStatStrip]=useState(true);
  const [trail,setTrail]=useState(false);
  const [shotChart,setShotChart]=useState(false);
  const [zoom,setZoomState] = useState(() => {
    try { return limitZoom(Number(localStorage.getItem('cv-watch-zoom') || '1')); } catch { return 1; }
  });
  const setZoom = (value: number) => {
    const n = limitZoom(value);
    setZoomState(n);
    try { localStorage.setItem('cv-watch-zoom', String(n)); } catch { /* Session only */ }
  };
  // Respect a returning viewer's choice, including the fixed full-court view.
  const [camera,setCameraState]=useState<CourtCamera>(()=>{try{const v=localStorage.getItem('cv-court-camera');return v==='full'||v==='broadcast'||v==='follow'?v:readScreen()==='wide'?'full':'broadcast';}catch{return 'broadcast';}});
  const setCamera=(c:CourtCamera)=>{setCameraState(c);try{localStorage.setItem('cv-court-camera',c);}catch{/* storage blocked */}};
  const [sprites,setSpritesState]=useState<CourtSprites>(()=>{try{return localStorage.getItem('cv-court-sprites')==='v2'?'v2':'native';}catch{return 'native';}});
  const setSprites=(v:CourtSprites)=>{setSpritesState(v);try{localStorage.setItem('cv-court-sprites',v);}catch{/* storage blocked */}};
  const [screenMessage,setScreenMessage]=useState('');
  const [tab,setTab]=useState<Tab>(coaching?.openCoach?'coach':'box');
  // On a phone one part shows at a time beside or under the court.
  const phone=usePhone(),[phonePart,setPhonePart]=useState<'flow'|'more'|null>(null),[phoneBig,setPhoneBig]=useState(false);
  const [sound,setSound]=useState(false);
  const [soundNote,setSoundNote]=useState<string|null>(()=>readSound()?'Sound was on last time — press Sound to turn it back on.':null);
  const [isRecording,setIsRecording]=useState(false);
  const [reel,setReel]=useState<{plays:Highlight[];pos:number}|null>(null);
  const [shareStatus,setShareStatus]=useState<string|null>(null);
  const [videoStatus,setVideoStatus]=useState<string|null>(null);
  const recording=useRef<ReelRecording|null>(null);
  // Highlight clip (GIF): one possession drawn frame by frame on a hidden stage, then encoded.
  const [clip,setClip]=useState<{h:Highlight;step:number;steps:number;fps:number;vertical?:boolean}|null>(null);
  const [clipOut,setClipOut]=useState<{blob:Blob;url:string;name:string;text:string}|null>(null);
  const [clipStatus,setClipStatus]=useState<string|null>(null);
  const clipWriter=useRef<ClipWriter|null>(null);
  const clipStage=useRef<HTMLDivElement>(null);
  const screen=useRef<HTMLElement>(null);
  const arena=useRef<HTMLDivElement>(null);
  const audio=useRef<CourtAudio|null>(null);
  const [speed,setSpeed]=useState(1);
  const [quality,setQuality]=useState<WatchQuality>(readWatchQuality);
  // Pause on impact, then replay the same recorded play in slow motion.
  const [bigCam,setBigCam]=useState(()=>!(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion')));
  const [bigmo,setBigmo]=useState<{h:Highlight;phase:'hit'|'replay'}|null>(null);
  const bigSeen=useRef(new Set<number>());
  // Slow-motion replay on demand: any possession, played again at the big-moment replay speed.
  const [slowAt,setSlowAt]=useState<number|null>(null);
  const finished=cursor>=total;
  const index=Math.min(Math.floor(cursor),Math.max(0,total-1));
  const segments = useMemo(() => watchTimeline(game.possessionLog), [game]);
  const { progress, elapsed, cutaway } = sampleSegment(segments[index], finished ? 1 : cursor-index);
  const completed=finished?total:index;
  const entry=game.possessionLog[index];
  const [bookmark, setBookmark] = useState<FilmMoment | null>(null);
  const [bookmarkSaved, setBookmarkSaved] = useState(false);
  const regulation=game.regulationPeriods??4;
  const play=useMemo(()=>entry?playbackForEntry(entry):{},[entry]);
  const rosters=useMemo(()=>[...homeRoster,...awayRoster],[homeRoster,awayRoster]);
  const profiles=useMemo(()=>courtProfiles(rosters),[rosters]);
  const frame=useMemo(()=>entry?courtFrame(entry,progress,home.teamId,away.teamId,regulation,game.possessionLog[index-1],profiles):null,[entry,progress,home.teamId,away.teamId,regulation,game,index,profiles]);
  const durations=useMemo(()=>segments.map(s=>s.duration-s.stoppage),[segments]);
  const score=broadcastScore(game,index,frame,finished);
  const hot=useMemo(()=>hotHand(game,completed),[game,completed]);
  const allShots=useMemo(()=>shotChart?game.possessionLog.map(e=>courtShot(e,home.teamId,regulation)):[],[shotChart,game,home.teamId,regulation]);
  const shots=useMemo(()=>shotChart?allShots.slice(0,completed).filter(s=>s!==null):[],[allShots,completed,shotChart]);
  const ghosts=useMemo(()=>trail&&entry?[1,2,3].map(k=>progress-k*.012).filter(v=>v>=0).map(v=>courtBallAt(entry,v,home.teamId,away.teamId,regulation,game.possessionLog[index-1],profiles)):[],[trail,entry,progress,home.teamId,away.teamId,regulation,game,index,profiles]);
  const run=useMemo(()=>scoringRun(game.possessionLog,completed),[game,completed]);
  const mo=useMemo(()=>momentum(game.possessionLog,completed),[game,completed]);
  const { clock, shotClock } = broadcastClocks(game, index, frame, progress, finished || !!cutaway);
  const [teamHighlights,setTeamHighlights]=useState(false);
  const supportedTeam = myTeamId === home.teamId || myTeamId === away.teamId ? myTeamId : coaching?.teamId;
  const highlights=useMemo(()=>detectHighlights(game.possessionLog,regulation).filter(highlight => {
    if (!teamHighlights || !supportedTeam) return true;
    return highlight.kind === 'block' ? highlight.teamId !== supportedTeam : highlight.teamId === supportedTeam;
  }),[game,regulation,teamHighlights,supportedTeam]);
  const periods=useMemo(()=>game.possessionLog.flatMap((entry,index) =>
    index === 0 || entry.quarter !== game.possessionLog[index-1].quarter ? [{period:entry.quarter,index}] : []),[game]);
  const reelPlays=useMemo(()=>reelFor(highlights,i=>durations[i]*.9),[highlights,durations]);
  const markers=useMemo(()=>highlights.filter(h=>h.index<completed&&h.score>=HIGHLIGHT_MIN),[highlights,completed]);
  const bigMoments=useMemo(()=>new Map(highlights.filter(h=>BIG_KINDS.has(h.kind)&&h.score>=HIGHLIGHT_MIN).map(h=>[h.index,h])),[highlights]);
  const bigNow=bigCam && playing && speed <= 2 && !finished && !reel && !bigmo &&
    (frame?.callout?.tone==='make' || frame?.phase==='Blocked') ? bigMoments.get(index) : undefined;
  useEffect(()=>{
    if(!bigNow||bigSeen.current.has(bigNow.index))return;
    bigSeen.current.add(bigNow.index);
    const h=bigNow;
    const a=setTimeout(()=>setBigmo({h,phase:'hit'}),0);
    return()=>clearTimeout(a);
  },[bigNow]);
  // Rewind to the start of the move without replaying the preceding timeout.
  useEffect(()=>{
    if(!playing || bigmo?.phase!=='hit')return;
    const h=bigmo.h;
    const segment=segments[h.index];
    const moveStart=.3+.7*segment.stoppage/segment.duration;
    const t=setTimeout(()=>{setBigmo(m=>m&&m.h===h?{h,phase:'replay'}:m);setCursor(h.index+moveStart);},BIG_HIT_MS);
    return()=>clearTimeout(t);
  },[bigmo,playing,segments]);
  useEffect(()=>{if(bigmo?.phase==='replay'&&(index>bigmo.h.index||finished)){const t=setTimeout(()=>setBigmo(null),0);return()=>clearTimeout(t);}},[bigmo,index,finished]);
  const winLine=useMemo(()=>winChanceLine(game.possessionLog,completed,regulation),[game,completed,regulation]);
  const pog=useMemo(()=>playerOfGame(game.homeBox,game.awayBox),[game]);
  const rosterOrder=useMemo(()=>({home:Object.keys(game.homeBox.players),away:Object.keys(game.awayBox.players)}),[game]);
  const base=useMemo(()=>liveBoxScore(game.possessionLog,completed,home.teamId,away.teamId,rosterOrder),[game,completed,home.teamId,away.teamId,rosterOrder]);
  const field=!!frame?.fieldResolved, attempts=frame?.throwsTaken??0, makes=frame?.throwsMade??0;
  const points=entry?.offenseTeamId===home.teamId ? score.home-(game.possessionLog[index-1]?.homeScoreAfter??0)
    : score.away-(game.possessionLog[index-1]?.awayScoreAfter??0);
  const rebound=!!play.rebounderId && frame?.carrier===play.rebounderId && field;
  const turnover=entry?.result==='TURNOVER' && (frame?.phase==='Breakaway'||frame?.phase==='Turnover');
  const foul=frame?.phase==='Whistle' || !!frame?.shotAttempt || field && entry?.result==='AND1';
  const live=useMemo(()=>finished||!entry ? base : boxAtEvent(base,entry,play,{field,points,attempts,makes,rebound,turnover,foul}),
    [base,entry,play,finished,field,points,attempts,makes,rebound,turnover,foul]);
  // What the other bench just changed, for a dozen possessions (engine/rivalCoach.ts).
  const mineId=coaching?.teamId??myTeamId,rivalName=mineId?(mineId===home.teamId?away.name:home.name):'They',rivalNow=[...game.rivalMoves??[]].reverse().find(m=>m.at<=completed&&completed-m.at<12);
  const recordChases=useMemo(()=>liveRecordChases50([live.home,live.away],game.recordTargets50??[]),[live,game]);
  const {crunch,deciding,intensity}=arenaMoment(entry,regulation,score.home-score.away,points,home.teamId);
  const clockLabel=finished?'FINAL':clock;

  // Spotlight follows the ball. A shot in flight stays with its shooter. Never look
  // up a final box line while the game is playing.
  const focusId = frame?.focusId;
  const spotlight = useMemo(() => {
    if (!statStrip || !focusId || finished) return undefined;
    const isHome = !!entry?.onCourtHome.includes(focusId);
    const original = (isHome ? live.home : live.away).lines.find(l=>l.playerId===focusId);
    if (!original) return undefined;
    return { line:original, number:numbers?rosters.find(p=>p.playerId===focusId)?.jerseyNumber:undefined, home:isHome };
  }, [statStrip, focusId, finished, entry, live, rosters, numbers]);

  useEffect(()=>{
    if (!playing || finished || bigmo?.phase==='hit') return;
    let raf=0, last=0;
    const slow=bigmo?.phase==='replay' || slowAt!=null ? BIG_SLOW : 1;
    const tick=(now:number)=>{
      const delta = last ? Math.min(150, now-last)*speed*slow : 0;
      if(delta) setCursor(c=>advanceCursor(segments,c,delta));
      last=now;
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(raf);
  },[playing,finished,speed,segments,bigmo?.phase,slowAt]);
  useEffect(()=>{if(slowAt!=null&&cursor>=slowAt+1){setSlowAt(null);setPlaying(false);}},[cursor,slowAt]);
  useEffect(()=>{const hide=()=>{if(document.hidden)setPlaying(false);};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);},[]);

  // Highlight reel: play each chosen possession, then cut straight to the next one.
  const stopRecording=useCallback(async()=>{
    const rec=recording.current;if(!rec)return;recording.current=null;setIsRecording(false);
    const blob=await rec.stop();
    const file=new File([blob],'courtvision-highlights.webm',{type:'video/webm'});
    const nav=navigator as Navigator&{canShare?:(d:ShareData)=>boolean};
    if(nav.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:`${home.name} vs ${away.name} highlights`});setVideoStatus('Video shared.');return;}catch{/* fall back to a download */}}
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
    setVideoStatus(`Saved courtvision-highlights.webm (${(blob.size/1e6).toFixed(1)} MB).`);
  },[home.name,away.name]);
  useEffect(()=>{
    if(!reel)return;
    const current=reel.plays[reel.pos];
    if(!current){setReel(null);if(recording.current)void stopRecording();return;}
    if(cursor>=current.index+1){
      const next=reel.plays[reel.pos+1];
      if(next){setReel({...reel,pos:reel.pos+1});setCursor(next.index+.08);}
      else{setReel(null);setPlaying(false);setCursor(total);if(recording.current)void stopRecording();}
    }
  },[cursor,reel,total,stopRecording]);
  const startReel=()=>{if(!reelPlays.length)return;setBigmo(null);setReel({plays:reelPlays,pos:0});setCursor(reelPlays[0].index+.08);setSpeed(1);setPlaying(true);};
  // A series reel: this game's best few moments (in game order), then the next game.
  const autoStarted=useRef(false),autoDone=useRef(false);
  useEffect(()=>{
    if(!autoReel||autoStarted.current)return;
    autoStarted.current=true;
    const best=[...reelPlays].sort((a,b)=>b.score-a.score).slice(0,autoReel.maxPlays).sort((a,b)=>a.index-b.index);
    if(!best.length){autoDone.current=true;autoReel.onDone();return;}
    setReel({plays:best,pos:0});setCursor(best[0].index+.08);setSpeed(1);setPlaying(true);
  },[autoReel,reelPlays]);
  const reelSeen=useRef(false);
  useEffect(()=>{if(reel)reelSeen.current=true;else if(autoReel&&reelSeen.current&&!autoDone.current){autoDone.current=true;autoReel.onDone();}},[reel,autoReel]);
  const shareText=()=>{
    const lines=reelPlays.map(h=>`• ${formatGameClock(h.quarter,h.clockSeconds,regulation)} — ${h.text} (${h.homeScoreAfter}–${h.awayScoreAfter})`);
    return `${home.name} ${game.homeScore}, ${away.name} ${game.awayScore} — Court Vision highlights\n${lines.join('\n')}`;
  };
  const share=async()=>{
    const text=shareText();
    try{if(navigator.share){await navigator.share({title:'Court Vision highlights',text});setShareStatus('Shared.');return;}}catch{/* cancelled or unsupported: fall back to the clipboard */}
    try{await navigator.clipboard.writeText(text);setShareStatus('Highlights copied — paste them anywhere.');}catch{setShareStatus(text);}
  };
  const recordVideo=async()=>{
    if(!arena.current||!canRecordReel()){setVideoStatus('Video recording is not supported in this browser.');return;}
    try{recording.current=startReelRecording(arena.current,audio.current?.stream());setIsRecording(true);}catch{setVideoStatus('This browser could not start a recording.');return;}
    setVideoStatus('Recording the reel… keep this tab open (about a minute).');
    startReel();
  };
  useEffect(()=>()=>{void recording.current?.stop();recording.current=null;},[]);

  // Sound: off by default; the choice is remembered on this device. Needs a click to start audio.
  const toggleSound=async()=>{
    if(sound){setSound(false);writeSound(false);await audio.current?.disable();return;}
    audio.current??=new CourtAudio();
    const ok=await audio.current.enable();
    audio.current.setVolume(volume/100);
    setSound(ok);writeSound(ok);setSoundNote(ok?null:'Sound is not available in this browser.');
  };
  useEffect(()=>()=>audio.current?.dispose(),[]);
  const prev=useRef<{index:number;net:number;rim:number;z:number;phase:string;callout?:string;quarter:number;contact?:string;clock:number;expired:boolean}|null>(null);
  useEffect(()=>{
    const a=audio.current,f=frame;
    if(!sound||!a||!f||!entry){prev.current=null;return;}
    const p=prev.current,active=playing&&!finished;
    const expired=clock.endsWith(' 0:00');
    const offenseHome=f.offenseTeamId===home.teamId;
    const late=entry.quarter>=regulation;
    if(active&&p){
      if(speed<=2&&f.carrier&&f.ball.z<6&&p.z>=6&&p.index===index)a.dribble();
      if(f.net>0&&p.net===0)a.swish();
      if(f.ball.contact==='backboard'&&p.contact!=='backboard')a.backboard();
      if(speed<=2&&crunch&&!offenseHome&&p.index===index&&p.clock<.18&&(f.clockProgress??0)>=.18&&!f.shotAttempt)a.chant();
      // Sneakers squeak on hard cuts, crossovers and step-backs.
      if(speed<=2&&f.players.some(pl=>pl.anim&&['crossover','behindBack','spin','stepback','jab','charge'].includes(pl.anim.kind)&&pl.anim.t<.3))a.squeak();
      // A shot that wins it (or ties it) in the last seconds: the building erupts.
      if(f.net>0&&p.net===0&&deciding)a.eruption();
      if(f.net>0&&p.net===0&&f.callout?.tone==='make'){if(f.callout.text==='SLAM!')a.dunk(offenseHome);else if(f.callout.text==='+3')a.pop(offenseHome);else a.cheer(offenseHome);}
      if((f.rim??0)>0&&p.rim===0)a.rim();
      if(f.callout?.tone==='defense'&&p.callout!==f.callout.text)a.cheer(!offenseHome);
      if((f.phase==='Whistle'&&p.phase!=='Whistle')||(f.phase.startsWith('Free throw 1')&&!p.phase.startsWith('Free throw')&&entry.result!=='FOUL'))a.whistle();
      if(!p.expired && (expired||entry.quarter!==p.quarter))a.buzzer();
      if(index!==p.index&&entry.events.some(e=>e.endsWith(' timeout')))a.whistle();
    }
    const margin=Math.abs(score.home-score.away);
    // The crowd gets louder at big moments: a close game late, and louder still in the last two minutes.
    a.crowd(crunch?Math.min(1,.75+rivalryBoost):finished?.15+rivalryBoost/2:Math.min(1,.2+rivalryBoost+(margin<=5?.25:margin<=10?.1:0)+(late?.25:0)+(f.callout?.tone==='make'&&offenseHome?.3:0)));
    prev.current={index,net:f.net,rim:f.rim??0,z:f.ball.z,phase:f.phase,callout:f.callout?.text,quarter:entry.quarter,contact:f.ball.contact,clock:f.clockProgress??0,expired};
  },[frame,sound,playing,finished,speed,index,entry,home.teamId,score.home,score.away,regulation,rivalryBoost,crunch,deciding,clock]);
  const wasFinished=useRef(finished);
  const tellFinished=useRef(onFinished);
  useEffect(()=>{tellFinished.current=onFinished;},[onFinished]);
  useEffect(()=>{if(!finished)return;const t=window.setTimeout(()=>tellFinished.current?.(),1400);return()=>window.clearTimeout(t);},[finished]);
  useEffect(()=>{if(finished&&!wasFinished.current&&sound&&!prev.current?.expired)audio.current?.buzzer();wasFinished.current=finished;},[finished,sound]);

  const makeClip=async(h:Highlight,vertical=false)=>{
    if(clip)return;
    setPlaying(false);setReel(null);setClipStatus(vertical?'Making the TikTok clip…':'Making the clip…');
    try{const m=await import('../share/clipGif');const {siteHost}=await import('../share/shareCard');try{await document.fonts.ready;}catch{/* system fonts */}
      clipWriter.current=m.startClip(undefined,vertical?{vertical:true,caption:h.text,sub:`${home.name} ${h.homeScoreAfter}–${h.awayScoreAfter} ${away.name}`,site:siteHost()}:undefined);
      setClip({h,step:0,steps:Math.max(24,Math.ceil(durations[h.index]/1000*m.CLIP_FPS)),fps:m.CLIP_FPS,vertical});}
    catch{setClipStatus('This browser could not make a clip.');}
  };
  const clipEntry=clip?game.possessionLog[clip.h.index]:undefined;
  const clipProgress=clip?playProgress(segments[clip.h.index],clip.step/(clip.steps-1)):0;
  const clipFrame=useMemo(()=>clip&&clipEntry?courtFrame(clipEntry,clipProgress,home.teamId,away.teamId,regulation,game.possessionLog[clip.h.index-1],profiles):null,[clip,clipEntry,clipProgress,home.teamId,away.teamId,regulation,game,profiles]);
  const clipScore = clip && broadcastScore(game, clip.h.index, clipFrame, clipProgress >= 1 && clip.h.index===total-1);
  const clipClocks = clip && broadcastClocks(game, clip.h.index, clipFrame, clipProgress, false);
  useEffect(()=>{
    if(!clip||!clipWriter.current||!clipStage.current)return;
    let live=true;
    const holdFrames=Math.round(clip.fps*1.2);
    clipWriter.current.add(clipStage.current,1000/clip.fps).then(()=>{
      if(!live)return;
      if(clip.step+1<clip.steps+holdFrames){setClip({...clip,step:clip.step+1});setClipStatus(`Making the clip… ${Math.round((clip.step+1)/(clip.steps+holdFrames)*100)}%`);return;}
      const blob=clipWriter.current!.finish();clipWriter.current=null;
      const h=clip.h,when=formatGameClock(h.quarter,h.clockSeconds,regulation);
      setClipOut({blob,url:URL.createObjectURL(blob),name:`${home.name}-${away.name}-${h.kind}${clip.vertical?'-tiktok':''}.gif`.replace(/[^\w.-]+/g,'-').toLowerCase(),text:`${h.text} (${when}, ${home.name} ${h.homeScoreAfter}–${h.awayScoreAfter} ${away.name}) · Court Vision`});
      setClip(null);setClipStatus(null);
      track('clip',{kind:h.kind,kb:Math.round(blob.size/1024)});
    }).catch(()=>{if(live){setClip(null);clipWriter.current=null;setClipStatus('This browser could not make a clip.');}});
    return()=>{live=false;};
  },[clip]);// eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>()=>{if(clipOut)URL.revokeObjectURL(clipOut.url);},[clipOut]);
  const saveClip=async(how:'share'|'download')=>{
    if(!clipOut)return;
    const {shareImage}=await import('../share/shareCard');
    try{const r=await shareImage(clipOut.blob,clipOut.name,clipOut.text,how);setClipStatus(r==='shared'?'Shared!':'Clip saved.');}catch{setClipStatus('Sharing was cancelled.');}
  };
  const seek=useCallback((v:number)=>{setPlaying(false);setReel(null);setBigmo(null);setCursor(Math.min(total,v));},[total]);
  const nextHighlight=highlights.find(h=>h.index>index&&h.score>=HIGHLIGHT_MIN);
  const jumpTo=(h:Highlight)=>{setReel(null);setBigmo(null);setCursor(h.index+.02);setPlaying(true);};
  const reelNow=reel?reel.plays[reel.pos]:null;
  const commentary=cutaway
    ? [cutaway.timeout && (cutaway.timeout===home.teamId ? home.name : away.name)+' calls timeout.',
       cutaway.entering.length && cutaway.entering.join(', ')+' in.', cutaway.leaving.length && cutaway.leaving.join(', ')+' out.'].filter(Boolean).join(' ')
    : finished?'Final buzzer. The game is in the books.':progress>=.98?entry?.events.filter(e=>!e.endsWith(' has the ball')&&!e.startsWith('Action:')&&!e.endsWith(' timeout')).join(' · '):frame&&entry?liveCall(frame,play,entry):'Ready';
  const coachAt=finished?total:progress===0?index:index+1;
  const theirTeam=coaching?(coaching.teamId===home.teamId?live.away:live.home):null;
  const coachRun=useMemo(()=>currentRun(game.possessionLog,coachAt),[game,coachAt]);
  const lastShotNow=!!coaching&&!finished&&lastShotMoment(game.possessionLog,coachAt,coaching.teamId,home.teamId,regulation);
  // Play it yourself: in crunch time (last 2:00, within 8) the tape stops on every one of your trips for a play call.
  const [callPlays,setCallPlays]=useState(true);
  const crunchNow=!!coaching&&callPlays&&!finished&&!lastShotNow&&crunchMoment(game.possessionLog,coachAt,coaching.teamId,regulation);
  const crunchAt=useMemo(()=>crunchStart(game.possessionLog,regulation),[game,regulation]);
  // Game on the line: stop the tape once and hand the coach the clipboard.
  const prompted=useRef(-1);
  useEffect(()=>{if((lastShotNow||crunchNow)&&prompted.current!==coachAt){prompted.current=coachAt;setPlaying(false);setReel(null);setTab('coach');setPhonePart(null);setPhoneBig(false);}},[lastShotNow,crunchNow,coachAt]);
  const myTeam=coaching?(coaching.teamId===home.teamId?live.home:live.away):null;
  // Halftime: when you're coaching, the tape stops at the start of the third quarter for the locker-room speech.
  const halfAt=useMemo(()=>game.possessionLog.findIndex(e=>e.quarter>regulation/2),[game,regulation]);
  const spoke=!!coaching?.commands.some(c=>c.kind==='speech'&&c.teamId===coaching.teamId);
  const [halftimeOpen,setHalftimeOpen]=useState(false);
  const halftimeShown=useRef(false);
  useEffect(()=>{if(coaching&&!spoke&&!finished&&halfAt>0&&index===halfAt&&progress<.05&&!halftimeShown.current){halftimeShown.current=true;setPlaying(false);setReel(null);setHalftimeOpen(true);}},[coaching,spoke,finished,halfAt,index,progress]);
  const myMargin=coaching?(coaching.teamId===home.teamId?score.home-score.away:score.away-score.home):0;
  const starters=useMemo(()=>{const first=game.possessionLog[0];return coaching&&first?(coaching.teamId===home.teamId?first.onCourtHome:first.onCourtAway):[];},[game,coaching,home.teamId]);
  return <section ref={screen} className="watch-game watch-broadcast" data-ph={phonePart??'panels'} data-big={phoneBig||undefined} data-playing={playing&&!finished} data-clean={clean} aria-label="Watch Game" tabIndex={0} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.code==='Space'){e.preventDefault();if(!finished)setPlaying(p=>!p);}if(e.code==='ArrowRight'){e.preventDefault();seek(Math.floor(cursor)+1);}if(e.code==='ArrowLeft'){e.preventDefault();seek(Math.max(0,Math.floor(cursor)-1));}}}>
    {occasion&&(occasion.stakes==='game7'||occasion.stakes==='final'||occasion.stakes==='cupFinal')&&<OccasionBanner occasion={occasion} />}<div className="watch-heading"><div><span className="pixel-eyebrow">{occasion?occasion.eyebrow:coaching?'COURTSIDE / COACHING LIVE':'COURTSIDE / POSSESSION REPLAY'}</span><h2>{occasion?occasion.title:'Watch Game'}</h2></div>{court?.rivalryWeek?<span className="watch-rivalry watch-rivalry-week" title={rivalry?.seriesText}><PixelIcon name="flame" size={14}/> RIVALRY WEEK · HYPE {court.rivalryWeek.hype}</span>:rivalry&&<span className="watch-rivalry" title={rivalry.seriesText}><PixelIcon name="flame" size={14}/> RIVALRY · {rivalry.level.toUpperCase()}</span>}<span className="watch-status">{reel?'HIGHLIGHTS':finished?'FINAL':playing?'PLAYING':'PAUSED'}</span></div>
    <div className="watch-live-header">
    <div className="watch-scoreboard watch-sr"><div><small>HOME</small><strong><TeamLink name={home.name} /></strong><b data-testid="watch-home-score">{score.home}</b></div><div className="watch-clock"><strong>{clockLabel}</strong>{game.targetScore&&<small>FIRST TO {game.targetScore}</small>}{!finished&&shotClock!=null&&<span className={`watch-shot-clock ${shotClock<=5?'urgent':''}`} aria-label={`Shot clock: ${shotClock} seconds`}>{shotClock}<small>SHOT</small></span>}<small>POSSESSION {Math.min(total,index+1)} / {total}</small></div><div><small>AWAY</small><strong><TeamLink name={away.name} /></strong><b data-testid="watch-away-score">{score.away}</b></div></div>
    <MomentumMeter value={mo} homeName={home.name} awayName={away.name}/>
    </div>
    {soundNote&&!sound&&<p className="hint-text watch-sound-note">{soundNote}</p>}
    {halftimeOpen&&coaching&&<HalftimeSpeech teamName={coaching.teamName} roster={coaching.roster} starters={starters} margin={myMargin}
      onGive={(speech,boost)=>{setHalftimeOpen(false);const err=coaching.onCommand({kind:'speech',atPossession:halfAt,teamId:coaching.teamId,speech,boost,margin:myMargin});if(!err)setPlaying(true);}}
      onSkip={()=>{setHalftimeOpen(false);setPlaying(true);}}/>}

    {clip&&clipFrame&&<div ref={clipStage} className="clip-stage" aria-hidden="true" inert><WatchCourt numbers={numbers} sprites={sprites} frame={clipFrame} home={home} away={away} rosters={rosters} crowdFill={occasion?1:crowdFill} arena={court?.arena} night={night} building={court?.building} rivalry={!!court?.rivalryWeek} duos={court?.duos} coaches={court?.coaches} refs={crew.map(r=>r.number)} labels={false} camera="full" bug={{homeScore:clipScore!.home,awayScore:clipScore!.away,clock:clipClocks!.clock.replace(' · ',' '),shotClock:clipClocks!.shotClock}}/></div>}
    {clipOut&&<Modal label="Highlight clip" onClose={()=>setClipOut(null)}>
      <img src={clipOut.url} alt={clipOut.text} style={{ maxWidth:'100%', height:'auto' }}/>
      <div className="contest-actions">{typeof navigator.share==='function'&&<button className="primary" onClick={()=>void saveClip('share')}>Share</button>}<button className={typeof navigator.share==='function'?'':'primary'} onClick={()=>void saveClip('download')}>Download GIF</button><button className="link-button" onClick={()=>setClipOut(null)}>Close</button></div>
      <p className="hint-text">{(clipOut.blob.size/1024/1024).toFixed(1)} MB GIF · plays on Discord, X and in messages.{clipStatus?` ${clipStatus}`:''}</p>
    </Modal>}
    <div ref={arena} className="watch-stage">
      {frame && <>
        <div className="watch-station" aria-hidden="true"><i>CourtVision</i><b>{coaching?'LIVE':reel?'REEL':finished?'FINAL':'REPLAY'}</b></div>
        <div className="watch-quick">
          <button type="button" aria-label={finished?'Replay game':playing?'Pause playback':'Resume playback'} onClick={()=>{
            if(finished){seek(0);setPlaying(true);}else setPlaying(p=>!p);
          }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing&&!finished?'M5 3H10V21H5ZM14 3H19V21H14Z':'M5 3L21 12L5 21Z'}/></svg></button>
          <button type="button" aria-label="Cycle playback speed" title="Change speed" onClick={()=>{setBigmo(null);setSpeed(v=>v>=8?.5:v*2);}}>{speed}×</button>
        </div>
      </>}
      {bigmo&&<div className={`bigmo-tag ${bigmo.phase}`} role="status">{bigmo.phase==='hit'?<b>{BIG_CALL[bigmo.h.kind]??HIGHLIGHT_LABEL[bigmo.h.kind].toUpperCase()}</b>:<><b>REPLAY</b><small>slow motion · {bigmo.h.playerId}</small></>}</div>}
      {reelNow&&<div className="watch-reel-banner" role="status"><b>{autoReel?`${autoReel.label} · `:''}HIGHLIGHT {reel!.pos+1}/{reel!.plays.length}</b><span>{HIGHLIGHT_LABEL[reelNow.kind]} · {reelNow.text}</span><button onClick={()=>{setReel(null);setPlaying(false);if(recording.current)void stopRecording();}}>{isRecording?'Stop recording':'Exit reel'}</button></div>}
      {frame?<WatchCourt quality={quality} fast={!isRecording} showFPS={showFPS && playing && !finished && bigmo?.phase!=='hit'} numbers={numbers} clean={clean} intensity={intensity} sprites={sprites} frame={frame} home={home} away={away} rosters={rosters} crowdFill={occasion?1:crowdFill} arena={court?.arena} night={night} building={court?.building} rivalry={!!court?.rivalryWeek} duos={court?.duos} coaches={court?.coaches} refs={crew.map(r=>r.number)} crew={crew} hotId={hot?.playerId} labels={labels} trail={trail} camera={camera} zoom={zoom} elapsed={elapsed} spotlight={spotlight} change={cutaway} ghosts={ghosts} shots={shots} bug={{homeScore:score.home,awayScore:score.away,clock:finished?'FINAL':clockLabel.replace(' · ',' '),shotClock}}/>:<p className="empty-state">This saved game has no possession log. Its final box score is still available.</p>}
    </div>
    <PhoneWatchBar playing={playing&&!finished} finished={finished} speed={speed} sound={sound} big={phoneBig}
      onPlay={()=>{if(finished){seek(0);setPlaying(true);}else setPlaying(p=>!p);}} onBack={()=>seek(Math.max(0,Math.floor(cursor)-1))} onNext={nextHighlight?()=>jumpTo(nextHighlight):undefined}
      onSpeed={()=>{setBigmo(null);setSpeed(v=>v>=8?.5:v*2);}} onSound={()=>void toggleSound()} onBig={()=>setPhoneBig(on=>!on)} onSkip={onBoxScore} call={commentary??''} wide={!phone}/>
    {((rest:ReactNode)=><div className="ph-watch-side">
      <Segments label="Game panels" current={phonePart??tab} onPick={part=>{if(part==='flow'||part==='more')setPhonePart(part);else{setPhonePart(null);setTab(part);if(part==='coach')setPlaying(false);}}}
        items={[{id:'box',label:'Box'},...(coaching?[{id:'coach' as const,label:'Coach'}]:[]),{id:'highlights',label:'Plays',...(markers.length?{badge:markers.length}:{})},{id:'flow',label:'Flow'},{id:'more',label:'More'}]}/>
      <MomentumMeter value={mo} homeName={home.name} awayName={away.name}/>{rest}</div>)(<>
    <div className="watch-transport"><div className="watch-controls"><button className="primary" disabled={finished} onClick={()=>setPlaying(p=>!p)}>{playing&&!finished?'Pause':'Play'}</button><button aria-pressed={camera==='follow'} onClick={()=>setCamera(camera==='follow'?'broadcast':'follow')}>{camera==='follow'?'Follow ball: On':'Follow ball: Off'}</button><button aria-pressed={camera==='broadcast'} onClick={()=>setCamera('broadcast')}>Broadcast</button><button aria-pressed={camera==='full'} onClick={()=>setCamera('full')}>Full court</button><label>Speed<select aria-label="Playback speed" value={speed} onChange={e=>{setBigmo(null);setSpeed(+e.target.value);}}>{[.5,1,2,4,8].map(v=><option key={v} value={v}>{v}×</option>)}</select></label><button aria-pressed={sound} className={sound?'sound-on':''} onClick={()=>void toggleSound()}>{sound?'Sound: On':'Sound: Off'}</button><button onClick={onBoxScore}>{finished?'View Box Score':'Skip to Box Score'}</button></div><div className="watch-controls watch-secondary-controls" role="group" aria-label="Replay navigation"><button disabled={cursor===0} onClick={()=>seek(Math.max(0,Math.floor(cursor)-1))}>Previous Possession</button><button disabled={finished} onClick={()=>seek(Math.floor(cursor)+1)}>Next Possession</button><button disabled={!nextHighlight} onClick={()=>nextHighlight&&jumpTo(nextHighlight)}>Next Highlight</button><button disabled={total===0} aria-pressed={slowAt!=null} onClick={()=>{if(slowAt!=null){setSlowAt(null);return;}const at=finished?total-1:(cursor-index<.15&&index>0?index-1:index);setBigmo(null);setReel(null);setCursor(at+.02);setSlowAt(at);setPlaying(true);}}>{slowAt!=null?'Stop slow-mo':'Slow-mo replay'}</button><button disabled={finished} onClick={()=>seek(total)}>Sim to End</button><button onClick={()=>{seek(0);setPlaying(true);}}>Restart Replay</button></div></div>
    {onBookmark && entry && <div className="coach-row">
      <button type="button" onClick={() => {
        setPlaying(false);
        setReel(null);
        setBookmarkSaved(false);
        const play = highlights.find(h => h.index === index);
        setBookmark({
          index, title: play?.text.slice(0, 80) || `${entry.ballHandlerId} · ${entry.action || entry.result}`.slice(0, 80),
          playerId: play?.playerId ?? entry.ballHandlerId,
          teamId: play?.teamId ?? entry.offenseTeamId,
          kind: play ? HIGHLIGHT_LABEL[play.kind] : `${entry.action} ${entry.result}`.trim(),
          clock: formatGameClock(entry.quarter, entry.clockSeconds, regulation),
        });
      }}>Bookmark possession</button>
      {bookmarkSaved && <small role="status">Saved in Franchise History → Film Room.</small>}
    </div>}
    {bookmark && <form className="coach-row" onSubmit={e => {
      e.preventDefault();
      if (!bookmark.title.trim()) return;
      onBookmark?.({ ...bookmark, title: bookmark.title.trim() });
      setBookmark(null);
      setBookmarkSaved(true);
    }}>
      <label>Bookmark name <input value={bookmark.title} maxLength={80} onChange={e => setBookmark({ ...bookmark, title: e.target.value })} /></label>
      <button className="primary" disabled={!bookmark.title.trim()}>Save bookmark</button>
      <button type="button" onClick={() => setBookmark(null)}>Cancel</button>
    </form>}
    {court?.night && <ArenaNightPanel keys={court.night} team={home.name}/>}
    <details className="watch-options"><summary>Camera & display</summary><div><label>Camera<select aria-label="Court camera" value={camera} onChange={e=>setCamera(e.target.value as CourtCamera)}><option value="follow">Close-up (follows the ball)</option><option value="broadcast">Broadcast (TV)</option><option value="full">Full court</option></select></label>
      <label>Zoom <input aria-label="Camera zoom" type="range" min="90" max={MAX_ZOOM*100} step="5" value={Math.round(zoom*100)} disabled={camera==='full'} onChange={e=>setZoom(+e.target.value/100)}/>
      <output>{camera==='full'?'Fixed':Math.round(zoom*100)+'%'}</output></label>
      <label>Players<select aria-label="Player style" value={sprites} onChange={e=>setSprites(e.target.value as CourtSprites)}><option value="native">Pixel players (96 px)</option><option value="v2">v2 characters (44 px chibi)</option></select></label><label><input type="checkbox" checked={bigCam} onChange={e=>{setBigCam(e.target.checked);if(!e.target.checked)setBigmo(null);}}/> Big-moment replays</label><label><input type="checkbox" checked={shotChart} onChange={e=>setShotChart(e.target.checked)}/> Shot chart</label><label><input type="checkbox" checked={clean} onChange={e=>setClean(e.target.checked)}/> Clean court</label>
      <label><input type="checkbox" checked={numbers} onChange={e=>setNumbers(e.target.checked)}/> Jersey numbers</label>
      <label><input type="checkbox" checked={showFPS} onChange={e=>setShowFPS(e.target.checked)}/> Show FPS</label>
      <label>Volume <input aria-label="Court volume" type="range" min="0" max="100" step="1" value={volume} onChange={e=>{
        const value=Number(e.currentTarget.value);
        setVolume(value);
        audio.current?.setVolume(value/100);
        try {localStorage.setItem('cv-watch-volume',String(value));} catch { /* Memory-only volume */ }
      }}/><output>{volume}%</output></label>
      <label>Picture quality <select aria-label="Picture quality" value={quality} onChange={e=>{const q=e.target.value as WatchQuality;setQuality(q);saveWatchQuality(q);}}>{WATCH_QUALITIES.map(q=><option key={q.id} value={q.id}>{q.label}</option>)}</select></label><label><input type="checkbox" checked={labels} onChange={e=>setLabels(e.target.checked)}/> Ball handler name</label><label><input type="checkbox" checked={statStrip} onChange={e=>setStatStrip(e.target.checked)}/> Player stats</label><label><input type="checkbox" checked={trail} onChange={e=>setTrail(e.target.checked)}/> Ball trail</label><button onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(screen.current?.requestFullscreen)await screen.current.requestFullscreen();else setScreenMessage('Fullscreen is unavailable in this browser.');}catch{setScreenMessage('Your browser could not enter fullscreen.');}}}>Toggle Fullscreen</button></div>{screenMessage&&<p role="status">{screenMessage}</p>}</details>
    <WinChanceLine points={winLine} homeName={home.name} awayName={away.name}/>
    {finished&&pog&&<PlayerOfGameCard pick={pog} teamName={pog.teamId===home.teamId?home.name:away.name}/>}
    {finished&&<ShotSplitsPanel rows={shotSplits(game.possessionLog,home.teamId,away.teamId,regulation)} home={home} away={away} regulation={regulation}/>}
    <div className="watch-call" aria-live="polite" aria-atomic="true"><span className="pixel-eyebrow">COURTSIDE CALL</span><p><TeamText text={commentary ?? ''} /></p>{run&&<strong className="watch-run">{run.home?home.name:away.name} · {run.points}–0 RUN</strong>}{hot&&<strong className="hot-hand">ON FIRE · {hot.playerId} — {hot.threes} straight made threes</strong>}{finished&&!reel&&reelPlays.length>0&&<button className="primary watch-final-reel" onClick={startReel}><PixelIcon name="play" size={14}/> Watch the {reelPlays.length}-play highlight reel</button>}</div>

    {recordChases.length>0&&<aside className="watch-record-chases" aria-label="Record watch">{recordChases.map(r=><p key={r.key}><b>{r.broken?'RECORD BROKEN':'RECORD WATCH'}</b> · {r.text}</p>)}</aside>}
    {!finished&&rivalNow&&<aside className="watch-record-chases" aria-label="The other bench"><p><b>THEY ADJUST</b> · {rivalText(rivalNow,rivalName)}.</p></aside>}
    {total>0&&<><GameFlow log={game.possessionLog} completed={completed} total={total} homeName={home.name} awayName={away.name} onSeek={seek} markers={markers}/>
      <div className="coach-row" role="group" aria-label="Jump to period">{periods.map(({period,index}) =>
        <button type="button" key={period} onClick={()=>seek(index)}>{period<=regulation ? `${regulation===2?'Half':'Quarter'} ${period}` : `OT ${period-regulation}`}</button>)}</div>
    </>}
    <label className="watch-seek">Replay timeline<input aria-label="Seek replay" type="range" min={0} max={Math.max(1,total)} step={.01} value={cursor} disabled={!total} onChange={e=>seek(+e.target.value)}/></label>
    {total>0&&<div className="watch-panels">
      <div className="watch-tabs" role="tablist" aria-label="Game panels">
        <button role="tab" aria-selected={tab==='box'} className={tab==='box'?'active':''} onClick={()=>setTab('box')}>Live Box Score</button>
        {coaching&&<button role="tab" aria-selected={tab==='coach'} className={tab==='coach'?'active':''} onClick={()=>{setTab('coach');setPlaying(false);}}>{coaching.openCoach||coaching.commands.length?'Coach':'Take over (Coach)'}</button>}
        <button role="tab" aria-selected={tab==='highlights'} className={tab==='highlights'?'active':''} onClick={()=>setTab('highlights')}>Highlights{markers.length?` (${markers.length})`:''}</button>
      </div>
      <div role="tabpanel" className="watch-tabpanel">
        {tab==='box'&&<LiveBoxPanel home={live.home} away={live.away} homeName={home.name} awayName={away.name}/>}
        {tab==='coach'&&coaching&&myTeam&&<CoachPanel key={lastShotNow||crunchNow?`ls${coachAt}`:'coach'} coaching={coaching} team={myTeam} opponent={theirTeam??undefined} run={coachRun} lastShotNow={lastShotNow} crunchNow={crunchNow} callPlays={callPlays} onCallPlays={setCallPlays} crunchAt={!finished&&crunchAt>coachAt?crunchAt:undefined} onSkipToCrunch={()=>{prompted.current=-1;seek(crunchAt);}} onResume={()=>setPlaying(true)} atPossession={coachAt} quarter={game.possessionLog[Math.min(coachAt,total-1)]?.quarter??1} regulation={regulation} finished={finished} clockLabel={clockLabel} onDecision={()=>{setPlaying(false);setReel(null);}}/>}
        {tab==='highlights'&&<>{supportedTeam&&<button type="button" aria-pressed={teamHighlights} onClick={()=>setTeamHighlights(on=>!on)}>My team</button>}
          <HighlightsPanel highlights={highlights} completed={completed} finished={finished} regulationPeriods={regulation} onJump={jumpTo} onReel={startReel} reelCount={reelPlays.length} onShare={()=>void share()} shareStatus={shareStatus} onVideo={canRecordReel()?()=>void recordVideo():undefined} videoStatus={videoStatus} onClip={h=>void makeClip(h)} onTikTok={h=>void makeClip(h,true)} clipStatus={clip?clipStatus:clipOut?null:clipStatus}/>
        </>}
      </div>
    </div>}
    <Tip>Replay follows the recorded game. Older saves reconstruct free throws from recorded totals. Focus the viewer and press Space to pause or use the arrow keys to step through possessions.</Tip>
    <details className="watch-recent"><summary>Recent possessions</summary><ol>{game.possessionLog.slice(Math.max(0,completed-6),completed).reverse().map((p,i)=>{
      const at=completed-i-1;
      return <li key={at}><button type="button" onClick={()=>seek(at)}><strong>{playbackClock(game,at,1)}</strong> {p.events.join(' · ')} <span>{p.homeScoreAfter}–{p.awayScoreAfter}</span></button></li>;
    })}</ol></details>
    </>)}
  </section>;
}
