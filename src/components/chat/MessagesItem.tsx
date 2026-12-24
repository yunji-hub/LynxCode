import { isStreaming as generationStreaming } from '~/lib/persistence';
type Message = any;
import React, { useEffect, useState, useRef } from 'react';
import { useStore } from '@nanostores/react';
import { classNames } from '~/utils/classNames';
import { isManage } from '~/lib/persistence/useChatHistory';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import * as RadixDialog from '@radix-ui/react-dialog';
import { toast } from 'react-toastify';
import { chatStore } from '~/lib/stores/chat';
import {
  autoFixProblemNums,
  autoFixProblemVisible,
  updateAutoFixProblemNums,
  updateAutoFixProblemVisible,
} from '~/lib/stores/auth';
import { workbenchStore } from '~/lib/stores/workbench';
import WithTooltip from '~/components/ui/Tooltip';
import { useTranslation } from 'react-i18next';
import { toastConfigNone } from '~/utils/toast.config';
import { Switch } from 'antd';
import type { ITerminal } from '~/types/terminal';
import { collectRepairDiagnostics, repairProblemGroups } from '~/utils/repairValidation';
import { isIgnoredError, regexCaptureError, normalize } from '~/utils/captureError';

const errorKey = (line: string) => {
  const importError = line.match(/Failed to resolve import\s+["'][^"']+["']\s+from\s+["'][^"']+["']/i);
  if (importError) return importError[0].toLowerCase();
  return line
    .replace(/^\s*(?:\d{1,2}:\d{2}:\d{2}\s*(?:AM|PM)?\s*)?(?:\[vite\]\s*)?(?:Internal server error:|Pre-transform error:)\s*/i, '')
    .trim()
    .toLowerCase();
};

