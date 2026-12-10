import { motion, type Variants } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import { Dialog, DialogButton, DialogDescription, DialogRoot, DialogTitle } from '~/components/ui/Dialog';
import { ThemeSwitch } from '~/components/ui/ThemeSwitch';
import { LanguageSwitch } from '~/components/ui/LanguageSwitch';
import { SettingsWindow } from '~/components/settings/SettingsWindow';
import { projectId, db, getAll, deleteById, type ChatHistoryItem, useChatHistory } from '~/lib/persistence';
import { cubicEasingFn } from '~/utils/easings';
import { logger } from '~/utils/logger';
import { HistoryItem } from './HistoryItem';
import { binDates } from './date-binning';
import { debounce } from '~/utils/debounce';
import { authStore, userCenterOpen, updateUserCenterOpen, updateUserCenterType } from '~/lib/stores/auth';
import { chatStore } from '~/lib/stores/chat';
import { useStore } from '@nanostores/react';

import { useTranslation } from 'react-i18next';
import { getChatProjectList, deleteChatProject, getProjectLimit } from '~/http/api';
import { classNames } from '~/utils/classNames';
import PresetDefaultLoading from '../presetDefault/PresetDefault.Loading';
import { setProjectViewLimit } from '~/lib/stores/auth';
import { startNewChat, NEW_CHAT_EVENT } from '~/lib/utils/newChat';
const menuVariants = {
  closed: {
    opacity: 0,
    visibility: 'hidden',
    left: '-150px',
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
  open: {
    opacity: 1,
    visibility: 'initial',
    left: 0,
    transition: {
      duration: 0.2,
      ease: cubicEasingFn,
    },
  },
} satisfies Variants;

type DialogContent = { type: 'delete'; item: ChatHistoryItem } | null;

export const Menu = () => {
  const auth = useStore(authStore);
  const chat = useStore(chatStore);
  const hoverUUUIDTimeout = useRef<any>(null);

  // const { duplicateCurrentChat, exportChat } = useChatHistory();
  const menuRef = useRef<HTMLDivElement>(null);
  const maxRef = useRef<Boolean>(false);
  const [list, setList] = useState<ChatHistoryItem[] | any>([]);
  const [open, setOpen] = useState(chat.openMenu);
  const [dialogContent, setDialogContent] = useState<DialogContent>(null);
  const isSettingsOpen = useStore(userCenterOpen);
  const [hoverUUID, setHoverUUID] = useState<string | null>(null);
  const [projectViewLimitData, setProjectViewLimitData] = useState<any>(null);

  const { t } = useTranslation();

  // 新增状态变量
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [searchValue, setSearchValue] = useState('');
  const pageSize = 15;
  const [isLoading, setIsLoading] = useState(false);
  const [autoLoadCount, setAutoLoadCount] = useState(0); // 自动加载次数
  const historyRequest = useRef(0);

  const loadEntries = async () => {
    const request = ++historyRequest.current;
    setIsLoading(true);
    try {
      if (db) {
        const all: ChatHistoryItem[] = await getAll(db);
        const query = searchValue ? searchValue.toLowerCase() : '';
        const titleCounts = new Map<string, number>();
        const suffixes = new Map<string, string>();
        for (const item of [...all].sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
          const name = item.description || item.title || '';
          const count = (titleCounts.get(name) || 0) + 1;
          titleCounts.set(name, count);
          suffixes.set(item.id, count > 1 ? ` (${count})` : '');
        }
        const list = all
          .filter((item) => !query || (item.description || item.title || '').toLowerCase().includes(query))
          .sort((a, b) =>
            String(b.timestamp || b.createTime || '').localeCompare(String(a.timestamp || a.createTime || '')),
          )
          .map((item) => ({
            ...item,
            id: item.id,
            projectId: item.id,
            localHistory: true,
            nameSuffix: suffixes.get(item.id),
            /*
             * 本地持久化记录没有 uuid 字段，这里统一补齐：
             * 优先 currentUUID（生成项目时写入的 siteUUID），回退到 urlId / id，
             * 保证点击项目能拼出正确的 /chat/:id 地址。
             */
            uuid: item.uuid || (item as any).currentUUID || item.urlId || item.id,
            title: item.description || item.title || t('pageNavigation.untitled'),
            createTime: item.timestamp || item.createTime,
          }));

        if (request !== historyRequest.current) return;
        setList(list as any);
        setTotalItems(list.length);
        setTotalPages(1);
      } else {
        setList([]);
        setTotalItems(0);
        setTotalPages(0);
      }
    } catch (error) {
      if (request !== historyRequest.current) return;
      console.error('loadEntries error', error);
      setList([]);
      setTotalItems(0);
      setTotalPages(0);
    } finally {
      if (request === historyRequest.current) setIsLoading(false);
    }
  };

  const loadProjectViewLimit = async () => {
    try {
      const res: any = await getProjectLimit();
      if (res.code === 200) {
        setProjectViewLimitData(res.data);
        setProjectViewLimit(res.data);
      }
    } catch (error) {
      console.error('Failed to load project view limit:', error);
    }
  };

  const deleteItem = useCallback(
    async (event: React.UIEvent, item: ChatHistoryItem) => {
      event.preventDefault();

      if (db) {
        await deleteById(db, item.id);
      }
      toast.success(t('settings.chatHistory.delAllSuccess'), toastConfigNone);
      loadEntries();
      if (projectId.get() === item.projectId) {
        window.location.pathname = '/';
      }
    },
    [db],
  );

  // 控制左侧菜单显隐
  useEffect(() => {
    maxRef.current = false;
    if (!chat.openMenu) {
      setCurrentPage(1);
    }
    setOpen(chat.openMenu);
  }, [chat.openMenu]);

  const closeDialog = () => {
    setDialogContent(null);
  };

  useEffect(() => {
    if (open) {
      setCurrentPage(1);
      loadEntries();
      loadProjectViewLimit();
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      setCurrentPage(1);
      loadEntries();
    }
  }, [searchValue]);

  useEffect(() => {
    if (open) {
      loadEntries();
    }
  }, [currentPage]);

  useEffect(() => {
    const handleScroll = () => {
      if (menuRef.current) {
        maxRef.current = true;
        const { scrollTop, scrollHeight, clientHeight } = menuRef.current;
        if (scrollTop + clientHeight >= scrollHeight - 10 && !isLoading) {
          // 距离底部10px时加载
          // loadEntries();
          setCurrentPage((prevPage) => prevPage + 1); // 更新页码
        }
      }
    };

    menuRef.current?.addEventListener('scroll', handleScroll);
    return () => {
      menuRef.current?.removeEventListener('scroll', handleScroll);
    };
  }, [isLoading]);

  useEffect(() => {
    const enterThreshold = 10;
    const exitThreshold = 30;

    function onMouseMove(event: MouseEvent) {
      if (auth.token && auth.userinfo) {
        const menuRect = menuRef.current?.getBoundingClientRect();
        if (event.pageX < enterThreshold) {
          setOpen(true);
          chatStore.setKey('openMenu', true);
        }

        // ✅ 如果鼠标还在 dropdown 区域内，就不要关闭
        if (
          menuRect &&
          event.clientX >= menuRect.left &&
          event.clientX <= menuRect.right &&
          event.clientY >= menuRect.top &&
          event.clientY <= menuRect.bottom
        ) {
          return;
        }

        // ✅ hoverUUID 存在（说明下拉菜单还在打开中），不关闭
        if (hoverUUID !== null) return;

        if (menuRef.current && menuRect && event.clientX > menuRect?.right + exitThreshold) {
          setOpen(false);
          chatStore.setKey('openMenu', false);
        }
      }
    }
    window.addEventListener('mousemove', onMouseMove);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [auth, hoverUUID]);

  useEffect(() => {
    const refresh = () => { void loadEntries(); };
    window.addEventListener('project-title-updated', refresh);
    return () => window.removeEventListener('project-title-updated', refresh);
  }, [db, searchValue, isLoading]);

  const debouncedSetSearchValue = debounce((value: string) => {
    setSearchValue(value);
  }, 300);

  const handleDeleteClick = (event: React.UIEvent, item: ChatHistoryItem) => {
    event.preventDefault();
    setDialogContent({ type: 'delete', item });
  };

  const handleDuplicate = async (id: string) => {
    // await duplicateCurrentChat(id);
    // loadEntries(); // Reload the list after duplication
  };

  return (
    <motion.div
      initial="closed"
      animate={open ? 'open' : 'closed'}
      variants={menuVariants}
      className="flex selection-accent flex-col side-menu fixed top-0 w-[80vw] lg:w-[350px] max-w-[350px] h-full bg-kiwi-elements-background-depth-2 border-r rounded-r-3xl border-kiwi-elements-borderColor z-sidebar shadow-xl shadow-kiwi-elements-sidebar-dropdownShadow text-sm"
    >
      <div className="flex items-center h-[var(--header-height)]">{/* Placeholder */}</div>
      <div className="flex-1 flex flex-col h-full w-full overflow-hidden">
        <div className="pl-4 pr-4 mt-[20px] h-[40px] select-none">
          <button
            type="button"
            onClick={() => {
              // 在 /chat 已打开时同地址跳转会被浏览器忽略，导致点了没反应；
              // 统一走 startNewChat：先重置对话状态，再发出重置事件让 <Chat/> 清空内容
              startNewChat();
              window.dispatchEvent(new CustomEvent(NEW_CHAT_EVENT));
            }}
            className={classNames(
              'flex gap-2 items-center h-[40px] w-full bg-[#E6EBF7] dark:bg-[#323232] text-[#2563EB] dark:text-[#fff] px-[12px] hover:bg-kiwi-elements-sidebar-buttonBackgroundHover transition-all rounded-md p-2 transition-theme dark:text-kiwi-elements-lynx-textDefault dark:bg-kiwi-elements-lynx-backgroundDefault',
            )}
          >
            <div className="i-ph:chat-circle-text text-[16px]" />
            <div>{t('drawerMenuLeft.newChat')}</div>
          </button>
        </div>
        <div className="pl-4 pr-4 my-[20px]">
          <div className="relative w-full">
            <input
              className="w-full bg-white dark:bg-kiwi-elements-background-depth-4 relative px-[12px] py-[10px] leading-[20px] h-[40px] box-border rounded-md focus:outline-none placeholder-kiwi-elements-textTertiary text-kiwi-elements-textPrimary dark:text-kiwi-elements-textPrimary border border-kiwi-elements-borderColor"
              type="search"
              placeholder={t('drawerMenuLeft.searchPlaceholder')}
              onChange={(ev) => debouncedSetSearchValue(ev.target.value)}
              aria-label="Search chats"
            />
          </div>
        </div>
        <div className="text-kiwi-elements-textPrimary font-medium pl-4 pr-4">
          <h6 className="px-[12px] leading-[20px]">{t('drawerMenuLeft.chatsRecord')}</h6>
        </div>
        <div className="flex-1 overflow-auto pl-4 pr-4 pb-5" ref={menuRef}>
          {isLoading && <div role="status" className="p-3"><span className="i-svg-spinners:180-ring inline-block w-4 h-4" /></div>}
          {list.length === 0 && !isLoading && (
            <div className="pl-2 h-full text-kiwi-elements-textTertiary">
              {/* 无数据记录 */}
              {searchValue === '' ? (
                <PresetDefaultLoading type="historyEmpty" />
              ) : (
                <PresetDefaultLoading type="historySearchEmpty" />
              )}
            </div>
          )}
          <DialogRoot open={dialogContent !== null}>
            {(() => {
              let globalIndex = 0;
              return binDates(list).map(({ category, items }) => (
                <div key={category} className="">
                  <div className="text-kiwi-elements-textTertiary sticky top-0 z-1 bg-kiwi-elements-background-depth-2 pl-[12px] leading-[20px] mt-[20px] my-[10px]">
                    {category}
                  </div>
                  {items.map((item) => {
                    const currentIndex = globalIndex++;
                    return (
                      <HistoryItem
                        key={item.projectId}
                        hoverUUID={hoverUUID}
                        setHoverUUID={setHoverUUID}
                        hoverUUUIDTimeout={hoverUUUIDTimeout}
                        item={item}
                        // exportChat={exportChat}
                        onDelete={(event) => handleDeleteClick(event, item)}
                        // onDuplicate={() => handleDuplicate(item.id)}
                        projectIndex={currentIndex}
                        projectViewLimitData={projectViewLimitData}
                      />
                    );
                  })}
                </div>
              ));
            })()}
            <Dialog onBackdrop={closeDialog} onClose={closeDialog}>
              {dialogContent?.type === 'delete' && (
                <>
                  <DialogTitle className="text-[18px] leading-[26px] font-bold">{t('deleteChat.title')}?</DialogTitle>
                  <DialogDescription asChild aria-describedby={undefined}>
                    <div>
                      <p
                        className={classNames(
                          'text-[16px] font-normal leading-[22px]',
                          'text-[#666666] dark:text-[#AAAAAA]',
                        )}
                      >
                        {t('deleteChat.desc1')}【{dialogContent.item.title}】? &nbsp;&nbsp;
                        {t('settings.chatHistory.areaSubTitle')}
                      </p>
                    </div>
                  </DialogDescription>
                  <div className="bg-kiwi-elements-background-depth-2 flex gap-[16px] justify-end">
                    <DialogButton type="secondary" onClick={closeDialog} className="w-[90px] h-[40px] rounded-[6px]">
                      {t('buttons.cancel')}
                    </DialogButton>
                    <DialogButton
                      type="danger"
                      onClick={(event) => {
                        deleteItem(event, dialogContent.item);
                        closeDialog();
                      }}
                      className="w-[90px] h-[40px] rounded-[6px]"
                    >
                      {t('buttons.delete')}
                    </DialogButton>
                  </div>
                </>
              )}
            </Dialog>
          </DialogRoot>
          {isLoading && (
            <div className="flex justify-center items-center text-2xl py-8">
              <div className="i-ph:arrow-clockwise w-8 h-8 rounded-lg text-kiwi-elements-textTertiary animate-spin"></div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-kiwi-elements-borderColor px-4 py-3">
          <LanguageSwitch />
          <div className="h-4 w-px bg-kiwi-elements-borderColor" aria-hidden="true" />
          <ThemeSwitch className="h-8 w-8 justify-center" />
        </div>
      </div>
      <SettingsWindow
        open={isSettingsOpen}
        onClose={() => {
          updateUserCenterOpen(false);
          updateUserCenterType(null);
        }}
      />
    </motion.div>
  );
};
