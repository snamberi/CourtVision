import { useEffect, useState } from 'react';
import { upcomingEvents, timeRemaining } from '../../qol/calendar';
const stamp = (d: Date) => d.toISOString().replace('T',' ').slice(0,16) + ' UTC';
export function EventCalendar() {
 const [now,setNow] = useState(() => new Date());
 useEffect(() => {const timer = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(timer);}, []);
 const events = upcomingEvents(now);
 const next = events.some(run => run.start <= now) ? undefined : events[0]?.key;
 return <section className="qol-panel"><h2>Event calendar</h2><ul>{events.map(run => <li key={run.key}>
   <b>{run.holiday.name}</b>{run.key === next && <strong> · Next event</strong>} · {run.holiday.coins}<br />
   <time dateTime={run.start.toISOString()}>{run.start.toLocaleString()}</time> – <time dateTime={run.end.toISOString()}>{run.end.toLocaleString()}</time><br />
   <small>{now >= run.start ? 'Ends in' : 'Starts in'} {timeRemaining(now >= run.start ? run.end : run.start, now)}</small>
   <details><summary>UTC times</summary>{stamp(run.start)} – {stamp(run.end)}</details>
 </li>)}</ul></section>;
}
