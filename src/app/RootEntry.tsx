import { lazy, Suspense } from 'react';
import App from '../App.tsx';

const V2 = lazy(() => import('../features/chart/V2Entry.tsx'));

export function RootEntry() {
  const useV2 = new URLSearchParams(window.location.search).get('v2') === '1';
  if (useV2) {
    return (
      <Suspense fallback={null}>
        <V2 />
      </Suspense>
    );
  }
  return <App />;
}
