type Message = any;
import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '@nanostores/react';
import { classNames } from '~/utils/classNames';
import { AssistantMessage } from './AssistantMessage';
import { UserMessage } from './UserMessage';
import { useLocation } from 'react-router-dom';
import {
  projectId,
  description,
  isManageChatId,
  isManage,
  isApplet,
  isDatabase,
  isCache,
  isTechStack,
} from '~/lib/persistence/useChatHistory';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import * as RadixDialog from '@radix-ui/react-dialog';
import { toast } from 'react-toastify';
import { workbenchStore } from '~/lib/stores/workbench';
import WithTooltip from '~/components/ui/Tooltip';
import { useTranslation } from 'react-i18next';
import { chatXHROperation, createGetNewProjectUUID, createChatProject, updateChatProject } from '~/http/api';
import { toastConfigNone } from '~/utils/toast.config';
import { IconButton } from '~/components/ui/IconButton';
import MessageCopyright from './MessageCopyRight';
import MessageItem from './MessagesItem';
import { authStore } from '~/lib/stores/auth';

interface MessagesProps {
  id?: string;
  className?: string;
  isStreaming?: boolean;
  messages?: (Message & { chat_id?: string })[];
  messageId?: string | null;
  errorShellArr?: any;
  append?: (data: any) => void;
}

function isBefore(arr: any[], origin: any, target: any): boolean {
  const originIndex = arr.indexOf(origin);
  const targetIndex = arr.indexOf(target);

  if (originIndex === -1 || targetIndex === -1) return false; // 任意元素不存在

  return targetIndex < originIndex;
}

