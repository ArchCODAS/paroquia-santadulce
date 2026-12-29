import { parseEventDate } from './parish-time.js';

export const normalizeText = (value) => typeof value === 'string' ? value.trim() : '';
export const normalizeEmail = (email) => normalizeText(email).toLowerCase();
export const validEmail = (email) => email.length <= 191 && !/\p{Cc}/u.test(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const validName = (name) => name.length >= 3 && name.length <= 191 && !/\p{Cc}/u.test(name);
export const validPhone = (phone) => /^[+\d ().-]+$/.test(phone) && /^\d{8,15}$/.test(phone.replace(/\D/g, '')) && phone.length <= 32;
export const validPassword = (password) => typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72;
export const passwordRequirements = 'A senha deve ter ao menos 8 caracteres e até 72 bytes.';
export const normalizeCpf = (cpf) => String(cpf || '').replace(/\D/g, '');
export const validCpf = (cpf) => {
  const value = normalizeCpf(cpf); if (!/^\d{11}$/.test(value) || /^(\d)\1{10}$/.test(value)) return false;
  const digit = (length) => { const total = value.slice(0, length).split('').reduce((sum, number, index) => sum + Number(number) * (length + 1 - index), 0); const rest = (total * 10) % 11; return rest === 10 ? 0 : rest; };
  return digit(9) === Number(value[9]) && digit(10) === Number(value[10]);
};
export const publicUser = (user) => ({ id: user.id, nome: user.nome, email: user.email, role: user.role, receberComunicados: user.receberComunicados, createdAt: user.createdAt, emailVerifiedAt: user.emailVerifiedAt, phoneVerifiedAt: user.phoneVerifiedAt });
export const publicProfile = (user, member = null) => ({ user: { ...publicUser(user), telefone: member?.telefone || '', community: member?.community || null } });
export const serializeDonation = (donation) => ({ ...donation, amount: Number(donation.amount) });
export const agendaData = (body) => {
  const startsAt = parseEventDate(body.startsAt);
  const title = normalizeText(body.title);
  const celebrant = normalizeText(body.celebrant);
  const notes = normalizeText(body.notes) || null;
  const published = body.published;
  if (!startsAt || !validName(title) || !validName(celebrant) || (notes && notes.length > 4000)) return null;
  if (body.notes != null && typeof body.notes !== 'string') return null;
  if (published !== undefined && typeof published !== 'boolean') return null;
  return { startsAt, title, celebrant, notes, ...(published !== undefined ? { published } : {}) };
};
