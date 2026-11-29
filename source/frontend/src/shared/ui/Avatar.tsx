const INITIALS_LENGTH = 2;

export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = /^\d+$/.test(name) ? name.slice(-INITIALS_LENGTH) : [words[0], words.length > 1 ? words.at(-1) : undefined].filter(Boolean).map((word) => word![0]).join('').toUpperCase();
  return <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{initials || 'GD'}</span>;
}
