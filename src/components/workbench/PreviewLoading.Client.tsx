import { useTranslation } from 'react-i18next';
import { useStore } from '@nanostores/react';

import { themeStore } from '~/lib/stores/theme';

interface PreviewLoadingClientProps {
  /** 项目启动后的 http 地址，未启动完成时为空 */
  address?: string;
}

const PreviewLoadingClient = ({ address }: PreviewLoadingClientProps) => {
  const { t } = useTranslation();
  const theme = useStore(themeStore);

  return (
    <div className="absolute w-full h-full bg-[#fff] dark:bg-[#000] z-10 flex items-center justify-center">
      <div className="flex flex-col items-center px-6">
        <div className="flex items-center justify-center">
          <img
            src={theme === 'light' ? '/images/preview_loading.gif' : '/images/preview_loading_dark.gif'}
            className="w-[100px] h-[100px]"
            alt={t('tooptip.previewLoading')}
          />
        </div>
        <div className="text-[#5A5D6D] text-[14px] flex justify-center items-center mt-[10px]">
          {t('tooptip.previewLoading')}
        </div>

        {/* 项目启动后的本地访问地址 */}
        {address ? (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <div className="text-[12px] text-[#8A8D9C]">{t('tree.previewAddress')}</div>
            <a
              href={address}
              target="_blank"
              rel="noopener noreferrer"
              className="max-w-[420px] truncate text-[13px] text-[#2563eb] hover:underline"
              title={address}
            >
              {address}
            </a>
          </div>
        ) : (
          <div className="mt-3 text-[12px] text-[#8A8D9C]">{t('tree.previewWaiting')}</div>
        )}
      </div>
    </div>
  );
};

export default PreviewLoadingClient;