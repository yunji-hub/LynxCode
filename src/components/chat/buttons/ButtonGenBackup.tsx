import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '~/components/ui/IconButton';
import usePermissions from '~/lib/hooks/usePermissions';
import { isCache, isDatabase, isManage, isTechStack } from '~/lib/persistence';
import { classNames } from '~/utils/classNames';
import {
  authStore,
  setBackupVisible,
  setMemberShipType,
  setMemberShipVisible,
  updateSignStatus,
} from '~/lib/stores/auth';
import il8n from '~/locales/il8n';

interface ButtonGenBackupProps {
  disabled: boolean;
}

const TechStack = {
  2: 'Python',
  3: 'Node',
  4: 'PHP',
};
const Cache = {
  0: '',
  1: 'Redis',
};
const Database = {
  0: '',
  1: 'Sqlite',
  2: 'Mysql',
};

const ButtonGenBackup = ({ disabled }: ButtonGenBackupProps) => {
  const { t } = useTranslation();
  const { hasDeepBase } = usePermissions();

  const auth = useStore(authStore);
  const manageNum = useStore(isManage);
  const isTechStackNum = useStore(isTechStack);
  const isCacheNum = useStore(isCache);
  const isDatabaseNum = useStore(isDatabase);

  let normalTitle = t('tooptip.manage');
  const [title, setTitle] = useState(normalTitle);

  const handlerManageDB = () => {
    if (!auth?.token) {
      updateSignStatus(true);
      // @ts-ignore
      window?.tracker?.trackAction('click', { id: 'pre_login_deepbase' });
      return;
    }
    if (auth.token) {
      if (!hasDeepBase) {
        setMemberShipType('manage');
        setMemberShipVisible(true);
        return;
      }

      setBackupVisible(true);
      return;
      // if (workbenchStore.siteUUID) {
      //   if (!manageStarted) {
      //     if (isManage.get() === 0) {
      //       setTaskViaible(true);
      //       setGeneratorType('dbAndAPI');
      //       updateTaskInformations({ title: t('chatTask.managerTitle'), content: t('chatTask.managerDesc') });
      //     } else {
      //       isManage.set(0);
      //     }
      //   }
      // } else {
      //   isManage.set(isManage.get() === 1 ? 0 : 1);
      // }
    } else {
      // if (isManage.get() === 1) {
      //   isManage.set(0);
      //   localStorage.removeItem('append_db');
      // } else {
      //   isManage.set(1);
      //   localStorage.setItem('append_db', Math.random().toString());
      // }
    }
  };

  useEffect(() => {
    if (manageNum === 0) {
      setTitle(normalTitle);
    } else if (manageNum === 1) {
      setTitle('Deepbase');
    } else {
      // @ts-ignore
      let newTitle = [TechStack[String(isTechStackNum)], Cache[String(isCacheNum)], Database[String(isDatabaseNum)]];
      newTitle = newTitle.filter((item) => item !== '');
      setTitle(newTitle.join(' + '));
    }
  }, [manageNum, isCacheNum, isDatabaseNum, il8n.language]);

  return (
    <IconButton
      title={!hasDeepBase ? t('tooptip.deepBasemerberUseVip') : t('tooptip.manageDB')}
      position="bottom"
      className={classNames('transition-all border border-kiwi-elements-lynx-modalBorder', {
        'text-kiwi-elements-lynx-backgroundPrimary! border-kiwi-elements-lynx-backgroundPrimaryTransActive! bg-kiwi-elements-lynx-backgroundPrimaryTrans! font-semibold':
          manageNum >= 1
      })}
      id="product_generate_backend"
      onClick={() => handlerManageDB()}
      disabled={disabled}
    >
      <div className="p-[2px]">
        <div className="flex items-center gap-1">
          <div
            className={classNames('text-xl', {
              'i-ph:database-fill  font-semibold': manageNum >= 1,
              'i-ph:database': manageNum === 0,
            })}
          ></div>
          <div className={classNames('text-sm')}>{title}</div>
        </div>
      </div>
    </IconButton>
  );
};

export default ButtonGenBackup;