const MessageItem = ({
  append = null,
  errorMessageStr = null,
  messageId = null,
  message_type = null,
  isStreaming = false,
  errorShellArr = [],
  repairProblems,
  savedRepairResult,
  isLast = false,
}: any) => {
  const { t } = useTranslation();
  const hasAttemptedFix = useRef(false);
  const previousError = useRef('');
  const currentRepairResult = useStore(workbenchStore.repairResult);
  const repairResult = currentRepairResult?.messageId === messageId ? currentRepairResult : savedRepairResult;
  const [showProblem, setShowProblem] = useState(false);
  const generationBusy = useStore(generationStreaming);
  const buildComplete = useStore(workbenchStore.buildComplete);
  const kiwiTerminalContent = useStore(workbenchStore.kiwiTerminalContent); // 终端的所有内容
  const buildError = useStore(workbenchStore.buildError); // 是否有错误postmessage收到的的错误信息
  const fixProblems = useStore(workbenchStore.fixProblems); // 终端的错误信息状态
  const activeRepair = message_type === 'error' && currentRepairResult?.messageId === messageId && fixProblems;
  const [attemptFixValue, setAttemptFixValue] = useState(''); // 输入的提示词
  const attemptFixRef: any = useRef();

  const [fixMessages, setFixMessages] = useState<any>(null);
  const [fixErrorLines, setFixErrorLines] = useState<any>([]);

  const autoFixBool = useStore(autoFixProblemVisible);
  const autoFixNums = useStore(autoFixProblemNums);

  // 后端技术栈或终端内容
  const managerNum = useStore(isManage);
  const terminal: ITerminal | undefined = workbenchStore.kiwiTerminal.terminal;

  // 这是 历史对话记录中得到的报错信息？
  useEffect(() => {
    if (message_type === 'error') {
      if (Array.isArray(repairProblems)) {
        setFixMessages(repairProblems);
        return;
      }
      const terminalArr2 = errorMessageStr.split('\n');
      const seen = new Map<string, string>();
      let buildTermialError = false;
      for (let line of terminalArr2) {
        if (regexCaptureError.test(line)) {
          if (isIgnoredError(line)) {
            continue;
          }
          buildTermialError = true;
          const title = normalize(line).trim();
          const key = errorKey(title);
          if (seen.has(key)) continue;
          seen.set(key, title);
        }
      }
      const uniqueMessages = [...seen.values()].map((title) => ({ title, content: collectRepairDiagnostics([{content: errorMessageStr}], regexCaptureError, isIgnoredError) }));
      if (!buildTermialError) {
        uniqueMessages.push({ title: 'Terminal Error', content: errorMessageStr });
      }
      setFixMessages(repairProblemGroups([{content:errorMessageStr}], regexCaptureError, isIgnoredError));
    }
  }, [message_type, errorMessageStr, repairProblems]);

  // 这是从控制台读取终端内容时的报错信息
  useEffect(() => {
    if (message_type !== 'error' && errorShellArr) {
      const expandedLines: string[] = [];
      const uniqueErrors = new Map<string, { title: string; content: string }>();

      errorShellArr.forEach((item: any) => {
        if (!item || !item.title) return;
        let terminalArr = [];
        if (item.content instanceof Array) {
          terminalArr = item.content;
        } else if (typeof item.content === 'string') {
          terminalArr = item.content.split('\n');
        }

        terminalArr.forEach((line: any, index: number) => {
          const title = normalize(line).trim();
          if (!regexCaptureError.test(title) || isIgnoredError(title)) return;
          const key = errorKey(title);
          if (uniqueErrors.has(key)) return;
          uniqueErrors.set(key, { title, content: collectRepairDiagnostics([item], regexCaptureError, isIgnoredError) });
          for (let i = Math.max(0, index - 1); i <= Math.min(terminalArr.length - 1, index + 4); i++) {
            const contextLine = normalize(terminalArr[i]).trim();
            if (contextLine && !expandedLines.includes(contextLine)) expandedLines.push(contextLine);
          }
        });
      });
      setFixMessages(repairProblemGroups(errorShellArr, regexCaptureError, isIgnoredError));
      setFixErrorLines(expandedLines.map((line) => ({ line })));
    }
  }, [message_type, errorShellArr]);

  const attemptFix = async (bool?: boolean) => {
    if (buildComplete || generationBusy) {
      hasAttemptedFix.current = false;
      toast.error(t('chat.buildError'), toastConfigNone);
      return;
    }
    if (workbenchStore.fixProblems.get() || buildComplete || !append) {
      hasAttemptedFix.current = false;
      return;
    }

    if (workbenchStore.currentView.get() === 'preview') {
      workbenchStore.currentView.set('code');
    }
    const repairProject = workbenchStore.siteUUID;
    workbenchStore.setFixProblems(true);
    try {
      await workbenchStore.waitForActions();
      await workbenchStore.saveAllFiles();
      if (workbenchStore.siteUUID !== repairProject) return;
      const fileModifications = workbenchStore.getFileModifcations();
      chatStore.setKey('aborted', false);

      const message_content = collectRepairDiagnostics(workbenchStore.errorShellArr.get(), regexCaptureError, isIgnoredError);
      if (bool && message_content.includes('[LYNX_DIAGNOSTICS_MISSING]')) {
        updateAutoFixProblemVisible(false);
        toast.info(t('problems.noProgress'), toastConfigNone);
        return;
      }
      if (!message_content.trim()) {
        hasAttemptedFix.current = false;
        setFixMessages([]);
        setFixErrorLines([]);
        return;
      }
      const data = {
        role: 'user',
        message_type: 'error',
        message_content,
        repair_problems: repairProblemGroups(workbenchStore.errorShellArr.get(), regexCaptureError, isIgnoredError),
        content: [
          {
            type: 'text',
            text: attemptFixValue,
          },
        ],
      };

      const fingerprint = `${workbenchStore.siteUUID}:` + message_content.split('\n').map((line) => line.trim()).filter(Boolean).join('\n');
      if (bool && previousError.current === fingerprint) {
        updateAutoFixProblemVisible(false);
        toast.info(t('problems.noProgress'), toastConfigNone);
        return;
      }
      previousError.current = fingerprint;
      if (fileModifications !== undefined) {
        workbenchStore.resetAllFileModifications();
      }
      attemptFixRef.current?.blur();
      setAttemptFixValue('');

      // 大于1 后端技术清空终端日志内容
      if (managerNum > 1) {
        terminal?.reset();
        workbenchStore.updateTerminalContent('');
      }


      if (bool && managerNum <= 1) {
        let nowNums = autoFixNums + 1;
        updateAutoFixProblemNums(nowNums);
        localStorage.setItem('autoFix', `${workbenchStore.siteUUID}-${nowNums}`);
        // 超过3次， 关闭自动修复逻辑
        if (nowNums >= 3) {
          updateAutoFixProblemVisible(false);
        }
      }
      await append(data);
    } catch (error: any) {
      toast.error(error?.message || t('problems.verificationFailed'), toastConfigNone);
    } finally {
      if (workbenchStore.siteUUID === repairProject) workbenchStore.setFixProblems(false);
      hasAttemptedFix.current = false;
    }
  };

  useEffect(() => {
    if (managerNum > 1) return;
    if (hasAttemptedFix.current) return;
    if (autoFixNums >= 3 || !autoFixBool || buildComplete || generationBusy || fixProblems) return;
    if (fixErrorLines.length === 0) return;
    if (!message_type && errorShellArr.length) {
      hasAttemptedFix.current = true;
      void attemptFix(true);
    }
  }, [managerNum, autoFixBool, autoFixNums, buildComplete, generationBusy, message_type, errorShellArr, fixProblems, fixErrorLines]);

  if ((!fixMessages || fixMessages.length === 0) && !message_type) {
    return null;
  }

  return (
    <div
      className={classNames(
        'mt-8 mb-4 bg-kiwi-elements-background-depth-1 rounded-[calc(0.75rem-1px)]',
        'flex flex-end gap-[16px]',
        {
          sticky: !message_type,
        },
      )}
    >
      <div
        className={classNames(
          "gap-3 flex flex-col p-4 w-full rounded-[calc(0.75rem-1px)] bg-kiwi-elements-messages-background relative before:content-[''] before:pointer-events-none before:absolute overflow-hidden before:inset-0  before:border-l-3",
          {
            'before:border-kiwi-elements-messages-error-borderColor':
              !message_type ||
              (message_type &&
                isStreaming &&
                (messageId === workbenchStore.lastMessageId || messageId.length <= 10 || isLast)),
          },
          { 'before:border-kiwi-elements-icon-success': message_type && repairResult?.messageId === messageId && repairResult.status === 'passed' },
        )}
      >
        {/* <p>message_type = {message_type} messageId= {messageId}</p> */}
        <h4 className="flex items-center gap-2 text-kiwi-elements-textPrimary font-medium text-sm">
          {/* 只有错误信息 */}
          {!message_type && errorShellArr && !errorMessageStr && (
            <>
              <div className={classNames('text-lg i-ph:warning text-kiwi-elements-icon-error')}></div>
              {t('problems.title')}
            </>
          )}
          {/* 问题已经解决 和 已经在解决中 */}
          {message_type === 'error' && (
            <>
              <div
                className={classNames('text-lg', {
                  'i-ph:check text-kiwi-elements-icon-success': repairResult?.messageId === messageId && repairResult.status === 'passed',
                  'i-svg-spinners:90-ring-with-bg':
                    activeRepair,
                })}
              ></div>
              {activeRepair
                ? t('problems.processTitle')
                : repairResult?.messageId === messageId
                  ? t(repairResult.status === 'passed' ? 'problems.verified' : repairResult.status === 'verifying' ? 'problems.verifying' : 'problems.verificationFailed')
                  : t('problems.repairRecord')}
            </>
          )}
        </h4>
        <div className="collapsible flex flex-col border border-kiwi-elements-borderColor overflow-hidden rounded-lg w-full transition-border duration-150">
          <div className="flex relative" onClick={() => setShowProblem(!showProblem)}>
            <button className="flex text-left items-stretch w-full overflow-hidden bg-kiwi-elements-lynx-backgroundDefault">
              <div className="flex items-center gap-2.5 p-3 grow text-kiwi-elements-textPrimary leading-5 text-sm">
                <div className="flex shrink-0 justify-center items-center rounded-full w-6 h-6 text-xs bg-kiwi-elements-messages-background">
                  {fixMessages instanceof Array && (fixMessages.length ?? errorShellArr.length)}
                </div>
                {showProblem ? t('problems.hidden') : t('problems.show')}
              </div>
            </button>
            <button className="flex items-center text-kiwi-elements-item-contentDefault rounded-md disabled:cursor-not-allowed enabled:hover:text-kiwi-elements-item-contentActive enabled:hover:bg-kiwi-elements-item-backgroundActive p-1 absolute right-4 top-[50%] translate-y-[-50%] bg-kiwi-elements-artifacts-background">
              {!showProblem ? (
                <div className="i-ph:caret-down text-lg"></div>
              ) : (
                <div className="i-ph:caret-up text-lg"></div>
              )}
            </button>
          </div>
          {showProblem && (
            <div>
              <div className="bg-kiwi-elements-artifacts-borderColor h-[1px]"></div>
              <div className="flex flex-col gap-4 p-5 text-left bg-kiwi-elements-artifacts-background">
                {fixMessages.map((item: any, index: number) => {
                  return (
                    <div
                      className="flex items-center px-3 py-4 gap-3 text-sm rounded-lg bg-kiwi-elements-messages-background font-mono leading-4.5"
                      key={index}
                    >
                      <details className="w-full overflow-hidden" open>
                        <summary className="cursor-pointer ![&amp;_*]:cursor-pointer text-kiwi-elements-textSecondary">
                          <div className="inline ml-2">{item.title}</div>
                        </summary>
                        <pre className="overflow-scroll mt-1.5 text-kiwi-elements-textSecondary text-sm leading-4 break-all break-words whitespace-pre-wrap max-h-[120px]">
                          {item.content}
                        </pre>
                      </details>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        {!message_type && (
          <div className="flex flex-col gap-2 justify-between">
            <textarea
              className={classNames(
                'text-sm p-2.5 w-full mb-1 rounded-md resize-none h-full placeholder-kiwi-elements-textTertiary outline-none focus:ring-0 focus:outline-none',
                { 'cursor-not-allowed': buildComplete },
              )}
              placeholder={t('problems.textareaPlaceHolder')}
              ref={attemptFixRef}
              onChange={(event) => {
                setAttemptFixValue(event.target.value);
              }}
              disabled={buildComplete}
            ></textarea>
            <div className="flex items-center justify-between gap-2.5">
              <button
                className="px-4 py-1.5 rounded-lg bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text hover:bg-kiwi-elements-lynx-backgroundPrimaryActive transition-colors transition-all flex items-center gap-2 disabled:cursor-not-allowed disabled:bg-kiwi-elements-borderColor"
                data-state="closed"
                onClick={() => attemptFix(false)}
                disabled={fixProblems || buildComplete}
              >
                {t('problems.buttonText')}
              </button>

              {managerNum <= 1 && (
                <div className="flex justify-end items-center gap-[10px]">
                  <Switch
                    className=""
                    defaultChecked={autoFixBool}
                    checked={autoFixBool}
                    onChange={(checked) => {
                      updateAutoFixProblemVisible(checked);
                    }}
                    disabled={isStreaming || buildComplete}
                  />
                  <span className="text-kiwi-elements-textSecondary text-sm">
                    {autoFixBool ? t('problems.startProblem') : t('problems.closeProblem')}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {message_type === 'error' && (
        <div className="w-9 h-9 shrink-0 self-start">
          <img src="/images/icon_normal_avatar.png" className="w-9 h-9 rounded-full" alt="avatar" />
        </div>
      )}
    </div>
  );
};

export default MessageItem;
