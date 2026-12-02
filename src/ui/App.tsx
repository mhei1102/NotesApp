import { useEffect, useState } from 'react';
import { clipboardItems } from '../ink';
import { setAssetLoader } from '../pdf/docs';
import { initStore, onStoreProblem, type Store, type StoreProblem } from '../store';
import { Library } from './library/Library';
import { TabStrip } from './nav/TabStrip';
import { NotebookScreen } from './notebook/NotebookScreen';
import { useRoute } from './router';
import { S } from './strings';
import { tabs } from './tabStore';

export function App() {
  const [store, setStore] = useState<Store | null>(null);
  const route = useRoute();
  const [problem, setProblem] = useState<StoreProblem | null>(null);
  useEffect(() => onStoreProblem(setProblem), []);
  useEffect(() => {
    if (problem !== 'saveFailed') return;
    const t = window.setTimeout(() => setProblem(null), 4000);
    return () => window.clearTimeout(t);
  }, [problem]);

  useEffect(() => {
    let alive = true;
    void initStore(S.migrationTitle).then(async (s) => {
      setAssetLoader(async (id) => (await s.repo.asset(id))?.blob);
      // A copied image keeps its bytes until the clipboard no longer holds it.
      s.repo.extraAssetRefs = () => (clipboardItems() ?? []).flatMap((it) => (it.type === 'image' ? [it.assetId] : []));
      await tabs.load(s.repo);
      if (alive) setStore(s);
    }, () => { /* shown through onStoreProblem */ });
    return () => { alive = false; };
  }, []);

  const msg = problem === 'blocked' ? S.storeBlocked : problem === 'tooNew' ? S.storeTooNew : problem === 'saveFailed' ? S.saveFailed : null;
  const toast = msg && <div className="toast" role="alert">{msg}</div>;
  if (!store) return toast || null;
  if (route.name === 'notebook') {
    return (
      <div className="nb-screen">
        <TabStrip repo={store.repo} current={route.id} />
        <NotebookScreen key={route.id} store={store} id={route.id} />
        {toast}
      </div>
    );
  }
  return <><Library store={store} route={route} />{toast}</>;
}
