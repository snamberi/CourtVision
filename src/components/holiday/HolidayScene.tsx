import { useEffect, useState, type CSSProperties } from 'react';
import allStarArt from '../../assets/events/all-star-weekend.webp';
import anniversaryArt from '../../assets/events/courtvision-anniversary.webp';
import easterArt from '../../assets/events/easter.webp';
import newYearArt from '../../assets/events/new-year.webp';
import playoffArt from '../../assets/events/playoff-fever.webp';
import winterArt from '../../assets/events/winter-wonderland.webp';
import spookyArt from '../../assets/events/spooky-season.webp';
import summerArt from '../../assets/events/summer-heat.webp';
import valentineArt from '../../assets/events/valentines.webp';
import { activeHolidays, type Holiday, type HolidayId } from '../../retention/holiday';
import { HolidayArt } from './HolidayArt';

const scenes: Record<HolidayId, { image: string; mark: string; crop?: string }> = {
  halloween: { image: spookyArt, mark: '▪', crop: '72% 61%' },
  christmas: { image: winterArt, mark: '❅', crop: '73% 56%' },
  newyear: { image: newYearArt, mark: '✷', crop: '72% 26%' },
  valentine: { image: valentineArt, mark: '♥', crop: '73% 54%' },
  allstar: { image: allStarArt, mark: '✦', crop: '70% 48%' },
  easter: { image: easterArt, mark: '✿', crop: '75% 59%' },
  playoffs: { image: playoffArt, mark: '✧', crop: '75% 52%' },
  summer: { image: summerArt, mark: '✺', crop: '73% 50%' },
  anniversary: { image: anniversaryArt, mark: '✷', crop: '73% 58%' },
};

export function holidayColors({ colors }: Holiday): CSSProperties {
  return {
    '--hol-bg': colors.bg, '--hol-panel': colors.panel, '--hol-accent': colors.accent,
    '--hol-text': colors.text, '--hol-glow': colors.glow,
  } as CSSProperties;
}

export function useHolidaySchedule() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  return { now, events: activeHolidays(now) };
}

export function HolidayScene({ id }: { id: HolidayId }) {
  const { image, mark, crop } = scenes[id];
  return <span className="holiday-scene" aria-hidden="true">
    <img className="holiday-scene-image" src={image} alt="" decoding="async" style={{ objectPosition: crop }} />
    <span className="holiday-scene-wash" />
    <span className="holiday-scene-particles">{Array.from({ length: 8 }, (_, index) => <i key={index}>{mark}</i>)}</span>
    <span className="holiday-scene-badge"><HolidayArt id={id} size={26} /></span>
  </span>;
}
