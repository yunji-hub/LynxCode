import { useParams } from 'react-router-dom';
import { getFirstProjectPrompt } from '~/lib/persistence/projectTitle';
import { classNames } from '~/utils/classNames';
import * as Dialog from '@radix-ui/react-dialog';
import { isManage, type ChatHistoryItem } from '~/lib/persistence';
import WithTooltip from '~/components/ui/Tooltip';
import { useEditChatDescription } from '~/lib/hooks';
import { forwardRef, useMemo, useState } from 'react';
import {
  authStore,
  setMemberShipType,
  setMemberShipVisible,
  setRiskOpenVisible,
  setTaskViaible,
  updateTaskInformations,
  setProjectViewLimitVisible,
} from '~/lib/stores/auth';

import MoreTreeList from './MoreTreeList';
import ChatActionButton from './ChatActionButton';

import { useTranslation } from 'react-i18next';
import { use } from 'i18next';
import { Tooltip } from 'antd';
import usePermissions from '~/lib/hooks/usePermissions';
import {
  CODE_PLAN_FREE,
  DAYS7,
  CODE_PLAN_QUARTER,
  CODE_PLAN_TASTE,
  CODE_PLAN_PRO,
  CODE_PLAN_ADVANCE,
  CODE_PLAN_PERMIUM,
  CODE_PLAN_ENTERPRISE,
} from '~/utils/recharge';
import { callFlutterNoticeHandler } from '~/utils/appRun';
import { useStore } from '@nanostores/react';
import setCookitDomain from '~/utils/cookieDomain';

interface HistoryItemProps {
  item: ChatHistoryItem;
  hoverUUID: string | null;
  setHoverUUID: (uuid: string | null) => void;
  hoverUUUIDTimeout: any;
  onDelete?: (event: React.UIEvent) => void;
  onDuplicate?: (id: string) => void;
  exportChat?: (id?: string) => void;
  projectIndex: number;
  projectViewLimitData: any;
}

