import { bahiaDateKey, dateShift, liturgicalPath, liturgyRangeDays } from '../lib/liturgical-date';

export default function LiturgyEventLink({ date }) {
  const today = bahiaDateKey();
  const supported = date >= dateShift(today, -liturgyRangeDays) && date <= dateShift(today, liturgyRangeDays);
  return supported && <a className="public-arrow-link" href={liturgicalPath(date)}>Consultar a liturgia desta data</a>;
}
