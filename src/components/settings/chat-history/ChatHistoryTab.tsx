import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { useStore } from '@nanostores/react';
import { toast } from 'react-toastify';
import * as RadixDialog from '@radix-ui/react-dialog';
import { db, deleteById, getAll } from '~/lib/persistence';
import { classNames } from '~/utils/classNames';
import styles from '~/components/settings/Settings.module.scss';
import { useTranslation } from 'react-i18next';
import { IconButton } from '~/components/ui/IconButton';

import { deleteAllChatProject } from '~/http/api';

export default function ChatHistoryTab() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const [delVisible, setDelVisible] = useState(false);
  const downloadAsJson = (data: any, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    // ✅ 避免闪动 + 屏幕外放置
    link.style.position = 'fixed';
    link.style.top = '-9999px';
    link.style.left = '-9999px';
    link.style.opacity = '0';

    document.body.appendChild(link);
    link.click();
    if (document.body.contains(link)) {
      document.body.removeChild(link);
    }
    URL.revokeObjectURL(url);
  };

  // 删除所有的对话
  const handleDeleteAllChats = async () => {
    setDelVisible(true);
  };

  const onDeleteConfirm = async () => {
    try {
      setIsDeleting(true);
      const res: any = await deleteAllChatProject();
      if (res.code === 200) {
        setDelVisible(false);
        window.location.href = '/chat';
        toast.success(t('settings.chatHistory.delAllSuccess'));
      } else {
        toast.error(res.message);
      }
    } catch (error) {
      toast.error(t('settings.chatHistory.delAllFailed'));
      console.error(error);
    } finally {
      setIsDeleting(false);
    }
  };

  // 导出所有的对话
  const handleExportAllChats = async () => {
    if (!db) {
      toast.error('Database is not available');
      return;
    }

    try {
      const allChats = await getAll(db);
      const exportData = {
        chats: allChats,
        exportDate: new Date().toISOString(),
      };

      downloadAsJson(exportData, `all-chats-${new Date().toISOString()}.json`);
      toast.success(t('settings.chatHistory.exportAllSuccess'));
    } catch (error) {
      toast.error(t('settings.chatHistory.exportAllFailed'));
      console.error(error);
    }
  };

  return (
    <>
      <div className={styles['panel']}>
        <div className={styles['section-head']}>
          <span className={styles['section-icon']}>
            <div className="i-ph:clock-counter-clockwise" />
          </span>
          <div>
            <h3 className={styles['section-title']}>{t('settings.chatHistory.title')}</h3>
            <p className={styles['section-desc']}>{t('settings.chatHistory.areaSubTitle')}</p>
          </div>
        </div>
        {/* 导出全部对话 */}
        {/* <button
          onClick={handleExportAllChats}
          className={classNames(
            'bg-kiwi-elements-button-primary-background',
            'rounded-lg px-4 py-2 mb-4 transition-colors duration-200',
            'hover:bg-kiwi-elements-button-primary-backgroundHover',
            'text-kiwi-elements-button-primary-text',
          )}
        >
          {t('settings.chatHistory.exportAll')}
        </button> */}

        <div
          className={classNames('text-kiwi-elements-textPrimary rounded-lg py-4 mb-4', styles['settings-danger-area'])}
        >
          <div className={styles['danger-head']}>
            <span className={styles['danger-icon']}>
              <div className="i-ph:warning" />
            </span>
            <div>
              <h4 className="font-semibold text-base m-0">{t('settings.chatHistory.areaTitle')}</h4>
              <p className="text-sm mt-1 mb-0">{t('settings.chatHistory.areaSubTitle')}</p>
            </div>
          </div>
          <button
            onClick={handleDeleteAllChats}
            disabled={isDeleting}
            className={classNames(
              'bg-kiwi-elements-button-danger-background',
              'rounded-lg px-4 py-2 transition-colors duration-200',
              isDeleting ? 'opacity-50 cursor-not-allowed' : 'hover:bg-kiwi-elements-button-danger-backgroundHover',
              'text-kiwi-elements-button-danger-text',
            )}
            id="product_dels"
          >
            {isDeleting ? t('settings.chatHistory.delAllPending') : t('settings.chatHistory.delAll')}
          </button>
        </div>
      </div>

      <RadixDialog.Root open={delVisible}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay asChild onClick={() => setDelVisible(false)}>
            <motion.div
              className="bg-black/50 fixed inset-0 z-max backdrop-blur-sm"
              initial="closed"
              animate="open"
              exit="closed"
              variants={dialogBackdropVariants}
            />
          </RadixDialog.Overlay>
          <RadixDialog.Content asChild>
            <motion.div
              className="fixed top-[50%] left-[50%] z-max max-h-[85vh] w-[50vw] max-w-[500px] translate-x-[-50%] translate-y-[-50%] border border-kiwi-elements-borderColor rounded-lg shadow-lg bg-kiwi-elements-background-depth-1 focus:outline-none overflow-hidden p-4 box-border"
              initial="closed"
              animate="open"
              exit="closed"
              variants={dialogVariants}
            >
              <div className="flex justify-between items-center">
                <RadixDialog.Close asChild onClick={() => setDelVisible(false)}>
                  <IconButton icon="i-ph:x" className="absolute top-[10px] right-[10px] focus:outline-none" />
                </RadixDialog.Close>

                <RadixDialog.Title className="text-base font-bold text-kiwi-elements-textPrimary">
                  {t('settings.chatHistory.delAll')}
                </RadixDialog.Title>
              </div>

              <div className="my-4">
                <h2 className="text-lg font-semibold text-kiwi-elements-button-danger-text">
                  {t('settings.chatHistory.delConfirm')}
                </h2>
              </div>
              <div className="flex my-4 flex gap-4 justify-end">
                <button
                  onClick={() => setDelVisible(false)}
                  className="px-4 py-1.5 rounded-lg bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundDefaultActive text-kiwi-elements-lynx-backgroundCancel  transition-colors transition-all flex items-center gap-2 "
                >
                  {/* <div className="i-ph:users"></div> */}
                  <span>{t('buttons.cancel')}</span>
                </button>
                <button
                  onClick={onDeleteConfirm}
                  className={classNames(
                    'px-4 py-1.5 rounded-lg bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text hover:bg-kiwi-elements-lynx-backgroundPrimaryActive transition-colors transition-all flex items-center gap-2',
                  )}
                >
                  {/* <div className="i-ph:credit-card-duotone"></div> */}
                  <span>{t('buttons.confirm')}</span>
                </button>
              </div>
            </motion.div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </>
  );
}
