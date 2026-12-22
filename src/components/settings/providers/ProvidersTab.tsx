import React, { useEffect, useMemo, useState } from 'react';
import { Switch } from '~/components/ui/Switch';
import { useSettings } from '~/lib/hooks/useSettings';
import { LOCAL_PROVIDERS, URL_CONFIGURABLE_PROVIDERS } from '~/lib/stores/settings';
import type { IProviderConfig } from '~/types/model';
import { useTranslation } from 'react-i18next';
import styles from '../Settings.module.scss';

export default function ProvidersTab() {
  const { t } = useTranslation();
  const { providers, updateProviderSettings, isLocalModel } = useSettings();
  const [searchTerm, setSearchTerm] = useState('');

  const filteredProviders = useMemo(() => {
    let list: IProviderConfig[] = Object.entries(providers).map(([key, value]) => ({
      ...value,
      name: key,
    }));

    const keyword = searchTerm.trim().toLowerCase();

    if (keyword) {
      list = list.filter((provider) => provider.name.toLowerCase().includes(keyword));
    }

    if (!isLocalModel) {
      list = list.filter((provider) => !LOCAL_PROVIDERS.includes(provider.name));
    }

    return list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  }, [providers, searchTerm, isLocalModel]);

  const enabledCount = useMemo(() => filteredProviders.filter((item) => item.settings.enabled).length, [filteredProviders]);

  return (
    <div className={styles['panel']}>
      <div className={styles['panel-toolbar']}>
        <div className={styles['panel-search']}>
          <div className="i-ph:magnifying-glass" />
          <input
            type="text"
            placeholder={t('drawerMenuLeft.searchPlaceholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Search providers"
          />
        </div>
        <span className={styles['panel-count']}>
          {enabledCount} / {filteredProviders.length}
        </span>
      </div>

      {filteredProviders.length === 0 ? (
        <div className={styles['panel-empty']}>
          <div className="i-ph:plugs-connected text-[26px]" />
          <span>{t('noData')}</span>
        </div>
      ) : (
        <div className={styles['panel-list']}>
          {filteredProviders.map((provider) => (
            <div
              key={provider.name}
              className={styles['provider-item']}
              data-enabled={provider.settings.enabled ? 'true' : 'false'}
            >
              <div className={styles['provider-head']}>
                <div className={styles['provider-meta']}>
                  <span className={styles['provider-avatar']}>{provider.name.slice(0, 2).toUpperCase()}</span>
                  <div className={styles['provider-titles']}>
                    <span className={styles['provider-name']}>{provider.name}</span>
                    <span className={styles['provider-status']}>
                      {provider.settings.enabled ? t('settings.providers.enabled') : t('settings.providers.disabled')}
                    </span>
                  </div>
                </div>
                <Switch
                  className="ml-auto"
                  checked={provider.settings.enabled}
                  onCheckedChange={(enabled) => updateProviderSettings(provider.name, { ...provider.settings, enabled })}
                />
              </div>

              {URL_CONFIGURABLE_PROVIDERS.includes(provider.name) && provider.settings.enabled && (
                <div className={styles['provider-field']}>
                  <label htmlFor={`base-url-${provider.name}`}>{t('settings.providers.baseUrl')}</label>
                  <input
                    id={`base-url-${provider.name}`}
                    type="text"
                    value={provider.settings.baseUrl || ''}
                    onChange={(e) =>
                      updateProviderSettings(provider.name, { ...provider.settings, baseUrl: e.target.value })
                    }
                    placeholder={t('settings.providers.baseUrlPlaceholder', { name: provider.name })}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}