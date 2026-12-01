export const communityTypes = { MATRIX: 'Igreja matriz', CHURCH: 'Igreja', CHAPEL: 'Capela', OTHER: 'Outro local religioso' };
export const communityStatuses = { ACTIVE: 'Ativa', INACTIVE: 'Inativa', ARCHIVED: 'Arquivada' };
export const eventKinds = { MASS: 'Santa Missa', CELEBRATION: 'Celebração', NOVENA: 'Novena', ADORATION: 'Adoração', PASTORAL: 'Encontro pastoral', FORMATION: 'Formação', FEAST: 'Festa religiosa', OTHER: 'Outro evento' };
export const massFrequencies = { WEEKLY: 'Semanal', FORTNIGHTLY: 'Quinzenal', MONTHLY: 'Mensal', OTHER: 'Outra frequência' };
export const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

export const communityPath = (slug) => `/comunidades/${encodeURIComponent(slug)}`;
export const placeAddress = ({ address, street, streetNumber, complement, district, city, state, postalCode }) =>
  address || [[street, streetNumber].filter(Boolean).join(', '), complement, district, [city, state].filter(Boolean).join(' – '), postalCode].filter(Boolean).join(', ');
export const hasCoordinates = ({ latitude, longitude }) => Number.isFinite(latitude) && Number.isFinite(longitude);
export function directions(place) {
  const destination = hasCoordinates(place) ? `${place.latitude},${place.longitude}` : placeAddress(place);
  return place.mapUrl || (destination ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}` : '');
}
