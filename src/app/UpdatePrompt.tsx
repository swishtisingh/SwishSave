import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/ui/Button';

/** Offers a new version instead of reloading while something is being typed. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="page fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-md items-center gap-2 rounded-card bg-surface p-3 pl-5 shadow-xl ring-1 ring-line md:bottom-6"
    >
      <p className="flex-1 text-sm font-medium">A new version is ready.</p>
      <Button size="sm" variant="plain" onClick={() => setNeedRefresh(false)}>
        Later
      </Button>
      <Button size="sm" onClick={() => void updateServiceWorker(true)}>
        Update
      </Button>
    </div>
  );
}
