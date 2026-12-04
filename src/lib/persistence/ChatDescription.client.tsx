import { useStore } from '@nanostores/react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import WithTooltip from '~/components/ui/Tooltip';
import { useEditChatDescription } from '~/lib/hooks';
import {
  description as descriptionStore,
  projectId as projectIdStore,
  projectVisibility as projectVisibilityStore,
} from '~/lib/persistence';
import { workbenchStore } from '~/lib/stores/workbench';
import { useTranslation } from 'react-i18next';
import { classNames } from '~/utils/classNames';
import { useEffect, useState } from 'react';
import { updateChatProject } from '~/http/api';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import { authStore, setMemberShipType, setMemberShipVisible, setRechargeTabValue, setRechargeVisible } from '../stores/auth';
import usePermissions from '../hooks/usePermissions';
import { CODE_PLAN_FREE } from '~/utils/recharge';

export function ChatDescription() {
  const { t } = useTranslation();
  const projectId = useStore(projectIdStore);
  const auth = useStore(authStore);
  const initialDescription = useStore(descriptionStore)!;
  const projectVisibility = useStore(projectVisibilityStore)!;
  const [open, setOpen] = useState(false);
  const [radioValue, setRadioValue] = useState(projectVisibility);
  // * 根据权限设置判断是否可以修改项目状态
  const { hasGrade, member } = usePermissions();

  const [visibleArr, setVisibleArr] = useState<any[]>([
    {
      value: 1,
      label: t('chat.public'),
    },
    {
      value: 2,
      label: t('chat.private'),
    },
  ]);

  const { editing, handleChange, handleBlur, handleSubmit, handleKeyDown, currentDescription, toggleEditMode } =
    useEditChatDescription({
      initialDescription,
      syncWithGlobalStore: true,
      setOpen,
    });

  if (!initialDescription) {
    // doing this to prevent showing edit button until chat description is set
    return null;
  }

  const handleRadioChange = async (ev: any) => {
    if (!hasGrade) {
      // 直接打开了充值界面
      // setRechargeTabValue('PLAN');
      // setRechargeVisible(true);

      // 打开充值提示页
      setMemberShipType('privacy');
      setMemberShipVisible(true);
      return;
    }

    let value = ev.target.value;
    let oldValue = radioValue;
    try {
      setRadioValue(parseInt(value));
      const res: any = await updateChatProject(projectId as any, {
        grade: parseInt(value),
      });
      if (res.code === 200) {
        projectVisibilityStore.set(parseInt(value) as any);
        toast.success(t('tips.editSiteNameSuccess'), toastConfigNone);
      } else {
        toast.error(t('tips.editSiteNameError3'), toastConfigNone);
        setRadioValue(oldValue);
      }
    } catch (error) {
      toast.error(JSON.stringify(error) || t('tips.editSiteNameError3'), toastConfigNone);
      setRadioValue(oldValue);
    }
  };

  return (
    <div className="flex items-center justify-center">
      {/* {editing ? (
        <form onSubmit={handleSubmit} className="flex items-center justify-center">
          <input
            type="text"
            className="bg-kiwi-elements-background-depth-1 text-kiwi-elements-textPrimary rounded px-2 mr-2 w-fit"
            autoFocus
            value={currentDescription}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            style={{ width: `${Math.max(currentDescription.length * 8, 100)}px` }}
          />
          <TooltipProvider>
            <WithTooltip tooltip={t('buttons.save')}>
              <div className="flex justify-between items-center p-2 rounded-md bg-kiwi-elements-item-backgroundAccent">
                <button
                  type="submit"
                  className="i-ph:check-bold scale-110 hover:text-kiwi-elements-item-contentAccent"
                  onMouseDown={handleSubmit}
                />
              </div>
            </WithTooltip>
          </TooltipProvider>
        </form>
      ) : (
        <>
          {currentDescription}
          <TooltipProvider>
            <WithTooltip tooltip={t('tooptip.renameChat')}>
              <div className="flex justify-between items-center p-2 rounded-md bg-kiwi-elements-item-backgroundAccent ml-2">
                <button
                  type="button"
                  className="i-ph:pencil-fill scale-110 hover:text-kiwi-elements-item-contentAccent"
                  onClick={(event) => {
                    event.preventDefault();
                    toggleEditMode();
                  }}
                />
              </div>
            </WithTooltip>
          </TooltipProvider>
        </>
      )} */}
      <Popover.Root
        open={workbenchStore.nowEndingStreaming ? false : open}
        onOpenChange={(nextOpen) => {
          if (!workbenchStore.nowEndingStreaming) {
            setOpen(nextOpen);
          }
        }}
      >
        <Popover.Trigger asChild>
          <div
            className={classNames(
              'flex items-center gap-1 py-0 px-2 cursor-pointer text-kiwi-elements-textPrimary rounded-md border  hover:bg-kiwi-elements-background-depth-4 hover:border-kiwi-elements-borderColor',
              {
                'border-kiwi-elements-borderColor bg-kiwi-elements-background-depth-4': open,
                'bg-transparent  border-transparent': !open,
              },
            )}
          >
            <h6 className={'max-w-[120px] leading-[30px] truncate'}>{initialDescription}</h6>
            <div
              className={classNames(
                'text-lg text-kiwi-elements-textPrimary w-4 h-4',
                { 'i-ph:lock': projectVisibility === 2 },
                { 'i-ph:globe-hemisphere-west': projectVisibility === 1 },
              )}
            ></div>
            <div className={classNames('', { 'i-ph:caret-down': !open, 'i-ph:caret-up': open })}></div>
          </div>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            onOpenAutoFocus={(e) => e.preventDefault()}
            asChild
            sideOffset={5} // 控制与触发器的间距
            tabIndex={-1} // 关键点：阻止自动聚焦
            className="border border-kiwi-elements-borderColor p-2 rounded-lg z-[996] bg-kiwi-elements-background-depth-1 w-[50vw] max-w-[300px]"
          >
            <div>
              <div className="px-3 py-2 focus:outline-none text-kiwi-elements-lynx-backgroundPrimary">
                <h6 className={'text-sm text-kiwi-elements-item-contentDefault'}>{t('chat.ptojectTitle')}</h6>
                <div className="mt-2">
                  <form onSubmit={handleSubmit} className="flex items-center justify-start">
                    <input
                      type="text"
                      className="bg-kiwi-elements-background-depth-1 border border-[1px] border-kiwi-elements-borderColor text-kiwi-elements-textPrimary rounded px-2 mr-2 w-fit foucus:outline-none h-[28px] flex-1 focus:kiwi-elements-lynx-backgroundPrimary outline-kiwi-elements-lynx-backgroundPrimary"
                      value={currentDescription}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      onKeyDown={handleKeyDown}
                      disabled={workbenchStore.nowEndingStreaming}
                      style={{ width: `${currentDescription ? Math.max(currentDescription.length * 8, 100) : '20'}px` }}
                    />
                    <TooltipProvider>
                      <WithTooltip tooltip={t('buttons.save')}>
                        <div
                          className={classNames('flex justify-between items-center p-2 rounded-md font-medium', {
                            'bg-kiwi-elements-borderColor':
                              workbenchStore.nowEndingStreaming || currentDescription === initialDescription,
                            'bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text hover:bg-kiwi-elements-lynx-backgroundPrimaryActive':
                              !(workbenchStore.nowEndingStreaming || currentDescription === initialDescription),
                          })}
                        >
                          <button
                            type="submit"
                            disabled={workbenchStore.nowEndingStreaming || currentDescription === initialDescription}
                            className={classNames(
                              'i-ph:check-bold',
                              {
                                'cursor-not-allowed text-kiwi-elements-lynx-backgroundPrimary':
                                  workbenchStore.nowEndingStreaming || currentDescription === initialDescription,
                              },
                              {
                                'text-kiwi-elements-button-solid-text': !(
                                  workbenchStore.nowEndingStreaming || currentDescription === initialDescription
                                ),
                              },
                            )}
                            onMouseDown={handleSubmit}
                          ></button>
                        </div>
                      </WithTooltip>
                    </TooltipProvider>
                  </form>
                </div>
              </div>
              <div className="px-3 py-2 focus:outline-none text-kiwi-elements-lynx-backgroundPrimary">
                <h6 className={'text-sm  text-kiwi-elements-item-contentDefault'}>{t('chat.projectVisibility')}</h6>
                <ul className="mt-2">
                  {visibleArr.map((item) => (
                    <li key={item.value} className="cursor-pointer">
                      {/* <WithTooltip
                        tooltip={!hasGrade ? t('tooptip.deepBasemerberUseVip') : t('tooptip.manageDB')}
                        position="top"
                      ></WithTooltip> */}
                      <div className="inline-flex items-center gap-2 py-1 cursor-pointer bg-transparent text-kiwi-elements-pay-textB font-semibold rounded-lg border border-transparent">
                        <input
                          id={`grade_${item.value}`}
                          type="radio"
                          name="grade"
                          value={item.value}
                          checked={radioValue === item.value}
                          onChange={handleRadioChange}
                          // disabled={!hasGrade || workbenchStore.nowEndingStreaming}
                          disabled={workbenchStore.nowEndingStreaming}
                        />
                        <div
                          className={classNames(
                            'text-lg w-4 h-4 text-kiwi-elements-textPrimary',
                            { 'i-ph:lock': item.value === 2 },
                            { 'i-ph:globe-hemisphere-west': item.value === 1 },
                          )}
                        ></div>
                        {!hasGrade && item.value === 1 ? (
                          <WithTooltip
                            tooltip={t('tooptip.projectPublicFree')}
                            position="top"
                          >
                            <label
                              htmlFor={`grade_${item.value}`}
                              className="cursor-pointer text-kiwi-elements-textPrimary"
                            >
                              {item.label}
                            </label>
                          </WithTooltip>
                        ) : (
                          <label
                            htmlFor={`grade_${item.value}`}
                            className="cursor-pointer text-kiwi-elements-textPrimary"
                          >
                            {item.label}
                          </label>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
