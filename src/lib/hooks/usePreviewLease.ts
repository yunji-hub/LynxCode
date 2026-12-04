import { useEffect } from 'react';
import { isElectron } from '~/lib/electronBridge';

// Unique per document, including duplicated tabs; switching code/preview does not release it.
const clientId = typeof crypto !== 'undefined' ? crypto.randomUUID() : '';
let sequence = 0;

export function usePreviewLease(projectId: string | null | undefined) {
  useEffect(() => {
    if (!projectId || isElectron || !clientId) return;
    const url = `http://${window.location.hostname}:3001/preview-lease`;
    const payload = (release: boolean) => JSON.stringify({ projectId, clientId, sequence: ++sequence, release });
    const renew = () => { void fetch(url, { method: 'POST', body: payload(false), keepalive: true }).catch(() => {}); };
    const release = () => {
      const body = payload(true);
      if (!navigator.sendBeacon?.(url, body)) void fetch(url, { method: 'POST', body, keepalive: true }).catch(() => {});
    };
    const resume = () => renew();
    renew();
    const timer = setInterval(renew, 10000);
    window.addEventListener('pagehide', release);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', renew);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pagehide', release);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', renew);
      release();
    };
  }, [projectId]);
}
