const VN_OFFSET = '+07:00';
const DAY_MS = 24 * 60 * 60 * 1000;

export function vnDayStart(day: string): Date {
  return new Date(`${day}T00:00:00${VN_OFFSET}`);
}

export function vnDayEndExclusive(day: string): Date {
  return new Date(vnDayStart(day).getTime() + DAY_MS);
}
