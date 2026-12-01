export const parishTimeZone = 'America/Sao_Paulo';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dateAndTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: parishTimeZone });
const dateOnly = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: parishTimeZone });
const calendar = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: parishTimeZone,
});

export const money = (amount) => currency.format(amount);
export const localDate = (value) => value ? dateOnly.format(new Date(value)) : '—';
export const localDateTime = (value) => value ? dateAndTime.format(new Date(value)) : '—';
export const dateTimeInput = (value) => calendar.format(new Date(value)).replace(' ', 'T');
