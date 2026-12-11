import React, { useEffect, useState } from 'react';
import { getSyncStatus, refreshFromServer } from '../store/backend';
import { toast } from './ui/feedback';

const STALE_AFTER_MS = 60_000;

/** Shows whether changes have reached the server and fetches other people's changes. */
export const SyncStatusButton: React.FC = () => {
  const [status, setStatus] = useState(getSyncStatus);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const update = () => setStatus(getSyncStatus());
    const refreshWhenReturning = () => {
      const { lastSyncedAt, failed } = getSyncStatus();
      // A failed save is left on screen so the user can see what was not stored.
      if (document.visibilityState !== 'visible' || failed || Date.now() - lastSyncedAt < STALE_AFTER_MS) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      refreshFromServer().catch(error => console.error('Background refresh failed:', error));
    };
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (getSyncStatus().pending > 0) event.preventDefault();
    };
    window.addEventListener('sdm:sync', update);
    document.addEventListener('visibilitychange', refreshWhenReturning);
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => {
      window.removeEventListener('sdm:sync', update);
      document.removeEventListener('visibilitychange', refreshWhenReturning);
      window.removeEventListener('beforeunload', warnBeforeLeaving);
    };
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    try {
      if (await refreshFromServer()) {
        // Some screens hold their own copy of the data, so reload to show the latest everywhere.
        window.location.reload();
        return;
      }
      toast('Nothing to refresh yet. Wait for saving to finish.', 'info');
    } catch {
      toast('Could not reach the server.', 'danger');
    }
    setRefreshing(false);
  };

  const state = status.failed ? 'failed' : status.pending > 0 || refreshing ? 'busy' : 'ok';
  const label = state === 'failed' ? 'Not saved' : state === 'busy' ? 'Syncing…' : 'Saved';

  return (
    <button type="button" className="admin-sync" data-state={state} onClick={refresh} disabled={state === 'busy'} title="Get the latest data from the server">
      <i aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
};
