import { dateShift } from '../lib/liturgical-date';

const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' });
const utc = (day) => new Date(`${day}T00:00:00Z`);

export default function AgendaCalendar({ month, days, selected, onSelect, today }) {
  const first = `${month}-01`;
  const offset = utc(first).getUTCDay();
  const nextMonth = utc(first);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const count = Number(dateShift(nextMonth.toISOString().slice(0, 10), -1).slice(-2));
  const cells = Math.ceil((offset + count) / 7) * 7;
  const byDay = new Map(days);
  return <div className="agenda-calendar" aria-label="Calendário mensal da agenda">
    <div className="agenda-calendar__grid">
      {weekdays.map((day) => <span className="agenda-calendar__weekday" key={day} aria-label={day}>{day.slice(0, 3)}</span>)}
      {Array.from({ length: cells }, (_, index) => {
        const day = dateShift(first, index - offset);
        if (!day.startsWith(month)) return <span className="agenda-calendar__blank" key={day} aria-hidden="true" />;
        const events = byDay.get(day)?.events || [];
        return <button type="button" className="agenda-calendar__day" key={day} aria-pressed={day === selected}
          aria-current={day === today ? 'date' : undefined}
          aria-label={`${fullDate.format(utc(day))}, ${events.length} evento(s)`}
          onClick={() => onSelect(day)}>
          <strong>{Number(day.slice(-2))}</strong>
          {events.length > 0 && <span className="agenda-calendar__count" data-count={events.length}>{events.length} {events.length === 1 ? 'evento' : 'eventos'}</span>}
        </button>;
      })}
    </div>
  </div>;
}
