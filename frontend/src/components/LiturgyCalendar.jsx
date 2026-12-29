import { useState } from 'react';
import { dateShift } from '../lib/liturgical-date';

const monthFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const monthName = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'full' });
const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const utc = (date) => new Date(`${date}T00:00:00Z`);

function shiftMonth(month, offset) {
  const value = utc(`${month}-01`);
  value.setUTCMonth(value.getUTCMonth() + offset);
  return value.toISOString().slice(0, 7);
}

export default function LiturgyCalendar({ date, today, first, last, unavailable, choose }) {
  const anchor = date && date >= first && date <= last ? date : today;
  const [navigation, setNavigation] = useState(null);
  const month = navigation?.date === anchor ? navigation.month : anchor.slice(0, 7);
  const start = `${month}-01`;
  const next = `${shiftMonth(month, 1)}-01`;
  const offset = utc(start).getUTCDay();
  const total = Number(dateShift(next, -1).slice(-2));
  const title = monthFormat.format(utc(start));
  const firstMonth = first.slice(0, 7);
  const lastMonth = last.slice(0, 7);
  const move = (amount) => setNavigation({ date: anchor, month: shiftMonth(month, amount) });
  const jump = (target) => {
    setNavigation({ date: anchor, month: target < firstMonth ? firstMonth : target > lastMonth ? lastMonth : target });
  };
  const [year, monthNumber] = month.split('-');
  const years = Array.from({ length: Number(lastMonth.slice(0, 4)) - Number(firstMonth.slice(0, 4)) + 1 }, (_, index) => String(Number(firstMonth.slice(0, 4)) + index));
  const cells = Math.ceil((offset + total) / 7) * 7;
  return <div className="liturgy-calendar">
    <div className="liturgy-calendar__nav" role="group" aria-label="Navegar no calendário">
      <button type="button" aria-label="Mês anterior" disabled={month <= firstMonth} onClick={() => move(-1)}>‹</button>
      <details className="liturgy-calendar__jump">
        <summary aria-live="polite">{title}</summary>
        <div>
          <label>Mês<select value={monthNumber} onChange={(event) => jump(`${year}-${event.target.value}`)}>
            {Array.from({ length: 12 }, (_, index) => {
              const number = String(index + 1).padStart(2, '0');
              const key = `${year}-${number}`;
              return <option key={number} value={number} disabled={key < firstMonth || key > lastMonth}>{monthName.format(utc(`${key}-01`))}</option>;
            })}
          </select></label>
          <label>Ano<select value={year} onChange={(event) => jump(`${event.target.value}-${monthNumber}`)}>
            {years.map((value) => <option key={value}>{value}</option>)}
          </select></label>
        </div>
      </details>
      <button type="button" aria-label="Próximo mês" disabled={month >= lastMonth} onClick={() => move(1)}>›</button>
    </div>
    <div className="liturgy-calendar__grid" role="group" aria-label={title}>
      {weekdays.map((name) => <abbr title={name} key={name}>{name.slice(0, 3)}</abbr>)}
      {Array.from({ length: cells }, (_, index) => {
        const day = dateShift(start, index - offset);
        const missing = unavailable.has(day);
        return <button key={day} type="button" aria-current={day === today ? 'date' : undefined}
          aria-pressed={day === date} aria-label={`${dayFormat.format(utc(day))}${missing ? ', indisponível na última consulta' : ''}`}
          data-adjacent={day.slice(0, 7) !== month || undefined} data-missing={missing || undefined} disabled={day < first || day > last} onClick={() => { setNavigation(null); choose(day); }}>
          {Number(day.slice(-2))}
        </button>;
      })}
    </div>
    {month !== today.slice(0, 7) && <button className="liturgy-calendar__reset" type="button" onClick={() => setNavigation({ date: anchor, month: today.slice(0, 7) })}>Ver mês atual</button>}
  </div>;
}
