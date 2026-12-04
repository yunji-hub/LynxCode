import { renameLocalProject } from '~/lib/persistence/db';
import { useStore } from '@nanostores/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { projectId as projectIdStore, description as descriptionStore } from '~/lib/persistence';
import { workbenchStore } from '../stores/workbench';

import { useTranslation } from 'react-i18next';
import { updateChatProject } from '~/http/api';
import { toastConfigNone } from '~/utils/toast.config';

interface EditChatDescriptionOptions {
  initialDescription?: string;
  customProjectId?: string | number;
  syncWithGlobalStore?: boolean;
  setOpen?: (bool: boolean) => void;
}

type EditChatDescriptionHook = {
  editing: boolean;
  handleChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleBlur: () => Promise<void>;
  handleSubmit: (event: React.FormEvent) => Promise<void>;
  handleKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => Promise<void>;
  currentDescription: string;
  toggleEditMode: () => void;
};

/**
 * Hook to manage the state and behavior for editing chat descriptions.
 *
 * Offers functions to:
 * - Switch between edit and view modes.
 * - Manage input changes, blur, and form submission events.
 * - Save updates to IndexedDB and optionally to the global application state.
 *
 * @param {Object} options
 * @param {string} options.initialDescription - The current chat description.
 * @param {string} options.customProjectId - Optional ID for updating the description via the sidebar.
 * @param {boolean} options.syncWithGlobalStore - Flag to indicate global description store synchronization.
 * @returns {EditChatDescriptionHook} Methods and state for managing description edits.
 */
export function useEditChatDescription({
  initialDescription = descriptionStore.get()!,
  customProjectId,
  syncWithGlobalStore,
  setOpen,
}: EditChatDescriptionOptions): EditChatDescriptionHook {
  const { t } = useTranslation();
  const projectIdFromStore = useStore(projectIdStore);
  const [editing, setEditing] = useState(false);
  const [currentDescription, setCurrentDescription] = useState(initialDescription);
  const [originalDescription, setOriginalDescription] = useState(initialDescription);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [projectId, setProjectId] = useState<string | any>();

  const hasRun = useRef<boolean>(false);

  // 设置项目id
  useEffect(() => {
    setProjectId(customProjectId || projectIdFromStore);
  }, [customProjectId, projectIdFromStore]);
  // 设置项目名称
  useEffect(() => {
    setCurrentDescription(initialDescription);
    setOriginalDescription(initialDescription);
  }, [initialDescription]);

  const toggleEditMode = useCallback(() => setEditing((prev) => !prev), []);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    hasRun.current = false;
    setCurrentDescription(e.target.value);
  }, []);

  const handleBlur = useCallback(async () => {
    setCurrentDescription(originalDescription);
    toggleEditMode();
  }, [toggleEditMode, originalDescription]);

  const isValidDescription = useCallback(
    (desc: string): boolean => {
      const trimmedDesc = desc.trim();

      if (trimmedDesc === originalDescription) {
        // toggleEditMode();
        return false; // No change, skip validation
      }

      const lengthValid = trimmedDesc.length > 0 && trimmedDesc.length <= 100;
      const characterValid = /^[a-zA-Z0-9\s]+$/.test(trimmedDesc);

      if (!lengthValid) {
        toast.error(t('tips.editSiteNameError1'), toastConfigNone);
        return false;
      }

      // if (!characterValid) {
      //   toast.error(t('tips.editSiteNameError2'), toastConfigNone);
      //   return false;
      // }

      return true;
    },
    [originalDescription],
  );

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (isSubmitting || hasRun.current) return; // 防止重复提交
      setIsSubmitting(true);
      hasRun.current = true;

      if (!isValidDescription(currentDescription)) {
        setCurrentDescription(originalDescription); // ✅补还原
        setIsSubmitting(false);
        hasRun.current = false; // ✅允许再次提交
        toggleEditMode();
        return;
      }

      try {
        await renameLocalProject(String(projectId), currentDescription);
        const res = { code: 200 };

        if (res.code === 200) {
          if (syncWithGlobalStore) {
            descriptionStore.set(currentDescription);
          }
          setOpen && setOpen(false);
          toast.success(t('tips.editSiteNameSuccess'), toastConfigNone);
          setTimeout(() => setOriginalDescription(currentDescription), 0); // 推迟到下一个事件循环
          hasRun.current = false; // ✅ 允许下一次提交
        } else {
          toast.error(t('tips.editSiteNameError3') + ': ' + (res as Error).message, toastConfigNone);
          setTimeout(() => setCurrentDescription(originalDescription), 0); // 推迟到下一个事件循环
        }
      } catch (error) {
        toast.error(t('tips.editSiteNameError3') + ': ' + (error as Error).message, toastConfigNone);
        setTimeout(() => setOriginalDescription(currentDescription), 0); // 推迟到下一个事件循环
      }
      setIsSubmitting(false);
      toggleEditMode();
    },
    [currentDescription, projectId, originalDescription, customProjectId],
  );

  const handleKeyDown = useCallback(
    async (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Escape') {
        await handleBlur();
      }
    },
    [handleBlur],
  );

  return {
    editing,
    handleChange,
    handleBlur,
    handleSubmit,
    handleKeyDown,
    currentDescription,
    toggleEditMode,
  };
}
