import { useEffect } from 'react';
import { t } from '../i18n/index.js';

/** Warns before unsaved edits get lost: on tab close/reload (`beforeunload`)
 * and on clicks on in-app links. react-router's `useBlocker` would be the
 * cleaner hook for the latter, but it requires a data router and this app
 * uses a plain `<BrowserRouter>` -- so link clicks are intercepted in the
 * capture phase instead, before react-router's own `<Link>` handler runs. */
export function useUnsavedChangesWarning(isDirty: boolean): void {
  useEffect(() => {
    if (!isDirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      // Legacy browsers only show the prompt when returnValue is set.
      event.returnValue = t('unsaved.confirmLeave');
    }

    function handleClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!anchor || anchor.getAttribute('target') === '_blank' || anchor.hasAttribute('download')) return;
      if (!window.confirm(t('unsaved.confirmLeave'))) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleClick, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleClick, true);
    };
  }, [isDirty]);
}
