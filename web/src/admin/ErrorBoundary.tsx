import React from 'react';

/** Keeps a crash on one screen from blanking the whole workspace. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Admin screen failed to render:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="ui-card ui-empty">
        <p>This screen could not be shown.</p>
        <span>{this.state.error.message}</span>
        <button type="button" className="admin-button admin-button-primary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
