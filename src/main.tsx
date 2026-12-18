import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { RootEntry } from './app/RootEntry.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootEntry />
  </StrictMode>,
);
