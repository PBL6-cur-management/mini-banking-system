import { useEffect, useState } from 'react';

export function useDebouncedValue<T>(value: T, milliseconds: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const timeout = setTimeout(() => setDebounced(value), milliseconds); return () => clearTimeout(timeout); }, [value, milliseconds]);
  return debounced;
}
