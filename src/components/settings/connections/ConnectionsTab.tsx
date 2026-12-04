import React, { useState } from 'react';
import { toast } from 'react-toastify';
import Cookies from 'js-cookie';
import { useTranslation } from 'react-i18next';
import styles from '../Settings.module.scss';

export default function ConnectionsTab() {
  const { t } = useTranslation();
  const [githubUsername, setGithubUsername] = useState(Cookies.get('githubUsername') || '');
  const [githubToken, setGithubToken] = useState(Cookies.get('githubToken') || '');
  const [showToken, setShowToken] = useState(false);

  const handleSaveConnection = () => {
    Cookies.set('githubUsername', githubUsername);
    Cookies.set('githubToken', githubToken);
    toast.success(t('settings.connections.saved'));
  };

  return (
    <div className={styles['panel']}>
      <div className={styles['section']}>
        <div className={styles['section-head']}>
          <span className={styles['section-icon']}>
            <div className="i-ph:github-logo" />
          </span>
          <div>
            <h3 className={styles['section-title']}>{t('settings.connections.title')}</h3>
            <p className={styles['section-desc']}>{t('settings.connections.desc')}</p>
          </div>
        </div>

        <div className={styles['form-grid']}>
          <div className={styles['form-field']}>
            <label htmlFor="github-username">{t('settings.connections.username')}</label>
            <input
              id="github-username"
              type="text"
              value={githubUsername}
              onChange={(e) => setGithubUsername(e.target.value)}
              placeholder={t('settings.connections.usernamePlaceholder')}
            />
          </div>

          <div className={styles['form-field']}>
            <label htmlFor="github-token">{t('settings.connections.token')}</label>
            <div className={styles['input-with-action']}>
              <input
                id="github-token"
                type={showToken ? 'text' : 'password'}
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder={t('settings.connections.tokenPlaceholder')}
              />
              <button
                type="button"
                className={styles['input-action']}
                onClick={() => setShowToken((prev) => !prev)}
                aria-label={showToken ? 'Hide token' : 'Show token'}
              >
                <div className={showToken ? 'i-ph:eye-slash' : 'i-ph:eye'} />
              </button>
            </div>
          </div>
        </div>

        <div className={styles['form-actions']}>
          <button type="button" className={styles['btn-primary']} onClick={handleSaveConnection}>
            <div className="i-ph:check" />
            {t('settings.connections.save')}
          </button>
        </div>
      </div>
    </div>
  );
}