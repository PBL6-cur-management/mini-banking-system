import { useSyncExternalStore } from 'react';

const HIDE_AMOUNTS_STORAGE_KEY = 'minibank.hideAmounts';
const HIDDEN_STORAGE_VALUE = 'true';
const listeners = new Set<() => void>();
const read = () => localStorage.getItem(HIDE_AMOUNTS_STORAGE_KEY) === HIDDEN_STORAGE_VALUE;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useHideAmounts(): [boolean, () => void] {
  const hidden = useSyncExternalStore(subscribe, read);
  const toggle = () => {
    localStorage.setItem(HIDE_AMOUNTS_STORAGE_KEY, String(!read()));
    listeners.forEach((listener) => listener());
  };
  return [hidden, toggle];
}
