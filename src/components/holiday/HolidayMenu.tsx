import { daysLeft, type HolidayId } from '../../retention/holiday';
import { HolidayScene, holidayColors, useHolidaySchedule } from './HolidayScene';
import { upcomingEvents } from '../../qol/calendar';

export function HolidayMenu({ onOpen }: { onOpen: (id: HolidayId) => void }) {
  const { events, now } = useHolidaySchedule();
  if (!events.length) {
    const next = upcomingEvents(now)[0];
    return next ? <section className="holiday-menu" aria-label="Upcoming event">
      <button type="button" className="arena-row" onClick={() => onOpen(next.holiday.id)}>
        <span className="arena-row-copy"><strong>Next event · {next.holiday.name}</strong><small>{next.start.toLocaleString()}</small></span>
      </button>
    </section> : null;
  }

  return <section className="holiday-menu" aria-label="Live events">
    {events.map(run => {
      const { holiday } = run;
      const left = daysLeft(run, now);
      const remaining = `${left} ${left === 1 ? 'day' : 'days'} left`;
      return <button key={run.key} className="holiday-menu-card" style={holidayColors(holiday)} data-holiday={holiday.id}
        type="button" aria-label={`Open ${holiday.name} event`} aria-description={remaining} onClick={() => onOpen(holiday.id)}>
        <HolidayScene id={holiday.id} />
        <span className="holiday-card-copy">
          <span className="holiday-tag"><i />Live event · {remaining}</span>
          <strong>{holiday.name}</strong>
          <span className="holiday-card-action">Open event <span aria-hidden="true">→</span></span>
        </span>
      </button>;
    })}
  </section>;
}
