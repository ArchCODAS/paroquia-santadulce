import { DonationKind, DonationStatus } from '@prisma/client';

const validKinds = new Set(Object.values(DonationKind));
export const isDonationKind = (kind) => validKinds.has(kind);
export function parseDonationAmount(input) {
  if (typeof input !== 'number' && typeof input !== 'string') return null;
  const value = String(input);
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value);
  return amount >= 5 ? amount : null;
}
export const idempotencyRequestMatches = (donation, input, memberId) => donation.kind === input.kind
  && Number(donation.amount) === input.amount
  && donation.memberId === memberId
  && (donation.originCommunityId || null) === (memberId ? (donation.originCommunityId || null) : (input.communityId || null))
  && (donation.destinationCommunityId || null) === (input.destinationCommunityId || null)
  && (memberId || (donation.donorName === input.nome && donation.donorEmail === input.email && donation.donorPhone === input.telefone));

export function donationTransitionError(currentStatus, nextStatus) {
  if (currentStatus !== DonationStatus.PENDING) return { statusCode: 409, message: 'Somente contribuições pendentes podem ser alteradas.' };
  if (nextStatus !== DonationStatus.APPROVED && nextStatus !== DonationStatus.CANCELLED) return { statusCode: 400, message: 'A contribuição só pode ser confirmada ou cancelada.' };
  return null;
}
