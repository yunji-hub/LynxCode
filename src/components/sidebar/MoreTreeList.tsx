import React, { useState } from 'react';
import { Dropdown } from 'antd';
import { toast } from 'react-toastify';
import { electronAPI } from '~/lib/electronBridge';
import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';

import styles from './sidebar.module.scss';

import ChatActionButton from './ChatActionButton';
import { classNames } from '~/utils/classNames';
import { chatStore } from '~/lib/stores/chat';

interface MoreTreeListProps {
  uuid: string;
  hoverUUID: string | null;
  setHoverUUID: (uuid: string | null) => void;
  hoverUUUIDTimeout: any;
  onRename: (event: React.UIEvent) => void;
  onDelete: (event: React.UIEvent) => void;
}

const MoreTreeList: React.FC<MoreTreeListProps> = ({ uuid, setHoverUUID, hoverUUUIDTimeout, onRename, onDelete }) => {
  const { t } = useTranslation();
  const [projectPath, setProjectPath] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const items = [
    {
      label: (
        <div
          className="flex items-center gap-[8px]"
          id={`product_edit_${uuid}`}
          onClick={(event: any) => {
            event.preventDefault();
            event.stopPropagation();
            // @ts-ignore
            window?.tracker?.trackAction('click', {
              id: `product_edit_${uuid}`,
              text: `项目重命名`,
            });
            onRename?.(event);
          }}
        >
          <div className={classNames('text-[16px]', 'i-ph:pencil-line text-[#000] dark:text-[#fff]')}></div>
          <div className={classNames('text-[14px] text-medium', 'text-[#000] dark:text-[#fff]')}>
            {t('tooptip.renameChat')}
          </div>
        </div>
      ),
      key: 'rename',
    },
    {
      label: (
        <div
          className="flex items-center gap-[8px]"
          id={`product_del_${uuid}`}
          onClick={(event: any) => {
            event.preventDefault();
            event.stopPropagation();
            // @ts-ignore
            window?.tracker?.trackAction('click', {
              id: `product_del_${uuid}`,
              text: '项目删除',
            });
            onDelete?.(event);
          }}
        >
          <div className={classNames('text-[16px]', 'i-ph:trash text-[#FF3A31]')}></div>
          <div className={classNames('text-[14px] text-medium', 'text-[#FF3A31]')}>{t('tooptip.deleteChat')}</div>
        </div>
      ),
      key: 'delete',
    },
  ];
  // Resolve through the desktop bridge without opening or loading the project.
  const menuItems = [items[1], items[0]];
  if (electronAPI) {
    menuItems.push(
      {
        key: 'copy-project-path',
        label: (
            <div title={projectPath || undefined} className="flex items-center gap-[8px] text-[14px] text-[#000] dark:text-[#fff]" onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void electronAPI.getProjectDir(uuid).then((dir) => navigator.clipboard.writeText(dir))
                .then(() => {
                  toast.success(t('projectLocation.copied'));
                  setMenuOpen(false);
                  clearTimeout(hoverUUUIDTimeout.current);
                  setHoverUUID(null);
                })
                .catch(() => toast.error(t('projectLocation.failed')));
            }}>
              <span className="i-ph:copy-simple text-[16px]" />
              <span>{t('projectLocation.copyProject')}</span>
            </div>
        ),
      },
      {
        key: 'open-project-folder',
        label: (
          <div className="flex items-center gap-[8px] text-[14px] text-[#000] dark:text-[#fff]" onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void electronAPI.openProjectDir(uuid).catch(() => toast.error(t('projectLocation.failed')));
          }}>
            <span className="i-ph:folder-open text-[16px]" />
            <span>{t('projectLocation.openProject')}</span>
          </div>
        ),
      },
    );
  }

  /**
   * {items.map((item) => (
            <DropdownMenu.Item
              key={item.key}
              id={item.id}
              onClick={item.onClick}
              className={classNames(
                'cursor-pointer',
                'px-[8px] py-[12px] min-w-[114px] box-border rounded-[6px] hover:bg-[#F7F7F7] dark:hover:bg-[#414141]',
              )}
            >
              <div className="flex items-center gap-[8px]">
                <div
                  className={classNames('text-[16px]', {
                    'i-ph:pencil-line text-[#000] dark:text-[#fff]': item.key === 'rename',
                    'i-ph:trash text-[#FF3A31]': item.key === 'delete',
                  })}
                ></div>
                <div
                  className={classNames('text-[14px] text-medium', {
                    'text-[#000] dark:text-[#fff]': item.key === 'rename',
                    'text-[#FF3A31]': item.key === 'delete',
                  })}
                >
                  {item.content}
                </div>
              </div>
            </DropdownMenu.Item>
          ))}
   */

  return (
    <Dropdown
      open={menuOpen}
      menu={{ items: menuItems }}
      placement="bottomLeft"
      mouseEnterDelay={0.1}
      mouseLeaveDelay={0.3} // 0.3 秒内不关闭
      onOpenChange={(open, info) => {
        setMenuOpen(open);
        if (open) {
          setProjectPath('');
          void electronAPI?.getProjectDir(uuid).then(setProjectPath).catch(() => setProjectPath(''));
          clearTimeout(hoverUUUIDTimeout.current);
          setHoverUUID(uuid);
          chatStore.setKey('openMenu', true);
        } else {
          hoverUUUIDTimeout.current = setTimeout(() => {
            setHoverUUID(null);
          }, 300);
        }
      }}
      classNames={{ root: 'SideBarDropDown' }}
    >
      <span
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="i-ph:dots-three-bold hover:text-[#2563EB] text-[16px]"
      ></span>
    </Dropdown>
  );
};

export default MoreTreeList;
