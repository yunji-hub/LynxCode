import { useStore } from '@nanostores/react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router-dom';
import { chatStore } from '~/lib/stores/chat';

const Footer = () => {
  const { t } = useTranslation();
  const location = useLocation();
  // 获取所有路由参数对象
  const params = useParams();
  const [visible, setVisible] = useState<boolean>(false);

  // 或者解构获取特定参数
  const { id } = useParams();

  const { openStarted } = useStore(chatStore);

  useEffect(() => {
    if ((location.pathname.startsWith('/chat') && id) || openStarted) {
      setVisible(false);
    } else {
      setVisible(true);
      chatStore.setKey('openStarted', false);
    }
  }, [location, openStarted]);

  return (
    <>
      {visible && (
        <div className="w-full py-2 text-sm flex justify-center items-center text-kiwi-elements-pay-textB gap-3">
          {/* <div>Copyright © </div> */}
          <div>
            {t('copyright.support')}
            {t('copyright.enterprise')}
          </div>
          {/* <div>All Rights Reserved.</div> */}
        </div>
      )}
    </>
  );
};

export default Footer;