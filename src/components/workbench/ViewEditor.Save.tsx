import { isElectron, electronAPI } from '~/lib/electronBridge';
import { toast } from 'react-toastify';
import { saveProjectEdits } from '~/lib/persistence/db';
import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chatXHROperation } from '~/http/api';
import { isManage } from '~/lib/persistence';
import { setGeneratorType, setTaskViaible, updateTaskInformations } from '~/lib/stores/auth';
import {
  newEditorElements,
  currentEditorElementId,
  editRunAction,
  oldEditorElements,
  isClearAll,
  isInjectElement,
  isViewEditor,
  pluginEditorLanguage,
  isSaveAll,
  clearViewEditorAllData,
} from '~/lib/stores/inject';
import { workbenchStore } from '~/lib/stores/workbench';
import { editCodeRunLastAction } from '~/utils/addAndRunAction';
import { classNames } from '~/utils/classNames';
import { WORK_DIR } from '~/utils/constants';
import { getEffectiveAttrs, replaceClassAndContent } from '~/utils/replaceFileContent';

interface ViewEditorSaveProps {
  open: boolean;
  resetInjectElement: (data: any) => void;
  setCompleted: (val: any) => void;
  isPreviewEdit: boolean;
  setIsPreviewEdit: (val: boolean) => void;
}
const ViewEditorSave = ({
  open,
  resetInjectElement,
  setCompleted,
  isPreviewEdit,
  setIsPreviewEdit,
}: ViewEditorSaveProps) => {
  const { t } = useTranslation();

  const [saveLoding, setSaveLoading] = useState(false);

  const siteUUID = useStore(workbenchStore.site_uuid);
  const boolInject: any = useStore(isInjectElement);
  const currentElement: any = useStore(currentEditorElementId); // * 当前选择的element
  const oldElementAttrs: any = useStore(oldEditorElements); // 旧的
  const newElementAttrs: any = useStore(newEditorElements); // * 当前选择的element的属性集合
  const pluginLanguage = useStore(pluginEditorLanguage);

  // 取消
  const onCancel = async () => {
    if (!oldElementAttrs || !newElementAttrs) return;

    if (isPreviewEdit) {
      isViewEditor.set(false);
      setGeneratorType('inject');
      updateTaskInformations({
        title: t('chatTask.giveUpTitle'),
        content: t('chatTask.giveUpDescription'),
      });
      setTaskViaible(true);
      return;
    }
    const tempInject = { ...newElementAttrs };

    isViewEditor.set(false);
    isClearAll.set(true);

    const result: any = [];

    for (const key in tempInject) {
      const origin = oldElementAttrs[key];
      const attrs = origin.attributes || {};
      const tagName = origin.tagName;
      const className = origin.className || '';
      const elementText = decodeURIComponent(attrs['data-plugin-tag-content'] || '');
      const src = attrs.src || '';
      const isMap = decodeURIComponent(attrs['data-plugin-element-map'] || '') === 'true';
      const hasChildren = decodeURIComponent(attrs['data-plugin-has-element-children'] || '') === 'true';

      const resetData = {
        elementUniqueId: key,
        className,
        newClassName: '',
        elementText,
        tagName,
        src,
        styles: '',
        isMap,
        hasChildren,
      };
      result.push(resetData);
    }
    resetInjectElement(result);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    isClearAll.set(false);
  };

  const buildSaveObj = () => {
    const fileGroups: Record<
      string,
      {
        filePath: string;
        fileKey: string;
        patches: {
          startLine: string;
          endLine: string;
          oldText: string;
          elementText: string;
          newClassNameSave: string;
          newImgUrl?: string;
          isMap?: boolean;
          elementType: string;
          newSvgSrc?: string;
          isDeleted: boolean;
          styles: string;
        }[];
      }
    > = {};

    // Step 1: 聚合
    for (const key in newElementAttrs) {
      const inject = newElementAttrs[key];
      if (!inject.isEdit) continue;
      const origin = oldElementAttrs[key];
      const attr = origin.attributes;

      const fileKey = decodeURIComponent(attr['data-plugin-component-file-path']);
      const filePath = `${WORK_DIR}/${fileKey}`;
      const isMap = decodeURIComponent(attr['data-plugin-element-map']) === 'true';
      const startLine = decodeURIComponent(attr['data-plugin-start-line-column']);
      const endLine = decodeURIComponent(attr['data-plugin-end-line-column']);
      const oldText = decodeURIComponent(attr['data-plugin-tag-content']);
      const elementText = inject.elementText ?? oldText;

      const elementType = inject.elementType;
      const newSvgSrc = inject.newSvgSrc || '';
      const newClassNameSave = inject.newClassName ?? inject.className;
      const newImgUrl = inject.src || '';

      if (!fileGroups[fileKey]) {
        fileGroups[fileKey] = {
          filePath,
          fileKey,
          patches: [],
        };
      }

      fileGroups[fileKey].patches.push({
        startLine,
        endLine,
        oldText,
        elementText,
        newClassNameSave,
        newImgUrl,
        isMap,
        elementType,
        newSvgSrc,
        isDeleted: inject.isDeleted === true,
        styles: inject.styles || "",
      });
    }

    const saveList = [];

    for (const fileKey in fileGroups) {
      const { filePath, patches } = fileGroups[fileKey];
      let oldContent = workbenchStore.filePathContent(filePath);

      if (!oldContent) return;

      // 按行号倒序处理，避免修改位置后影响后续定位
      const sortedPatches = patches.sort((a, b) => {
        const aLine = parseInt(a.startLine.split(':')[0], 10);
        const bLine = parseInt(b.startLine.split(':')[0], 10);
        return bLine - aLine || parseInt(b.startLine.split(':')[1], 10) - parseInt(a.startLine.split(':')[1], 10);
      });

      saveList.push({file_path: fileKey, file_content: oldContent, patches: sortedPatches});
    }

    return saveList;
  };
  const onSave = async () => {
    if (!isPreviewEdit) return;
    if (!newElementAttrs) return;

    try {
      let saveObj: any = buildSaveObj();

      // return;

      setSaveLoading(true);

      const originals = Object.fromEntries(saveObj.map((item: any) => [item.file_path, item.file_content]));
      let files: Record<string, string>;
      if (isElectron) {
        ({ files } = await electronAPI!.editFiles(siteUUID, saveObj));
        try { await saveProjectEdits(siteUUID, files); }
        catch (error) {
          for (const [file, content] of Object.entries(originals)) await electronAPI!.writeFile(siteUUID, file, String(content));
          throw error;
        }
      } else {
        const response = await fetch(`http://${window.location.hostname}:3001/edit`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId: siteUUID, edits: saveObj }),
        });
        if (!response.ok) throw new Error(await response.text());
        ({ files } = await response.json());
        try { await saveProjectEdits(siteUUID, files); }
        catch (error) {
          const rollback = await fetch(`http://${window.location.hostname}:3001/files`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({projectId:siteUUID, files:originals}) });
          if (!rollback.ok) throw new Error('Local save and rollback failed; reopen project to resync');
          throw error;
        }
      }
      for (const [path, content] of Object.entries(files)) await workbenchStore.updateEditorFileConent(path, String(content));
      clearViewEditorAllData();
      setSaveLoading(false);
    } catch (error) {
      setSaveLoading(false);
      toast.error(error instanceof Error ? error.message : 'Save failed');
      console.error('Error parsing oldElementAttrs:', error);
    }
  };

  if (!open) return null;

  return (
    <div className="shrink-0 h-[48px] bg-white dark:bg-[#1d2127] flex items-center justify-between px-[20px] border-t border-[#E3E3E3] dark:border-[#2f2f2f]">
      {/* 左侧：图标 + 文字 */}
      <div className="flex items-center gap-2 text-[14px] text-[#000] dark:text-[#fff]">
        <i className="i-ph:arrow-square-in-bold text-[20px]" />
        <span>{t('buttons.injectElement')}</span>
      </div>

      {/* 右侧：取消 & 保存按钮 */}
      <div className="flex items-center justify-end gap-4">
        <button
          className={classNames(
            'px-3 py-1.5 h-[32px] min-w-[68px] bg-transparent dark:bg-[#34373B] box-border text-[13px] rounded-[6px] border border-[#E3E3E3] dark:border-none text-[#000] dark:text-[#fff] cursor-pointer hover:opacity-90',
            {
              'opacity-80 !hover:opacity-80 !cursor-not-allowed': saveLoding,
            },
          )}
          onClick={onCancel}
          disabled={saveLoding}
          id="inject-reset-all"
        >
          {t('buttons.cancel')}
        </button>
        <button
          onClick={onSave}
          className={classNames(
            'px-3 py-1.5 h-[32px] min-w-[68px] box-border text-[13px] rounded-[6px] bg-[#2563EB] text-white hover:opacity-90 flex items-center justify-center gap-3',
            {
              'opacity-80 !hover:opacity-80 !cursor-not-allowed': saveLoding || !isPreviewEdit,
            },
          )}
          disabled={saveLoding || !isPreviewEdit}
          id="inject-save-all"
        >
          {saveLoding && (
            <>
              <i className="i-ph:arrow-clockwise animate-spin" />
            </>
          )}
          <span>{t('buttons.save')}</span>
        </button>
      </div>
    </div>
  );
};

export default ViewEditorSave;
