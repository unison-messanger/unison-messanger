const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long' });

const dateLongFormat = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const dateShortFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export const formatMonth = (d: Date): string => monthFormat.format(d);
export const formatDateLong = (d: Date): string => dateLongFormat.format(d);
export const formatDateShort = (d: Date): string => dateShortFormat.format(d);

export const capitalize = (s: string): string =>
  s.charAt(0).toUpperCase() + s.slice(1);