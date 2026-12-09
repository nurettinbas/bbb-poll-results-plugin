import * as React from 'react';
import * as ReactDOM from 'react-dom/client';
import App from './components/app';
import { ErrorBoundary } from './components/error-boundary';

const uuid = document.currentScript?.getAttribute('uuid') || 'root';

const root = ReactDOM.createRoot(document.getElementById(uuid) as HTMLElement);
root.render(
  <ErrorBoundary>
    <App pluginUuid={uuid} />
  </ErrorBoundary>,
);
