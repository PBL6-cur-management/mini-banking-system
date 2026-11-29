const MASK = '***';

function fold(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase();
}

export function maskName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean).map(fold);
  if (words.length <= 1) return words[0] ?? '';
  const first = words[0];
  const last = words[words.length - 1][0];
  const middle = words.slice(1, -1).map((word) => `${word[0]}${MASK}`);
  return [first, ...middle, last].join(' ');
}
