export const APP_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const DATE_TIME = new Intl.DateTimeFormat('vi-VN', { timeZone: APP_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DATE = new Intl.DateTimeFormat('vi-VN', { timeZone: APP_TIME_ZONE, dateStyle: 'full' });

export const formatDateTime = (iso: string) => {
  const parts = Object.fromEntries(DATE_TIME.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
};
export const formatDay = (iso: string) => DATE.format(new Date(iso));
/** YYYY-MM-DD in Vietnam time — the format statement/history filters send. */
export const toVnDateKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(new Date(iso));
