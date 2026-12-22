import * as React from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';

/**
 * N opens New order (T111) and "/" opens Find (T192) on a laptop or tablet. They wait while the owner types,
 * while a dialog or sheet is open, and when a modifier key is held, so they never steal a letter.
 */
export function useShellKeys({ onFind }: { onFind: () => void }) {
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const find = e.key === '/';
      if (!find && e.key !== 'n' && e.key !== 'N') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.defaultPrevented) return;
      if (!window.matchMedia('(min-width: 768px)').matches) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))
      )
        return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (find) {
        e.preventDefault();
        onFind();
        return;
      }
      if (path.startsWith('/orders/new') || path.endsWith('/edit')) return;
      e.preventDefault();
      void navigate({ to: '/orders/new' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, onFind, path]);
}
