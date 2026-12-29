export const staleRevision = {
  code: 'STALE_REVISION',
  error: 'Este registro foi alterado em outra sessão. Revise a versão atual antes de tentar novamente.',
};

export function readExpectedRevision(body) {
  const value = body?.expectedUpdatedAt;
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) && time.toISOString() === value ? time : false;
}

export const hasStaleRevision = (expected, current) => expected !== null && expected.getTime() !== current.getTime();
export const nextRecordRevision = (current) => new Date(Math.max(Date.now(), current.getTime() + 1));
