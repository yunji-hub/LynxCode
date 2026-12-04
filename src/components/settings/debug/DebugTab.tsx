import React, { useCallback, useEffect, useState } from 'react';
import { useSettings } from '~/lib/hooks/useSettings';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import commit from '~/commit.json';
import styles from '../Settings.module.scss';

const versionHash = commit.commit; // Get the version hash from commit.json

export default function DebugTab() {
  const { t } = useTranslation();
  const { providers } = useSettings();
  const [activeProviders, setActiveProviders] = useState<string[]>([]);

  useEffect(() => {
    setActiveProviders(
      Object.entries(providers)
        .filter(([_key, provider]) => provider.settings.enabled)
        .map(([_key, provider]) => provider.name),
    );
  }, [providers]);

  const handleCopyToClipboard = useCallback(() => {
    const debugInfo = {
      OS: navigator.platform,
      Browser: navigator.userAgent,
      ActiveFeatures: activeProviders,
      BaseURLs: {
        Ollama: process.env.REACT_APP_OLLAMA_URL,
        OpenAI: process.env.REACT_APP_OPENAI_URL,
        LMStudio: process.env.REACT_APP_LM_STUDIO_URL,
      },
      Version: versionHash,
    };

    navigator.clipboard.writeText(JSON.stringify(debugInfo, null, 2)).then(() => {
      toast.success(t('settings.debug.copied'));
    });
  }, [activeProviders, t]);

  const infoRows: { label: string; value: string }[] = [
    { label: t('settings.debug.os'), value: navigator.platform },
    { label: t('settings.debug.browser'), value: navigator.userAgent },
    { label: t('settings.debug.version'), value: versionHash },
  ];

  const baseUrls: { label: string; value?: string }[] = [
    { label: 'Ollama', value: process.env.REACT_APP_OLLAMA_URL },
    { label: 'OpenAI', value: process.env.REACT_APP_OPENAI_URL },
    { label: 'LM Studio', value: process.env.REACT_APP_LM_STUDIO_URL },
  ];

  return (
    <div className={styles['panel']}>
      <div className={styles['section']}>
        <div className={styles['section-head']}>
          <span className={styles['section-icon']}>
            <div className="i-ph:info" />
          </span>
          <div>
            <h3 className={styles['section-title']}>{t('settings.debug.systemInfo')}</h3>
            <p className={styles['section-desc']}>{t('settings.debug.systemInfoDesc')}</p>
          </div>
          <button type="button" className={styles['btn-secondary']} onClick={handleCopyToClipboard}>
            <div className="i-ph:copy" />
            {t('settings.debug.copy')}
          </button>
        </div>

        <div className={styles['info-table']}>
          {infoRows.map((row) => (
            <div key={row.label} className={styles['info-row']}>
              <span className={styles['info-label']}>{row.label}</span>
              <span className={styles['info-value']} title={row.value}>
                {row.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className={styles['section']}>
        <div className={styles['section-head']}>
          <span className={styles['section-icon']}>
            <div className="i-ph:plugs-connected" />
          </span>
          <div>
            <h3 className={styles['section-title']}>{t('settings.debug.activeFeatures')}</h3>
            <p className={styles['section-desc']}>{t('settings.debug.activeFeaturesDesc')}</p>
          </div>
        </div>

        {activeProviders.length === 0 ? (
          <div className={styles['panel-empty']}>
            <div className="i-ph:plugs text-[26px]" />
            <span>{t('noData')}</span>
          </div>
        ) : (
          <div className={styles['tag-list']}>
            {activeProviders.map((name) => (
              <span key={name} className={styles['tag']}>
                {name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className={styles['section']}>
        <div className={styles['section-head']}>
          <span className={styles['section-icon']}>
            <div className="i-ph:link-simple" />
          </span>
          <div>
            <h3 className={styles['section-title']}>{t('settings.debug.baseUrls')}</h3>
            <p className={styles['section-desc']}>{t('settings.debug.baseUrlsDesc')}</p>
          </div>
        </div>

        <div className={styles['info-table']}>
          {baseUrls.map((row) => (
            <div key={row.label} className={styles['info-row']}>
              <span className={styles['info-label']}>{row.label}</span>
              <span className={styles['info-value']} title={row.value || '-'}>
                {row.value || '-'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}