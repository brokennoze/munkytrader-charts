import { lazy, Suspense } from 'react';
import V2App from './V2App.tsx';

const LegacyApp = lazy(() => import('../App.tsx'));

/**
 * Root entry: renders the production V2 application by default.
 * Append `?legacy=1` to access the legacy v1 workspace for side-by-side comparison.
 */
export function RootEntry() {
  const useLegacy = new URLSearchParams(window.location.search).get('legacy') === '1';
  if (useLegacy) {
    return (
      <Suspense fallback={null}>
        <LegacyApp />
      </Suspense>
    );
  }
  return <V2App />;
}
