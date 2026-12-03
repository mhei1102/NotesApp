import { Suspense, useEffect, useState } from 'react';
import { clipboardItems } from '../ink/clipstore';
import { setAssetLoader } from '../pdf/docs';
import { loadPrefs } from './appPrefs';
import { initStore, onStoreProblem, type Store, type StoreProblem } from '../store';
import { TabStrip } from './nav/TabStrip';
import { useRoute } from './router';
import { S } from './strings';
import { tabs } from './tabStore';
import { TimerWidget } from './timer/TimerWidget';
import { recoverClips } from '../store/clips';
import { library, notebook, splitView } from './screens';
import { split, useSplit } from './split/splitStore';
import { onCrash } from './crash';
import { Boundary } from './common/Boundary';

export function App() {
  const [store, setStore] = useState<Store | null>(null);
  const route = useRoute();
  const sp = useSplit();
  const routeId = route.name === 'notebook' ? route.id : null;
  // A notebook outside the split (library, link) leaves split view; one inside it takes focus.
  useEffect(() => { if (store && routeId) split.dispatch({ type: 'route', id: routeId }); }, [store, routeId]);
  const [problem, setProblem] = useState<StoreProblem | null>(null);
  useEffect(() => onStoreProblem(setProblem), []);
  const [crashed, setCrashed] = useState(0);
  useEffect(() => onCrash(() => setCrashed((n) => n + 1)), []);
  useEffect(() => {
    if (!crashed) return;
    const t = window.setTimeout(() => setCrashed(0), 4000);
    return () => window.clearTimeout(t);
  }, [crashed]);
  useEffect(() => {
    if (problem !== 'saveFailed') return;
    const t = window.setTimeout(() => setProblem(null), 4000);
    return () => window.clearTimeout(t);
  }, [problem]);

  useEffect(() => {
    let alive = true;
    // The screen the address points at loads while the database opens; the other one when idle.
    const first = (route.name === 'notebook' ? notebook : library).preload();
    void Promise.all([initStore(S.migrationTitle), first]).then(async ([s]) => {
      setAssetLoader(async (id) => (await s.repo.asset(id))?.blob);
      // A copied image keeps its bytes until the clipboard no longer holds it.
      s.repo.extraAssetRefs = () => (clipboardItems() ?? []).flatMap((it) => (it.type === 'image' ? [it.assetId] : []));
      await Promise.all([tabs.load(s.repo), split.load(s.repo)]);
      void loadPrefs(s.repo);
      void recoverClips(s.repo.b, S.recovered).catch(() => undefined);
      if (alive) setStore(s);
      window.setTimeout(() => { void library.preload(); void notebook.preload(); }, 1200);
    }, () => { /* shown through onStoreProblem */ });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const msg = problem === 'blocked' ? S.storeBlocked : problem === 'tooNew' ? S.storeTooNew : problem === 'saveFailed' ? S.saveFailed : crashed ? S.unexpected : null;
  const toast = msg && <div className="toast" role="alert">{msg}</div>;
  if (!store) return toast || null;
  if (route.name === 'notebook') {
    const inSplit = !!sp?.ids.includes(route.id);
    return (
      <div className="nb-screen">
        <TabStrip repo={store.repo} current={route.id} />
        {/* Split view keeps one key: focusing the other pane changes the route but must not remount both panes (that dropped the gesture in progress). */}
        <Boundary key={inSplit ? 'split' : route.id}>
          <Suspense fallback={<div className="surface" />}>
            {inSplit && sp ? <splitView.Screen store={store} s={sp} /> : <notebook.Screen key={route.id} store={store} id={route.id} />}
          </Suspense>
        </Boundary>
        {toast}
        <TimerWidget />
      </div>
    );
  }
  return <><Boundary><Suspense fallback={null}><library.Screen store={store} route={route} /></Suspense></Boundary>{toast}<TimerWidget /></>;
}
