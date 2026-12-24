import { useStore } from '@nanostores/react';
import { AnimatePresence, motion } from 'framer-motion';
import { computed } from 'nanostores';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
// import { createHighlighter, type BundledLanguage, type BundledTheme, type HighlighterGeneric } from 'shiki/bundle/web';
// import { createHighlighter, type BundledLanguage, type BundledTheme, type HighlighterGeneric } from 'https://esm.sh/shiki@1.24.0';
import {
  createHighlighter,
  type BundledLanguage,
  type BundledTheme,
  type HighlighterGeneric,
} from '~/utils/shiki/index.mjs';
import type { ActionState } from '~/lib/runtime/action-runner';
import { workbenchStore } from '~/lib/stores/workbench';
import { classNames } from '~/utils/classNames';
import { cubicEasingFn } from '~/utils/easings';
import { WORK_DIR } from '~/utils/constants';
import { useTranslation } from 'react-i18next';
import { customerRunCommand, editCodeRunProcessDatabase } from '~/utils/addAndRunAction';
import { toast } from 'react-toastify';
import il8n from '~/locales/il8n';
import { isStreaming } from '~/lib/persistence';

const highlighterOptions = {
  langs: ['shell'],
  themes: ['light-plus', 'dark-plus'],
};

const shellHighlighter: HighlighterGeneric<BundledLanguage, BundledTheme> =
  import.meta.hot?.data.shellHighlighter ?? (await createHighlighter(highlighterOptions));

if (import.meta.hot) {
  import.meta.hot.data.shellHighlighter = shellHighlighter;
}

interface ArtifactProps {
  messageId: string;
}

export const Artifact = memo(({ messageId }: ArtifactProps) => {
  const artifacts = useStore(workbenchStore.artifacts);
  const artifact = artifacts[messageId];
  // The markdown placeholder can render before its runner is registered or after reset.
  // Keep this subscription mounted so registration renders the card automatically.
  if (!artifact?.runner) return null;
  return <ArtifactContent key={messageId} messageId={messageId} artifact={artifact} />;
});

