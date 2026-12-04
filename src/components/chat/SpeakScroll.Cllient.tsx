import { useStore } from '@nanostores/react';
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { advertisementList } from '~/http/api';
import { workbenchStore } from '~/lib/stores/workbench';
import { classNames } from '~/utils/classNames';

interface AnnouncementItem {
  advertisementId: string | number;
  content?: string;
  url?: string;
  startTime?: string;
  endTime?: string;
  remark?: string;
}

export default function SpeakScrollCllient() {
  const { t } = useTranslation();
  const timer = useRef<any>(null);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const [list, setList] = useState<AnnouncementItem[]>([]);

  const getAnnouncementList = async () => {
    const res: any = await advertisementList();
    if (res.code === 200) {
      setList(res.data);
    }
  };

  const onClose = () => {
    clearInterval(timer.current);
    setVisible(false);
  };

  // ✅ 所有 Hooks 集中在顶部执行
  useEffect(() => {
    if (!list.length || !visible) {
      clearInterval(timer.current);
      return;
    }
    timer.current = setInterval(() => {
      setIndex((i) => (i + 1) % list.length);
    }, 8000);
    return () => clearInterval(timer.current);
  }, [list.length, visible]);

  useEffect(() => {
    if (workbenchStore.siteUUID) {
      getAnnouncementList();
    }
  }, [workbenchStore.siteUUID]);

  // ✅ 计算逻辑可以放在中间
  const current = list[index];

  // ✅ 最后统一进行条件判断和 Return
  if (!workbenchStore.siteUUID || list.length === 0) {
    return null;
  }

  return (
    <div className="shrink-0 px-2 sm:px-4 box-border">
      <div
        className={classNames(
          'flex items-center justify-between h-[36px] sm:h-[40px] px-2 border border-[rgba(36,99,235,0.10)] rounded-lg bg-[rgba(37,99,235,0.06)]',
          'transition-all duration-300',
          {
            'w-full': visible,
            'inline-flex cursor-pointer': !visible,
          },
        )}
        id="announcement-open"
        onClick={() => {
          if (!visible) setVisible(!visible);
        }}
      >
        {/* 左侧图标 */}
        <div className="flex shrink-0 w-[16px] text-[#2563eb] dark:text-[#fff]">
          <div className="i-ph:lightbulb-filament-fill text-[16px]"></div>
        </div>

        <div
          className={classNames('overflow-hidden transition-all duration-300 ease-in-out', {
            'w-0': !visible,
            'flex-1': visible,
          })}
        >
          <div
            className={classNames('flex justify-between items-center w-full transition-opacity duration-200', {
              'opacity-0': !visible,
              'opacity-100 delay-300': visible,
            })}
          >
            {/* 中间内容 */}
            <div className="flex-1 mx-2 overflow-hidden">
              <div className="truncate leading-[20px]">
                {current?.url ? (
                  <a
                    href={current.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[13px] text-[#313854] hover:text-[#2563eb] dark:text-[#999] dark:hover:text-[#999] transition-colors"
                    id={`announcement-link-${current.advertisementId}`}
                  >
                    {current.content}
                  </a>
                ) : (
                  <span className="text-[13px] text-[#313854] dark:text-[#999]">{current?.content}</span>
                )}
              </div>
            </div>

            {/* 右侧关闭按钮 */}
            <button
              onClick={onClose}
              className="flex shrink-0 w-[16px] text-[#313854] hover:text-[#2563eb] transition-colors bg-transparent"
              aria-label="关闭"
              id="announcement-close"
            >
              <span className="i-ph:x-bold text-[16px] text-[#b3b8cd]"></span>
            </button>
          </div>
        </div>

        <div
          className={classNames('overflow-hidden transition-all duration-300 ease-in-out', {
            'w-0': visible,
            'flex-1': !visible,
          })}
        >
          <div
            className={classNames('flex items-center w-full transition-opacity duration-200', {
              'opacity-0': visible,
              'opacity-100 delay-300': !visible,
            })}
          >
            <div className="flex-1 mx-2 text-[13px] text-[#666] dark:text-[#aaa] overflow-hidden whitespace-nowrap">
              {t('tips.speakScrollTips')}
            </div>
            <div className="i-ph:caret-double-right text-[16px] text-[#666] dark:text-[#656565]"></div>
          </div>
        </div>
      </div>
    </div>
  );
}
