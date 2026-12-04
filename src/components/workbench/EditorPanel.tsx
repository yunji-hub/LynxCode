import { useStore } from '@nanostores/react';
import { memo, useEffect, useMemo, useState } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import {
  CodeMirrorEditor,
  type EditorDocument,
  type EditorSettings,
  type OnChangeCallback as OnEditorChange,
  type OnSaveCallback as OnEditorSave,
  type OnScrollCallback as OnEditorScroll,
} from '~/components/editor/codemirror/CodeMirrorEditor';
import { PanelHeader } from '~/components/ui/PanelHeader';
import { PanelHeaderButton } from '~/components/ui/PanelHeaderButton';
import type { FileMap } from '~/lib/stores/files';
import { themeStore } from '~/lib/stores/theme';
import { WORK_DIR } from '~/utils/constants';
import { renderLogger } from '~/utils/logger';
import { isMobile } from '~/utils/mobile';
import { FileBreadcrumb } from './FileBreadcrumb';
import { FileTree, isProjectConfigFile } from './FileTree';
import { DEFAULT_TERMINAL_SIZE, TerminalTabs } from './terminal/TerminalTabs';
import { classNames } from '~/utils/classNames';
import { workbenchStore } from '~/lib/stores/workbench';
import { useTranslation } from 'react-i18next';
import { throttle } from 'lodash';

interface EditorPanelProps {
  files?: FileMap;
  unsavedFiles?: Set<string>;
  editorDocument?: EditorDocument;
  selectedFile?: string | undefined;
  isStreaming?: boolean;
  onEditorChange?: OnEditorChange;
  onEditorScroll?: OnEditorScroll;
  onFileSelect?: (value?: string) => void;
  onFileSave?: OnEditorSave;
  onFileReset?: () => void;
}

const DEFAULT_EDITOR_SIZE = 100 - DEFAULT_TERMINAL_SIZE;

const editorSettings: EditorSettings = { tabSize: 2 };

export const EditorPanel = memo(
  ({
    files,
    unsavedFiles,
    editorDocument,
    selectedFile,
    isStreaming,
    onFileSelect,
    onEditorChange,
    onEditorScroll,
    onFileSave,
    onFileReset,
  }: EditorPanelProps) => {
    renderLogger.trace('EditorPanel');

    const { t } = useTranslation();
    const theme = useStore(themeStore);
    const showTerminal = useStore(workbenchStore.showTerminal);

    const activeFileSegments = useMemo(() => {
      if (!editorDocument) {
        return undefined;
      }

      return editorDocument.filePath.split('/');
    }, [editorDocument]);

    const activeFileUnsaved = useMemo(() => {
      return editorDocument !== undefined && unsavedFiles?.has(editorDocument.filePath);
    }, [editorDocument, unsavedFiles]);

    // 左侧栏唯一一个「项目文件」模块：
    // 配置文件（package.json / *.config.* / .env 等）收进一个可折叠分组，
    // 不再因为模型生成了多个配置文件而堆出多个并列模块。
    const hasConfigFiles = useMemo(() => {
      return Object.keys(files ?? {}).some((filePath) => isProjectConfigFile(filePath));
    }, [files]);

    const [configExpanded, setConfigExpanded] = useState(true);

    useEffect(() => {
      const box = document.getElementById("editorCodeMirror");
      if (box) {
        box.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          console.log('🚫 禁用了右键菜单');
        });
      }
    }, []);

    return (
      <PanelGroup direction="vertical">
        <Panel defaultSize={showTerminal ? DEFAULT_EDITOR_SIZE : 100} minSize={20}>
          <PanelGroup direction="horizontal">
            <Panel defaultSize={20} minSize={10} collapsible>
              <div className="flex flex-col border-r border-kiwi-elements-borderColor h-full">
                <PanelHeader>
                  <div className="i-ph:tree-structure-duotone shrink-0" />
                  <span className="truncate">{t('tree.files')}</span>
                </PanelHeader>
                <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
                  {hasConfigFiles && (
                    <div className="shrink-0 border-b border-kiwi-elements-borderColor">
                      <button
                        type="button"
                        onClick={() => setConfigExpanded((prev) => !prev)}
                        className={classNames(
                          'flex items-center gap-1.5 w-full px-4 py-1 text-sm text-left',
                          'text-kiwi-elements-textSecondary hover:text-kiwi-elements-item-contentActive hover:bg-kiwi-elements-item-backgroundActive',
                        )}
                        title={t('tree.projectConfig')}
                      >
                        <div className={classNames('shrink-0 scale-90', configExpanded ? 'i-ph:caret-down' : 'i-ph:caret-right')} />
                        <div className="i-ph:gear-six-duotone shrink-0" />
                        <span className="truncate">{t('tree.projectConfig')}</span>
                      </button>
                      {configExpanded && (
                        <FileTree
                          className="max-h-[240px]"
                          files={files}
                          configOnly
                          hideRoot
                          unsavedFiles={unsavedFiles}
                          rootFolder={WORK_DIR}
                          selectedFile={selectedFile}
                          onFileSelect={onFileSelect}
                        />
                      )}
                    </div>
                  )}
                  <FileTree
                    className="flex-1 min-h-0"
                    files={files}
                    excludeConfig
                    hideRoot
                    unsavedFiles={unsavedFiles}
                    rootFolder={WORK_DIR}
                    selectedFile={selectedFile}
                    onFileSelect={onFileSelect}
                  />
                </div>
              </div>
            </Panel>
            <PanelResizeHandle />
            <Panel className="flex flex-col" defaultSize={80} minSize={20}>
              {/* <PanelHeader className="overflow-x-auto">
                {activeFileSegments?.length && (
                  <div className="flex items-center flex-1 text-sm">
                    <FileBreadcrumb pathSegments={activeFileSegments} files={files} onFileSelect={onFileSelect} />
                    {activeFileUnsaved && (
                      <div className="flex gap-1 ml-auto -mr-1.5">
                        <PanelHeaderButton onClick={onFileSave}>
                          <div className="i-ph:floppy-disk-duotone" />
                          {t('buttons.save')}
                        </PanelHeaderButton>
                        <PanelHeaderButton onClick={onFileReset}>
                          <div className="i-ph:clock-counter-clockwise-duotone" />
                          {t('buttons.reset')}
                        </PanelHeaderButton>
                      </div>
                    )}
                  </div>
                )}
              </PanelHeader> */}
              <div className="h-full flex-1 overflow-hidden" id="editorCodeMirror">
                <CodeMirrorEditor
                  theme={theme}
                  isStreaming={isStreaming}
                  // editable={!isStreaming && editorDocument !== undefined }
                  editable={false} // 不允许编辑
                  settings={editorSettings}
                  doc={editorDocument}
                  autoFocusOnDocumentChange={!isMobile()}
                  onScroll={onEditorScroll}
                  onChange={onEditorChange}
                  onSave={onFileSave}
                />
              </div>
            </Panel>
          </PanelGroup>
        </Panel>
        <PanelResizeHandle />
        <TerminalTabs />
      </PanelGroup>
    );
  },
);
