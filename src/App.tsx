import { useEffect } from 'react';
import { EditorWorkspace } from './components/editor/EditorWorkspace';
import { LibraryView } from './components/library/LibraryView';
import { useAppStore } from './store/useAppStore';

export function App() {
  const initialized = useAppStore((s) => s.initialized);
  const init = useAppStore((s) => s.init);
  const activeNotebookId = useAppStore((s) => s.activeNotebookId);
  const theme = useAppStore((s) => s.settings.theme);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (dark: boolean) => {
      root.classList.toggle('dark', dark);
    };

    if (theme === 'dark') {
      apply(true);
    } else if (theme === 'light') {
      apply(false);
    } else {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mq.matches);
      const handler = (ev: MediaQueryListEvent) => apply(ev.matches);
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [theme]);

  if (!initialized) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--bg-app)] text-[var(--text-secondary)]">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
          <p className="text-sm font-medium">Loading your local ClearNotes library...</p>
        </div>
      </div>
    );
  }

  return activeNotebookId ? <EditorWorkspace /> : <LibraryView />;
}

export default App;
