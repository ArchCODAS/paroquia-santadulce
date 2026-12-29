export const liturgyTimeZone = 'America/Bahia';
export const liturgyRangeDays = 366;
const bahiaDay = new Intl.DateTimeFormat('sv-SE', { timeZone: liturgyTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

export const bahiaDateKey = (value = Date.now()) => bahiaDay.format(new Date(value));

export function validLiturgicalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function dateShift(value, days) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const liturgicalPath = (date) => date ? `/liturgia-diaria?data=${encodeURIComponent(date)}` : '/liturgia-diaria';
