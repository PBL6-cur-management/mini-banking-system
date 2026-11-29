import type { KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';

// For a card or row that holds its own buttons: an <a> wrapper would nest interactive elements.
// Inner buttons call event.stopPropagation() so they don't also navigate.
export function useLinkProps() {
  const navigate = useNavigate();
  return (to: string) => ({
    role: 'link' as const,
    tabIndex: 0,
    onClick: () => navigate(to),
    onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Enter') navigate(to); },
  });
}
