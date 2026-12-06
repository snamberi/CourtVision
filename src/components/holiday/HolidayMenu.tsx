import { daysLeft, type HolidayId } from '../../retention/holiday';
import { HolidayScene, holidayColors, useHolidaySchedule } from './HolidayScene';

export function HolidayMenu({ onOpen }: { onOpen: (id: HolidayId) => void }) {
  const { events, now } = useHolidaySchedule();
  if (!events.length) return null;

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
