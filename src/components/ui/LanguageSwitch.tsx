import { useTranslation } from 'react-i18next';
import styles from './LanguageSwitch.module.scss';

export function LanguageSwitch() {
  const { i18n } = useTranslation();
  const language = i18n.language.startsWith('zh') ? 'zh_CN' : 'en_US';

  return (
    <button
      type="button"
      className={styles.trigger}
      aria-label={language === 'zh_CN' ? '切换为 English' : 'Switch to 简体中文'}
      title={language === 'zh_CN' ? '切换为 English' : 'Switch to 简体中文'}
      onClick={() => { void i18n.changeLanguage(language === 'zh_CN' ? 'en_US' : 'zh_CN'); }}
    >
      <span className="i-ph:globe text-base" aria-hidden="true" />
      <span className={styles.code}>{language === 'zh_CN' ? 'ZH' : 'EN'}</span>
    </button>
  );
}
