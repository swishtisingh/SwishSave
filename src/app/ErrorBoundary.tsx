import { Component, type ReactNode } from 'react';
import { Button } from '@/ui/Button';

/** Replaces a blank screen after an unexpected fault. Saved data is not affected. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-sm p-8 pt-24 text-center">
        <h1 className="text-xl font-bold">This screen ran into a problem</h1>
        <p className="mt-3 mb-6 text-muted">
          Everything you've saved is still on this device. Reload to carry on.
        </p>
        <Button
          onClick={() => {
            location.hash = '';
            location.reload();
          }}
        >
          Reload SwishSave
        </Button>
      </main>
    );
  }
}
