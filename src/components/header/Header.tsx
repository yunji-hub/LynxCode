import { useStore } from '@nanostores/react';
import { useTranslation } from 'react-i18next';
import { classNames } from '~/utils/classNames';
import { chatStore } from '~/lib/stores/chat';
import { workbenchStore } from '~/lib/stores/workbench';
import { IconButton } from '~/components/ui/IconButton';
import { ModelSettingsButton } from '~/components/chat/ModelSettingsDialog';

export function Header() {
  const { t } = useTranslation();
  const chat = useStore(chatStore);
  const showWorkbench = useStore(workbenchStore.showWorkbench);

  return (
    <header
      className={classNames(
        'flex items-center justify-between px-1 sm:px-5 border-box border-b relative z-auto h-[var(--header-height)] min-h-[var(--header-height)]',
        {
          'border-transparent': !chat.started,
          'border-kiwi-elements-borderColor': chat.started,
        },
      )}
    >
      <div className="h-full flex items-center gap-1 sm:gap-4 z-logo text-kiwi-elements-textPrimary">
        <IconButton title={t('pageNavigation.history')} onClick={() => chatStore.setKey('openMenu', !chat.openMenu)}>
          <div className="i-ph:sidebar-simple-duotone text-xl" />
        </IconButton>

        <div className="flex items-start">
          <a href="/chat" className="flex items-center min-w-[26px] h-[26px]" id="product_home">
            <img
              src="/images/logo_light.png"
              alt={t('documentTitle')}
              className="w-auto h-[26px] inline-block dark:hidden"
            />
            <img
              src="/images/logo_dark.png"
              alt={t('documentTitle')}
              className="w-auto hidden h-[26px] dark:block"
            />
          </a>
        </div>
      </div>

      <div className="flex items-center gap-1">
        {chat.started && (
          <IconButton title={t('pageNavigation.workbench')} onClick={() => workbenchStore.setShowWorkbench(!showWorkbench)}>
            <div className="i-ph:code text-xl" />
          </IconButton>
        )}

        <ModelSettingsButton />
      </div>
    </header>
  );
}
