import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { electronAPI } from '~/lib/electronBridge';
import { useStore } from '@nanostores/react';
import { workspaceDirStore } from '~/lib/stores/workspaceDir';

export function ProjectLocation({ siteUUID }: { siteUUID: string | null }) {
  const { t } = useTranslation();
  const workspace = useStore(workspaceDirStore);
  const [location, setLocation] = useState('');
  useEffect(() => {
    let active = true;
    setLocation('');
    const refresh = () => {
      if (!siteUUID || !electronAPI) return;
      void electronAPI.getProjectDir(siteUUID).then((dir) => {
        if (active) setLocation(dir);
      }).catch(() => { if (active) setLocation(''); });
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [siteUUID, workspace.dir]);
  if (!location || !siteUUID) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 px-3 pt-2 pb-1 text-xs text-kiwi-elements-textTertiary">
      <span aria-hidden="true" className="i-ph:folder-simple-duotone w-4 h-4 shrink-0" />
      <span className="sr-only">{t('projectLocation.label')}</span>
      <span className="truncate select-text flex-1 min-w-0 leading-6" title={location}>{location}</span>
      <button type="button" title={t('projectLocation.copy')} aria-label={t('projectLocation.copy')} className="shrink-0 flex items-center justify-center w-7 h-7 rounded-md hover:bg-kiwi-elements-background-depth-3 hover:text-kiwi-elements-textPrimary transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => { void navigator.clipboard.writeText(location).catch(() => toast.error(t('projectLocation.failed'))); }}><span aria-hidden="true" className="i-ph:copy-simple w-4 h-4" /></button>
      <button type="button" title={t('projectLocation.open')} aria-label={t('projectLocation.open')} className="shrink-0 flex items-center justify-center w-7 h-7 rounded-md hover:bg-kiwi-elements-background-depth-3 hover:text-kiwi-elements-textPrimary transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => { void electronAPI?.openProjectDir(siteUUID).catch(() => toast.error(t('projectLocation.failed'))); }}><span aria-hidden="true" className="i-ph:folder-open w-4 h-4" /></button>
    </div>
  );
}