export const Messages = React.forwardRef<HTMLDivElement, MessagesProps>((props: MessagesProps, ref) => {
  const { id, isStreaming = false, messages = [], append } = props;
  const location = useLocation();
  const { t } = useTranslation();

  const auth = useStore(authStore);
  const buildError = useStore(workbenchStore.buildError); // * 是否build错误
  const errorShellArr = useStore(workbenchStore.errorShellArr); // * 终端的错误信息
  const lastManagerChatId = useStore(isManageChatId); // * 最前面的的生成管理后台位置的chat_id
  const isManageed = useStore(isManage); // 是否后台生成程序
  const [revertVisible, setRevertVisible] = useState(false);
  const [messageId, setMessageId] = useState<any>('');
  const [modalType, setModalType] = useState<any>('');
  const [backLoading, setBackLoading] = useState(false);
  const [ismanage, setIsmanage] = useState<number>(0);

  const handleRewind = async (messageId: string) => {
    setMessageId(messageId);
    setModalType('rewind');
    setRevertVisible(true);
  };
  // 回退
  const handleRewindConfirm = async () => {
    try {
      setBackLoading(true);
      let back_website = false;
      let is_back = false;
      let managerNum = 0;
      if (isManageed) {
        if (isManageed > 1) {
          managerNum = isManageed;
        } else {
          back_website = true;
          const assistantArr = messages.filter((item: any) => item.role === 'assistant');
          const chat_ids = assistantArr.map((item: any) => item.chat_id);
          is_back = isBefore(chat_ids, lastManagerChatId, messageId);
          managerNum = is_back ? 0 : 1;
        }

        // back_website = true;
        // const assistantArr = messages.filter((item: any) => item.role === 'assistant');
        // const chat_ids = assistantArr.map((item: any) => item.chat_id);
        // is_back = isBefore(chat_ids, lastManagerChatId, messageId);
        // managerNum = is_back ? 0 : 1;
      }

      const newRes: any = await chatXHROperation({
        request_type: 'back_website',
        chat_id: messageId,
        site_uuid: workbenchStore.siteUUID,
      });

      if (newRes && newRes.code === 200) {
        if (back_website) {
          if (!is_back) {
            // @ts-ignore
            localStorage.setItem('isBackManager', workbenchStore?.siteUUID);
          }
          let data: any = {
            isManage: managerNum,
            uuid: workbenchStore.siteUUID,
          };
          if (managerNum > 1) {
            data = { ...data, chooseDatabase: isDatabase.get(), chooseCache: isCache.get(), chatId: lastManagerChatId };
          } else {
            data = { ...data, chooseDatabase: 0, chooseCache: 0, chatId: '' };
            isDatabase.set(0);
            isCache.set(0);
            isTechStack.set(0);
            isManage.set(managerNum);
          }
          await updateChatProject(projectId.get() as any, data);
        }
        setMessageId('');
        setRevertVisible(false);
        const cTimeout = setTimeout(() => {
          window.location.reload();
          clearTimeout(cTimeout);
        }, 100);
      } else {
        toast.error(newRes.message, toastConfigNone);
      }
    } catch (error) {
      console.error('handleRewind', error);
    } finally {
      setBackLoading(false);
    }
  };

  const handleFork = async (messageId: string | undefined, isManageValue: number) => {
    setIsmanage(isManageValue ?? 0);
    setMessageId(messageId);
    setModalType('fork');
    setRevertVisible(true);
  };

  const handleForkConfirm = async () => {
    try {
      setBackLoading(true);

      const res: any = await createGetNewProjectUUID({});
      if (res.code === 200) {
        console.log('handleFork fork');
        const newSiteUUID = res.data.uuid;
        const newRes: any = await chatXHROperation({
          request_type: 'fork_website',
          chat_id: messageId,
          from_site_uuid: workbenchStore.siteUUID,
          to_site_uuid: newSiteUUID,
          smanage: ismanage,
        });
        if (newRes.code === 200) {
          const newData: any = await createChatProject({
            uuid: newSiteUUID,
            title: `${description.get()}_fork`,
            status: 2,
            isManage: ismanage,
            ...(ismanage > 1
              ? { chooseDatabase: isDatabase.get(), chooseCache: isCache.get(), chatId: lastManagerChatId }
              : {}),
            webType: isApplet.get() ? 1 : 0,
          });
          if (newData.code === 200) {
            projectId.set(newData.data.id);
            workbenchStore.setSiteUUID(newSiteUUID);
            window.location.href = `/chat/${newSiteUUID}`;
          }
        }
      }
    } catch (error) {
      toast.error('Failed to fork chat: ' + (error as Error).message, toastConfigNone);
    } finally {
      setBackLoading(false);
    }
  };

  const onBackConfirm = async () => {
    if (modalType === 'rewind') {
      handleRewindConfirm();
    } else if (modalType === 'fork') {
      handleForkConfirm();
    }
  };

  return (
    <div id={id} ref={ref} className={props.className}>
      {messages.length > 0
        ? messages.map((message, index) => {
            const { role, content, chat_id: messageId, message_type = null, message_content, is_manage }: any = message;
            const isUserMessage = role === 'user';
            const isFirst = index === 0;
            const isLast = index === messages.length - 1;
            const showBackIcon = !isUserMessage && !(index === messages.length - 1);

            return (
              <div key={index}>
                {isUserMessage ? (
                  <>
                    {message_type === 'error' ? (
                      <MessageItem
                        append={append}
                        messageId={messageId}
                        message_type={message_type}
                        isStreaming={isStreaming}
                        errorMessageStr={message_content}
                        repairProblems={message.repair_problems}
                        savedRepairResult={message.repair_result}
                        isLast={isLast}
                      />
                    ) : (
                      <div
                        className={classNames('w-full flex flex-end justify-end gap-[16px]', {
                          'mt-7': !isFirst,
                        })}
                      >
                        <div
                          className={classNames('px-5 py-4 max-w-full rounded-[calc(0.75rem-1px)]', {
                            'bg-kiwi-elements-messages-background':
                              isUserMessage || !isStreaming || (isStreaming && !isLast),
                            'bg-gradient-to-b from-kiwi-elements-messages-background from-30% to-transparent':
                              isStreaming && isLast,
                          })}
                        >
                          <UserMessage content={content} />
                        </div>

                        <div className="w-9 h-9 shrink-0 self-start">
                          <img src="/images/icon_normal_avatar.png" className="w-9 h-9 rounded-full" alt="avatar" />
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div
                      className={classNames('flex flex-col gap-2 p-3 lg:p-5 w-full rounded-[calc(0.75rem-1px)]', {
                        'bg-kiwi-elements-messages-background': !isStreaming || (isStreaming && !isLast),
                        'bg-gradient-to-b from-kiwi-elements-messages-background from-30% to-transparent':
                          isStreaming && isLast,
                        'mt-4': !isFirst,
                      })}
                    >
                      <div>
                        <AssistantMessage content={content} isStreaming={isStreaming} />
                      </div>
                      <div>{index === 1 && !(isStreaming && messages.length <= 2) && <MessageCopyright />}</div>
                    </div>

                    {auth.window !== 'app' && (
                      <div className="flex justify-start mt-[10px] gap-2">
                        {/* { messageId } 排除最后正在生成的一项 */}
                        {messageId && content && !(isStreaming && isLast) && (
                          <>
                            {showBackIcon && (
                              <WithTooltip tooltip={t('tooptip.revertToThisMessage')}>
                                <button
                                  onClick={() => handleRewind(messageId)}
                                  disabled={isStreaming}
                                  id="revert-back"
                                  className={classNames(
                                    'px-2 py-1 bg-transparent hover:bg-[#f6f6f7] dark:hover:bg-[#262626] transition-colors',
                                    'flex items-center gap-2 rounded-md',
                                  )}
                                >
                                  <div className="i-ph:arrow-u-up-left text-xl text-kiwi-elements-textSecondary"></div>
                                  <div className=" text-md text-kiwi-elements-textSecondary">{t('tooptip.revert')}</div>
                                </button>
                              </WithTooltip>
                            )}

                            <WithTooltip tooltip={t('tooptip.forkChatFromThisMessage')}>
                              <button
                                onClick={() => handleFork(messageId, is_manage)}
                                disabled={isStreaming}
                                id="git-fork"
                                className={classNames(
                                  'px-2 py-1 bg-transparent hover:bg-[#f6f6f7] dark:hover:bg-[#262626] transition-colors',
                                  'flex items-center gap-2 rounded-md',
                                )}
                              >
                                <div className="i-ph:git-fork text-xl text-kiwi-elements-textSecondary"></div>
                                <div className=" text-md text-kiwi-elements-textSecondary">{t('tooptip.fork')}</div>
                              </button>
                            </WithTooltip>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        : null}

      {buildError && errorShellArr.length > 0 && !isStreaming && (
        <MessageItem
          append={append}
          message_type={null}
          isStreaming={isStreaming}
          errorMessageStr={''}
          errorShellArr={errorShellArr}
        />
      )}

      {/* revertVisible */}
      <RadixDialog.Root open={revertVisible}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay asChild onClick={() => setRevertVisible(false)}>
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
              className="fixed top-[50%] left-[50%] z-max max-h-[85vh] w-[50vw] max-w-[500px] translate-x-[-50%] translate-y-[-50%] border border-kiwi-elements-borderColor rounded-[12px] shadow-lg bg-kiwi-elements-background-depth-1 focus:outline-none overflow-hidden p-[24px] box-border"
              initial="closed"
              animate="open"
              exit="closed"
              variants={dialogVariants}
            >
              <div className="flex justify-between items-center">
                <RadixDialog.Close asChild onClick={() => setRevertVisible(false)}>
                  <IconButton icon="i-ph:x" className="absolute top-[24px] right-[20px] focus:outline-none" />
                </RadixDialog.Close>

                <RadixDialog.Title className="text-[18px] leading-[26px] font-bold text-kiwi-elements-textPrimary">
                  {modalType === 'rewind' ? t('tooptip.revertToMessage') : t('tooptip.forkToMessage')}
                </RadixDialog.Title>
              </div>

              <div className="mt-[16px] mb-[32px]">
                <h2 className="text-[16px] leading-[22px] font-normal text-[#666] dark:text-[#aaa]">
                  {modalType === 'rewind'
                    ? t('tooptip.revertToThisMessageConfirm')
                    : t('tooptip.forkToThisMessageConfirm')}
                </h2>
              </div>
              <div className="flex gap-4 justify-end">
                <button
                  onClick={() => setRevertVisible(false)}
                  disabled={backLoading}
                  className={classNames(
                    'px-4 py-1.5 w-[90px] h-[40px] box-border rounded-lg border border-[#D5D5D5] dark:border-[#26282A] bg-transparent dark:bg-[#141517] text-[#000] dark:text-[#fff] transition-colors transition-all flex items-center justify-center gap-2 ',
                    { 'opacity-50 cursor-not-allow': backLoading },
                  )}
                >
                  <span>{t('buttons.cancel')}</span>
                </button>
                <button
                  onClick={onBackConfirm}
                  disabled={backLoading}
                  className={classNames(
                    'px-4 py-1.5 w-[90px] h-[40px] box-border rounded-lg bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text hover:bg-kiwi-elements-lynx-backgroundPrimaryActive transition-colors transition-all flex items-center justify-center gap-2',
                    { 'opacity-50 cursor-not-allowed': backLoading },
                  )}
                >
                  <div className="flex gap-1 justify-center items-center">
                    {/* <div className="i-ph:credit-card-duotone"></div> */}
                    {backLoading && (
                      <div className="i-ph:arrow-clockwise w-4 h-4 animate-spin">
                        <div className="i-ph:arrow-counter-clockwise-light"></div>
                      </div>
                    )}
                    <span>{t('buttons.confirm')}</span>
                  </div>
                </button>
              </div>
            </motion.div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </div>
  );
});
