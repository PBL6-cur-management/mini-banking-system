export const APP_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const DATE_TIME = new Intl.DateTimeFormat('vi-VN', { timeZone: APP_TIME_ZONE, dateStyle: 'short', timeStyle: 'medium' });
const DATE = new Intl.DateTimeFormat('vi-VN', { timeZone: APP_TIME_ZONE, dateStyle: 'full' });

export const formatDateTime = (iso: string) => DATE_TIME.format(new Date(iso));
export const formatDay = (iso: string) => DATE.format(new Date(iso));
/** YYYY-MM-DD in Vietnam time — the format statement/history filters send. */
export const toVnDateKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(new Date(iso));
