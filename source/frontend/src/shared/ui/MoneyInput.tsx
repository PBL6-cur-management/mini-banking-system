import { TextField } from './TextField';

interface MoneyInputProps { label: string; value: number; onChange: (value: number) => void; error?: string; autoFocus?: boolean }
const GROUPING = new Intl.NumberFormat('vi-VN');
const MAX_DIGITS = 15;

export function MoneyInput({ label, value, onChange, error, autoFocus }: MoneyInputProps) {
  return <TextField label={label} inputMode="numeric" autoFocus={autoFocus} error={error} trailing={<span>₫</span>}
    value={value ? GROUPING.format(value) : ''}
    onChange={(event) => onChange(Number(event.target.value.replace(/\D/g, '').slice(0, MAX_DIGITS)) || 0)} />;
}
