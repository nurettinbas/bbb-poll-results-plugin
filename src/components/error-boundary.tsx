import * as React from 'react';
import { pluginLogger } from 'bigbluebutton-html-plugin-sdk';

interface State {
  failed: boolean;
}

/** A plugin error must never take BBB down; the plugin UI just disappears. */
export class ErrorBoundary extends React.Component<{ children?: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    // Error name only: messages may contain user content.
    const name = error instanceof Error ? error.name : typeof error;
    pluginLogger.error(`bbb-poll-results-plugin: render failed (${name})`);
  }

  render(): React.ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
