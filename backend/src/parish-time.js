const clockFor = (timeZone) => new Intl.DateTimeFormat('en-CA', {
  timeZone,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const parishClock = clockFor('America/Sao_Paulo');
const bahiaClock = clockFor('America/Bahia');

function parishParts(date, clock = parishClock) {
  return Object.fromEntries(clock.formatToParts(date)
    .filter(({ type }) => type !== 'literal')
    .map(({ type, value }) => [type, Number(value)]));
}

function parishWallClock(utc, clock) {
  const { year, month, day, hour, minute, second } = parishParts(new Date(utc), clock);
  return Date.UTC(year, month - 1, day, hour, minute, second, new Date(utc).getUTCMilliseconds());
}

function fromParishClock(wallClock, allowSkippedTime = false, clock = parishClock) {
  const offsets = [wallClock - 86_400_000, wallClock + 86_400_000].map((instant) => parishWallClock(instant, clock) - instant);
  const candidates = offsets.map((offset) => wallClock - offset).sort((a, b) => a - b);
  const realTime = candidates.find((instant) => parishWallClock(instant, clock) === wallClock);
  if (realTime !== undefined) return new Date(realTime);
  if (allowSkippedTime) return new Date(candidates.find((instant) => parishWallClock(instant, clock) > wallClock));
  return null;
}

function calendarTimestamp(year, month, day, hour = 0, minute = 0, second = 0, ms = 0) {
  if (year < 1000 || year > 9998 || hour > 23 || minute > 59 || second > 59) return null;
  const timestamp = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const date = new Date(timestamp);
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || date.getUTCFullYear() !== year) return null;
  return timestamp;
}

export function parseEventDate(input, clock = parishClock) {
  if (typeof input !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/.exec(input);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, ms, zone] = match;
  const timestamp = calendarTimestamp(+year, +month, +day, +hour, +minute, +(second || 0), +(ms || '').padEnd(3, '0'));
  if (timestamp === null) return null;
  if (!zone) return fromParishClock(timestamp, false, clock);
  const date = new Date(input);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function parishDateBoundary(input, endOfDay = false, clock = parishClock) {
  if (typeof input !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (!match) return parseEventDate(input, clock);
  const [, year, month, day] = match.map(Number);
  const start = calendarTimestamp(year, month, day);
  if (start === null) return null;
  if (!endOfDay) return fromParishClock(start, true, clock);
  const nextDay = fromParishClock(start + 86_400_000, true, clock);
  return new Date(nextDay.getTime() - 1);
}

export const bahiaDateBoundary = (input, endOfDay) => parishDateBoundary(input, endOfDay, bahiaClock);

export function parishMonthBounds(input) {
  let year;
  let month;
  if (input === undefined) {
    ({ year, month } = parishParts(new Date()));
  } else if (typeof input === 'string') {
    const match = /^(\d{4})-(\d{2})$/.exec(input);
    if (match) [, year, month] = match.map(Number);
    else {
      const instant = parishDateBoundary(input);
      if (instant) ({ year, month } = parishParts(instant));
    }
  }
  if (!year || calendarTimestamp(year, month, 1) === null) return null;
  return {
    gte: fromParishClock(Date.UTC(year, month - 1, 1), true),
    lt: fromParishClock(Date.UTC(year, month, 1), true),
  };
}