const ArtifactContent = memo(({ messageId, artifact }: ArtifactProps & { artifact: any }) => {
  const { t } = useTranslation();
  const userToggledActions = useRef(false);
  const [showActions, setShowActions] = useState(false);
  const [allActionFinished, setAllActionFinished] = useState(false);

  const actionsStore = useMemo(
    () => computed(artifact.runner.actions, (actions) => Object.entries(actions).map(([actionId, action]) => ({...action, actionId})) as Array<ActionState & {actionId:string}>),
    [artifact.runner],
  );
  const actions = useStore(actionsStore);

  const toggleActions = () => {
    if (localStorage.getItem('auth.window') === '"app"') return;
    userToggledActions.current = true;
    setShowActions(!showActions);
  };

  useEffect(() => {
    if (actions.length && !showActions && !userToggledActions.current) {
      setShowActions(true);
    }

    if (actions.length !== 0 && artifact.type === 'bundled') {
      const finished = !actions.find((action) => action.status !== 'complete');

      if (allActionFinished !== finished) {
        setAllActionFinished(finished);
      }
    }
  }, [actions]);

  return (
    <div className="artifact border border-kiwi-elements-borderColor flex flex-col overflow-hidden rounded-lg w-full transition-border duration-150">
      <div className="flex">
        <button
          className="flex items-stretch bg-kiwi-elements-artifacts-background hover:bg-kiwi-elements-artifacts-backgroundHover w-full overflow-hidden"
          onClick={() => {
            if (localStorage.getItem('auth.window') === '"app"') return;
            const showWorkbench = workbenchStore.showWorkbench.get();
            workbenchStore.showWorkbench.set(!showWorkbench);
          }}
        >
          {artifact.type == 'bundled' && (
            <>
              <div className="p-4">
                {allActionFinished ? (
                  <div className={'i-ph:files-light'} style={{ fontSize: '2rem' }}></div>
                ) : (
                  <div className={'i-svg-spinners:90-ring-with-bg'} style={{ fontSize: '2rem' }}></div>
                )}
              </div>
              <div className="bg-kiwi-elements-artifacts-borderColor w-[1px]" />
            </>
          )}
          <div className="px-5 p-3.5 w-full text-left">
            <div className="w-full text-kiwi-elements-textPrimary font-medium leading-5 text-sm">{artifact?.title}</div>
            {localStorage.getItem('auth.window') === '"app"' ? null : (
              <div className="w-full w-full text-kiwi-elements-textSecondary text-xs mt-0.5">
                {t('generationActions.openWorkbench')}
              </div>
            )}
          </div>
        </button>
        <div className="bg-kiwi-elements-artifacts-borderColor w-[1px]" />
        <AnimatePresence>
          {actions.length && artifact.type !== 'bundled' && (
            <motion.button
              initial={{ width: 0 }}
              animate={{ width: 'auto' }}
              exit={{ width: 0 }}
              transition={{ duration: 0.15, ease: cubicEasingFn }}
              className="bg-kiwi-elements-artifacts-background hover:bg-kiwi-elements-artifacts-backgroundHover"
              onClick={toggleActions}
            >
              <div className="p-4">
                <div className={showActions ? 'i-ph:caret-up-bold' : 'i-ph:caret-down-bold'}></div>
              </div>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {artifact.type !== 'bundled' && showActions && actions.length > 0 && (
          <motion.div
            className="actions"
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: '0px' }}
            transition={{ duration: 0.15 }}
          >
            <div className="bg-kiwi-elements-artifacts-borderColor h-[1px]" />

            <div className="p-5 text-left bg-kiwi-elements-actions-background">
              <ActionList actions={actions} messageId={messageId} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

interface ShellCodeBlockProps {
  classsName?: string;
  code: string;
}

function ShellCodeBlock({ classsName, code }: ShellCodeBlockProps) {
  return (
    <div
      className={classNames('text-xs', classsName)}
      dangerouslySetInnerHTML={{
        __html: shellHighlighter.codeToHtml(code, {
          lang: 'shell',
          theme: 'dark-plus',
        }),
      }}
    ></div>
  );
}

interface ActionListProps {
  actions: Array<ActionState & {actionId:string}>;
  messageId: string;
}

const actionVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

function openArtifactInWorkbench(filePath: any) {
  if (workbenchStore.currentView.get() !== 'code') {
    workbenchStore.currentView.set('code');
  }

  workbenchStore.setSelectedFile(`${WORK_DIR}/${filePath}`);
}

const ActionList = memo(({ actions, messageId }: ActionListProps) => {
  const { t } = useTranslation();
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <ul className="list-none space-y-2.5">
        {actions.map((action, index) => {
          const { status, type, content } = action;
          const isLast = index === actions.length - 1;

          // 去掉当前文件的红点
          // if (status === 'complete' && type === 'file') {
          //   workbenchStore.saveFile(`${WORK_DIR}/${action.filePath}`);
          // }

          return (
            <motion.li
              key={index}
              variants={actionVariants}
              initial="hidden"
              animate="visible"
              transition={{
                duration: 0.2,
                ease: cubicEasingFn,
              }}
            >
              <div className="flex items-center gap-1.5 text-sm">
                <div className={classNames('text-lg', getIconColor(action.status))}>
                  {status === 'running' ? (
                    <>
                      {type !== 'start' ? (
                        <div className="i-svg-spinners:90-ring-with-bg"></div>
                      ) : (
                        <div className="i-ph:terminal-window-duotone"></div>
                      )}
                    </>
                  ) : status === 'pending' ? (
                    <div className="i-ph:circle-duotone"></div>
                  ) : status === 'complete' ? (
                    <div className="i-ph:check"></div>
                  ) : status === 'failed' || status === 'aborted' ? (
                    <div className="i-ph:x"></div>
                  ) : null}
                </div>
                {type === 'file' ? (
                  <div>
                    {t('generationActions.create')}{' '}
                    <code
                      className="bg-kiwi-elements-artifacts-inlineCode-background text-kiwi-elements-artifacts-inlineCode-text px-1.5 py-1 rounded-md text-kiwi-elements-item-contentAccent hover:underline cursor-pointer break-words break-all whitespace-pre-wrap"
                      onClick={() => openArtifactInWorkbench(action.filePath)}
                    >
                      {action.filePath}
                    </code>
                  </div>
                ) : type === 'shell' ? (
                  <div className="flex items-center w-full min-h-[28px]">
                    <a
                      onClick={(e) => {
                        e.preventDefault();

                        // 处理 shell 命令
                        if (workbenchStore.buildComplete.get() || workbenchStore.readonlyAction.get() || isStreaming.get()) {
                          toast.error(il8n.t('chatStatus.waitProcess'));
                        } else {
                          if (content === 'Processing Database') {
                            if (!workbenchStore.handlerRunProcessDataBase.get()) {
                              workbenchStore.currentView.set('code');
                              editCodeRunProcessDatabase();
                            }
                          } else {
                            // 执行 shell 命令
                            workbenchStore.handlerRunCommand.set(true);
                            workbenchStore.currentView.set('code');
                            void customerRunCommand(content, messageId, action.actionId).catch(error => toast.error(error.message));
                            return;
                          }
                        }
                      }}
                      className="flex items-center w-full min-h-[28px]"
                    >
                      <span className="flex-1">
                        {t(content === 'Run Processing Database' ? 'generationActions.database' : 'generationActions.run')}
                      </span>
                    </a>
                  </div>
                ) : type === 'start' ? (
                  <a
                    onClick={(e) => {
                      e.preventDefault();
                      // 手动执行命令
                      if (workbenchStore.buildComplete.get() || workbenchStore.readonlyAction.get() || isStreaming.get()) {
                        toast.error(il8n.t('chatStatus.waitProcess'));
                      } else {
                        workbenchStore.handlerRunCommand.set(true);
                        workbenchStore.currentView.set('code');
                        void customerRunCommand(content, messageId, action.actionId).catch(error => toast.error(error.message));
                        return;
                      }
                      workbenchStore.currentView.set('preview');
                    }}
                    className="flex items-center w-full min-h-[28px]"
                  >
                    <span className="flex-1">{t('generationActions.start')}</span>
                  </a>
                ) : <span>{t('generationActions.unsupported', { type: type || t('generationActions.missingType') })}</span>}
              </div>
              {(type === 'shell' || type === 'start') && (
                <ShellCodeBlock
                  classsName={classNames('mt-1', {
                    'mb-3.5': !isLast,
                  })}
                  code={content}
                />
              )}
            </motion.li>
          );
        })}
      </ul>
    </motion.div>
  );
});

function getIconColor(status: ActionState['status']) {
  switch (status) {
    case 'pending': {
      return 'text-kiwi-elements-textTertiary';
    }
    case 'running': {
      return 'text-kiwi-elements-loader-progress';
    }
    case 'complete': {
      return 'text-kiwi-elements-icon-success';
    }
    case 'aborted': {
      return 'text-kiwi-elements-textSecondary';
    }
    case 'failed': {
      return 'text-kiwi-elements-icon-error';
    }
    default: {
      return undefined;
    }
  }
}
