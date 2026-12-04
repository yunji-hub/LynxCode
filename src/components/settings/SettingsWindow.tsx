import * as RadixDialog from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { useState, type ReactElement } from 'react';
import { classNames } from '~/utils/classNames';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { IconButton } from '~/components/ui/IconButton';
import styles from './Settings.module.scss';
import ChatHistoryTab from './chat-history/ChatHistoryTab';
import ProvidersTab from './providers/ProvidersTab';
import { useSettings } from '~/lib/hooks/useSettings';
import FeaturesTab from './features/FeaturesTab';
import DebugTab from './debug/DebugTab';
import ConnectionsTab from './connections/ConnectionsTab';
import { useTranslation } from 'react-i18next';

interface SettingsProps {
  open: boolean;
  onClose: () => void;
}

type TabType = 'providers' | 'chat-history' | 'features' | 'connection' | 'debug';

export const SettingsWindow = ({ open, onClose }: SettingsProps) => {
  const { t } = useTranslation();
  const { debug } = useSettings();

  const [activeTab, setActiveTab] = useState<TabType>('providers');

  const tabs: { id: TabType; label: string; icon: string; component?: ReactElement }[] = [
    { id: 'providers', label: 'Providers', icon: 'i-ph:key', component: <ProvidersTab /> },
    {
      id: 'chat-history',
      label: t('settings.chatHistory.title'),
      icon: 'i-ph:chat-circle-dots',
      component: <ChatHistoryTab />,
    },
    { id: 'features', label: 'Features', icon: 'i-ph:star', component: <FeaturesTab /> },
    { id: 'connection', label: 'Connection', icon: 'i-ph:link', component: <ConnectionsTab /> },
    ...(debug
      ? [{ id: 'debug' as TabType, label: 'Debug Tab', icon: 'i-ph:bug', component: <DebugTab /> }]
      : []),
  ];

  const activeTabItem = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];

  return (
    <RadixDialog.Root open={open}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay asChild onClick={onClose}>
          <motion.div
            className="bg-black/50 fixed inset-0 z-max backdrop-blur-sm"
            initial="closed"
            animate="open"
            exit="closed"
            variants={dialogBackdropVariants}
          />
        </RadixDialog.Overlay>
        <RadixDialog.Content
          id="radix-dialog-content"
          asChild
          aria-describedby={undefined}
          onInteractOutside={(e) => {
            if (e.target instanceof HTMLElement && e.target.closest('.ant-image-preview')) {
              e.preventDefault();
            }
          }}
        >
          <motion.div
            className={classNames(
              styles['settings-window'],
              'fixed top-[50%] left-[50%] z-max w-[96vw] max-w-[1000px] h-[78vh] max-h-[720px] translate-x-[-50%] translate-y-[-50%] rounded-xl shadow-lg focus:outline-none overflow-hidden',
            )}
            initial="closed"
            animate="open"
            exit="closed"
            variants={dialogVariants}
          >
            <div className={styles['settings-layout']}>
              {/* 左侧导航 */}
              <aside className={styles['settings-sidebar']}>
                <div className={styles['settings-sidebar-header']}>
                  <div className={styles['settings-sidebar-icon']}>
                    <div className="i-ph:sliders-horizontal text-[18px]" />
                  </div>
                  <div className={styles['settings-sidebar-titles']}>
                    <DialogTitle className={styles['settings-sidebar-title']}>{t('help.settings')}</DialogTitle>
                    <span className={styles['settings-sidebar-subtitle']}>Settings</span>
                  </div>
                </div>

                <nav className={styles['settings-tabs']} role="tablist" aria-label="Settings tabs">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={classNames(styles['settings-tab'], activeTab === tab.id ? styles.active : '')}
                      id={tab.id}
                    >
                      <span className={styles['settings-tab-icon']}>
                        <div className={tab.icon} />
                      </span>
                      <span className={styles['settings-tab-label']}>{tab.label}</span>
                      {activeTab === tab.id && <div className={styles['settings-tab-indicator']} />}
                    </button>
                  ))}
                </nav>

                <div className={styles['settings-sidebar-footer']}>
                  <span className={styles['settings-sidebar-footer-dot']} />
                  Lynx Settings
                </div>
              </aside>

              {/* 右侧内容 */}
              <section className={styles['settings-content']}>
                <header className={styles['settings-content-header']}>
                  <div className={styles['settings-content-heading']}>
                    <span className={styles['settings-content-icon']}>
                      <div className={activeTabItem.icon} />
                    </span>
                    <div className={styles['settings-content-titles']}>
                      <h2 className={styles['settings-content-title']}>{activeTabItem.label}</h2>
                      <p className={styles['settings-content-desc']}>{t('settings.panelDesc')}</p>
                    </div>
                  </div>
                  <RadixDialog.Close asChild onClick={onClose}>
                    <IconButton
                      icon="i-ph:x"
                      title={t('buttons.cancel')}
                      position="left"
                      className={styles['settings-close']}
                    />
                  </RadixDialog.Close>
                </header>

                <div className={styles['settings-content-body']}>
                  <div key={activeTab} className={styles['settings-content-panel']}>
                    {activeTabItem.component}
                  </div>
                </div>
              </section>
            </div>
          </motion.div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};