const INITIALS_LENGTH = 2;

export function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, INITIALS_LENGTH).map((word) => word[0]).join('').toUpperCase();
  return <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-600">{initials}</span>;
}
