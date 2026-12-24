import { Component, type ErrorInfo, type ReactNode } from 'react';
import { api } from '../lib/api';

/** If a page breaks, say so kindly and note it for the Owner. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info);
    api('POST', '/api/errorlogs', {
      message: error.message, stack: `${error.stack ?? ''}\n${info.componentStack ?? ''}`, browser: navigator.userAgent,
    }).catch(() => {});
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className="card max-w-md p-8 text-center">
          <h1 className="text-[24px]">Something went wrong</h1>
          <p className="mt-2 mb-6 text-muted">This page stopped working. Your saved data is safe. Reloading usually fixes it.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button className="btn btn-quiet" onClick={() => { window.location.hash = '#/'; window.location.reload(); }}>Go to the first page</button>
            <button className="btn btn-main" onClick={() => window.location.reload()}>Reload</button>
          </div>
        </div>
      </div>
    );
  }
}
