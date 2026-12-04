import React from 'react';
import { Switch } from '~/components/ui/Switch';
import { useSettings } from '~/lib/hooks/useSettings';
import { useTranslation } from 'react-i18next';
import styles from '../Settings.module.scss';

export default function FeaturesTab() {
  const { t } = useTranslation();
  const { debug, enableDebugMode, isLocalModel, enableLocalModels } = useSettings();

  return (
    <div className={styles['panel']}>
      <div className={styles['section']}>
        <div className={styles['section-head']}>
          <span className={styles['section-icon']}>
            <div className="i-ph:sliders" />
          </span>
          <div>
            <h3 className={styles['section-title']}>{t('settings.features.optional')}</h3>
            <p className={styles['section-desc']}>{t('settings.features.optionalDesc')}</p>
          </div>
        </div>

        <div className={styles['option-row']}>
          <div className={styles['option-text']}>
            <span className={styles['option-title']}>{t('settings.features.debugInfo')}</span>
            <span className={styles['option-desc']}>{t('settings.features.debugInfoDesc')}</span>
          </div>
          <Switch className="ml-auto" checked={debug} onCheckedChange={enableDebugMode} />
        </div>
      </div>

      <div className={styles['section']}>
        <div className={styles['section-head']}>
          <span className={styles['section-icon']}>
            <div className="i-ph:flask" />
          </span>
          <div>
            <h3 className={styles['section-title']}>{t('settings.features.experimental')}</h3>
            <p className={styles['section-desc']}>{t('settings.features.experimentalDesc')}</p>
          </div>
        </div>

        <div className={styles['option-row']}>
          <div className={styles['option-text']}>
            <span className={styles['option-title']}>{t('settings.features.localModels')}</span>
            <span className={styles['option-desc']}>{t('settings.features.localModelsDesc')}</span>
          </div>
          <Switch className="ml-auto" checked={isLocalModel} onCheckedChange={enableLocalModels} />
        </div>
      </div>
    </div>
  );
}