import { Component, type ReactNode } from 'react';
import { S } from '../strings';

/** Keeps a render error or a failed lazy chunk from leaving a blank screen: offers a reload. */
export class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('[notes] render failed', e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="toast" role="alert">
        {S.unexpected} <button type="button" onClick={() => location.reload()}>{S.reload}</button>
      </div>
    );
  }
}