export function HistoryItem({
  item,
  hoverUUID,
  setHoverUUID,
  hoverUUUIDTimeout,
  onDelete,
  onDuplicate,
  exportChat,
  projectIndex,
  projectViewLimitData,
}: HistoryItemProps) {
  const locales = import.meta.env.VITE_BASE_LOCALES;
  const { id: uuid } = useParams();

  /*
   * 本地持久化的项目记录没有 uuid 字段（只有 id / urlId / currentUUID），
   * 直接拼 item.uuid 会生成 /chat/undefined，点击后无法定位到项目。
   * 这里按优先级回退到真实可用的项目标识。
   */
  const projectUUID: string = item.uuid || (item as any).currentUUID || item.urlId || item.id;
  const isActiveChat = uuid === projectUUID;

  const [isPriview, setIsPriview] = useState(false);

  useMemo(() => {
    if (item && item?.isManage <= 1) {
      if ([2, 4].includes(item.status)) {
        setIsPriview(true);
      }
    }
  }, [item]);

  const { t } = useTranslation();

  const auth = useStore(authStore);
  const { member } = usePermissions();

  const checkProjectViewLimit = () => {
    if (!projectViewLimitData) return false;

    // 根据会员等级确定查看限制
    let raw: any;
    if (member === CODE_PLAN_FREE) {
      raw = projectViewLimitData.freeLimit;
    } else if ([CODE_PLAN_QUARTER, CODE_PLAN_TASTE].includes(member)) {
      raw = projectViewLimitData.quarterLimit;
    } else if ([CODE_PLAN_PRO, CODE_PLAN_ADVANCE].includes(member)) {
      raw = projectViewLimitData.proLimit;
    } else if ([CODE_PLAN_PERMIUM, CODE_PLAN_ENTERPRISE].includes(member)) {
      raw = projectViewLimitData.lifetimeLimit;
    } else {
      return false;
    }

    const limit = Number(raw);
    // 限制为0或无效值 → 无限制
    if (limit <= 0 || isNaN(limit)) return false;

    // 索引从0开始，索引 >= limit 时超出限制
    return projectIndex >= limit;
  };

  const { editing, handleChange, handleBlur, handleSubmit, handleKeyDown, currentDescription, toggleEditMode } =
    useEditChatDescription({
      initialDescription: item.title,
      customProjectId: item.projectId,
      syncWithGlobalStore: isActiveChat,
    });

  const renderDescriptionForm = (
    <form onSubmit={handleSubmit} className="flex-1 flex items-center">
      <input
        type="text"
        className="py-2 flex-1 bg-kiwi-elements-background-depth-1 text-kiwi-elements-textPrimary rounded px-2 mr-2"
        autoFocus
        value={currentDescription}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
      <button
        type="submit"
        className="i-ph:check scale-110 hover:text-kiwi-elements-item-contentAccent"
        onMouseDown={handleSubmit}
      />
    </form>
  );

  // 生成状态
  const RenderStatus = () => {
    let renderText = null;
    if (item.status === 0) {
      renderText = t('chatStatus.process');
    } else if (item.status === 1) {
      renderText = t('chatStatus.failed');
    } else if (item.status === 2) {
      renderText = t('chatStatus.success');
    }
    if (item.status === 2) return null;
    return (
      <div
        className={classNames('mr-1.5 px-1 rounded text-sm', {
          'text-kiwi-elements-generator-text bg-kiwi-elements-generator-bg': item.status === 0,
          'bg-kiwi-elements-button-danger-background text-kiwi-elements-button-danger-text': item.status === 1,
          'bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text opacity-80': item.status === 2,
        })}
      >
        {renderText}
      </div>
    );
  };

  return (
    <div
      key={item.id}
      className={classNames(
        'group rounded-md overflow-hidden flex justify-between items-center pl-[12px] pr-[5px] py-[10px] relative',
        'text-[#525252] hover:text-[#000] hover:bg-[#F2F3F3] dark:text-[#B0B0B0] dark:hover:text-[#fff] dark:hover:bg-[#323232]',
        {
          '[&&]:text-kiwi-elements-textPrimary bg-kiwi-elements-background-depth-5': isActiveChat,
          'bg-[#F2F3F3] dark:bg-[#323232]': !!hoverUUID && projectUUID === hoverUUID,
        },
      )}
    >
      {editing ? (
        renderDescriptionForm
      ) : (
        <a
          href={`/chat/${encodeURIComponent(projectUUID)}`}
          title={getFirstProjectPrompt(item.messages) || item.title}
          className={classNames('flex justify-between w-full relative truncate block gap-1 text-[14px] leading-[20px]')}
          id={item.status === 1 ? `product_createfail_${projectUUID}` : `product_history_${projectUUID}`}
          data-track="false"
          onClick={(ev) => {
            // IndexedDB records have no cloud membership or task-status restrictions.
            if ((item as ChatHistoryItem & { localHistory?: boolean }).localHistory) {
              ev.preventDefault();
              window.location.assign(`/chat/${encodeURIComponent(projectUUID)}`);
              return;
            }

            // 检查项目查看限制
            if (checkProjectViewLimit()) {
              ev.preventDefault();
              setProjectViewLimitVisible(true);
              return false;
            }

            if (item.expired) {
              setMemberShipType('member');
              setMemberShipVisible(true);
              if (auth.window === 'app') {
                callFlutterNoticeHandler({ type: 'memberProjectExpired' });
              }
              ev.preventDefault();
              return false;
            }

            if (member === CODE_PLAN_FREE) {
              const currentTime = Date.now();
              const createTime = item.createTime;

              if (currentTime - createTime >= DAYS7) {
                setMemberShipType('member');
                setMemberShipVisible(true);
                if (auth.window === 'app') {
                  callFlutterNoticeHandler({ type: 'memberProjectExpired' });
                }
                ev.preventDefault();
                return false;
              }
            }

            if (projectUUID === uuid) {
              ev.preventDefault();
              return false;
            }
            if (item?.risk === 3) {
              ev.preventDefault();
              setRiskOpenVisible(true);
              return false;
            }

            if (item.status !== 2) {
              if (item.status === 0) {
                updateTaskInformations({ title: t('chatStatus.process'), content: t('chatStatus.waitingProcess') });
                setTaskViaible(true);
                ev.preventDefault();
                return false;
              } else if (item.status === 1) {
                // updateTaskInformations({ title: t('chatStatus.failed'), content: t('chatStatus.waitingFailed') });
                // setTaskViaible(true);
              }
            }
          }}
        >
          {item.isManage > 0 && (
            <>
              <div className="flex items-center">
                {item.isManage === 1 && (
                  <WithTooltip tooltip={'DeepBase'}>
                    <div className="bg-[#E9EFFD] dark:bg-[#2E3038] w-[20px] h-[18px] rounded-[4px] text-center leading-[18px] text-[#2563EB] dark:text-[#3093FF] text-[11px] font-bold">
                      Db
                    </div>
                  </WithTooltip>
                )}
                {item.isManage === 2 && (
                  <div className="bg-[#F5E9FB] dark:bg-[#2E3038] w-[20px] h-[18px] rounded-[4px] text-center leading-[18px] text-[#2563EB] dark:text-[#D44CEB] text-[11px] font-bold">
                    Py
                  </div>
                )}
              </div>
            </>
          )}
          <div className="flex-1 flex items-center truncate gap-[6px] pr-[6px] box-border">
            {/* 项目名称 */}
            <span className="truncate text-[14px] leading-[20px]">{currentDescription}{(item as any).nameSuffix}</span>
            {/* 是否禁用 */}
            {item?.risk === 3 && (
              <WithTooltip tooltip={t('risk.forbidden')}>
                <span className="i-ph:prohibit text-[#FF2D2D] shrink-0 w-[16px] h-[16px]"></span>
              </WithTooltip>
            )}
            {/* 分享 - 从哪来的 */}
            {item.fromType > 0 && (
              <WithTooltip tooltip={item.fromType === 3 ? t('share.sharecCommunity') : t('share.listProject')}>
                <span className="shrink-0 w-[16px] h-[16px]">
                  <img
                    src={
                      item.fromType === 3
                        ? '/images/history/icon_source_community.png'
                        : '/images/history/icon_source_share.png'
                    }
                  />
                </span>
              </WithTooltip>
            )}
          </div>
          {/* bg-gradient-to-l from-kiwi-elements-background-depth-5 group-hover:from-kiwi-elements-background-depth-5 下面的渐变背景 */}
          <div
            className={classNames(
              'flex max-w-5/12 right-0 z-10 top-0 bottom-0 box-content to-transparent flex items-center justify-end group-hover:from-99%',
              { 'from-kiwi-elements-background-depth-3 ': isActiveChat },
            )}
          >
            <RenderStatus />
            <div
              className={classNames(
                'flex items-center py-1 gap-2 text-kiwi-elements-textSecondary opacity-0 group-hover:opacity-100 transition-opacity',
                { 'opacity-100': !!hoverUUID && projectUUID === hoverUUID },
              )}
            >
              {/* 导出 */}
              {/* <ChatActionButton
                toolTipContent={t('tooptip.exportChat')}
                icon="i-ph:download-simple"
                onClick={(event) => {
                  event.preventDefault();
                  exportChat(item.id);
                }}
              /> */}
              {/* 复制 */}
              {/* {onDuplicate && (
                <ChatActionButton
                  toolTipContent={t('tooptip.duplicateChat')}
                  icon="i-ph:copy"
                  onClick={() => onDuplicate?.(item.id)}
                />
              )} */}
              {/* 重命名 */}
              <ChatActionButton
                toolTipContent={t('tooptip.renameChat')}
                icon="i-ph:pencil-fill"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  toggleEditMode();
                }}
                className="m-0!"
                id={`product_edit_${item.uuid}`}
              />
              {/* 删除 */}
              {/* <Dialog.Trigger asChild>
                <ChatActionButton
                  toolTipContent={t('tooptip.deleteChat')}
                  icon="i-ph:trash"
                  className="[&&]:hover:text-kiwi-elements-button-danger-text m-0!"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onDelete?.(event);
                  }}
                  id={`product_del_${item.uuid}`}
                />
              </Dialog.Trigger> */}
              {/* 预览 */}
              {isPriview && (
                <ChatActionButton
                  toolTipContent={
                    item.status === 0
                      ? t('tooptip.previewLoading')
                      : item.status === 4 && item.risk !== 3
                        ? t('tree.preview')
                        : t('tree.noPreview')
                  }
                  icon="i-ph:eye text-[#888] hover:text-[#2563EB] dark:text-[#aaa] dark:hover:text-[#fff] disabled:cursor-not-allowed"
                  disabled={item.status !== 4 || item.risk === 3}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();

                    let url = '';
                    if (import.meta.env.MODE === 'development') {
                      // 本地调式环境
                      if (locales) {
                        url = `http://${projectUUID}.lynxcode.example.com`;
                      } else {
                        url = `https://${projectUUID}.test.lynx.example.com/`;
                      }
                    } else {
                      if (locales) {
                        // 测试环境
                        if (window.origin.includes('lynxcode.example.com/')) {
                          url = `https://${projectUUID}.lynxcode.example.com/`;
                        } else {
                          // 生产环境
                          url = `https://${projectUUID}.auto${setCookitDomain().domain}/`;
                        }
                      } else {
                        // 测试环境
                        if (window.origin.includes('test.lynx.example')) {
                          url = `https://${projectUUID}.test.lynx.example.com/`;
                        } else {
                          // 生产环境
                          url = `https://${projectUUID}.auto${setCookitDomain().domain}/`;
                        }
                      }
                    }
                    window.open(url);
                  }}
                  className="m-0! text-[16px]"
                  id={`product_preview_${projectUUID}`}
                />
              )}

              <MoreTreeList
                uuid={projectUUID}
                hoverUUID={hoverUUID}
                setHoverUUID={setHoverUUID}
                hoverUUUIDTimeout={hoverUUUIDTimeout}
                key={projectUUID}
                onRename={(event: any) => {
                  event.preventDefault();
                  event.stopPropagation();
                  toggleEditMode();
                }}
                onDelete={(event: any) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onDelete?.(event);
                }}
              />
            </div>
          </div>
        </a>
      )}
    </div>
  );
}
