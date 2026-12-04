import React, { useState } from 'react';
import { Popover } from 'antd';
import { useTranslation } from 'react-i18next';
import { useStore } from '@nanostores/react';

import { themeStore } from '~/lib/stores/theme';
import { classNames } from '~/utils/classNames';

import styles from './help.module.scss';

const ContentNode = ({ product }: any) => {
  const { t } = useTranslation();

  return (
    <div className="">
      <div>
        <img
          src={product === 'product_applet' ? '/images/icons/icon_applet.jpg' : '/images/icons/qrcode.png'}
          className="w-[170px] h-[170px]"
          alt={product === 'product_applet' ? t('applet.title') : t('help.wechatQrcode')}
        />
      </div>
      <p className="pt-2 font-semibold text-kiwi-elements-textPrimary text-base text-center">
        {product === 'product_applet' ? t('applet.scan') : t('help.wechatQrcode')}
      </p>
    </div>
  );
};

export const FlatRight = () => {
  const { t } = useTranslation();
  const theme = useStore(themeStore);

  const [activeKey, setActiveKey] = useState<string | null>(null);
  const helpCenter = [
    // {
    //   icon: 'icon_feedback_light.png',
    //   darkIcon: 'icon_feedback_dark.png',
    //   url: '',
    //   key: 'feedback',
    //   title: t('help.feedback'),
    // },
    {
      icon: 'icon_applet_light.png',
      darkIcon: 'icon_applet_dark.png',
      url: '',
      key: 'product_applet',
      title: t('help.mobile'),
    },
    {
      icon: 'icon_official_account_light.png',
      darkIcon: 'icon_official_account_dark.png',
      url: '',
      key: 'product_officical',
      title: t('help.officical'),
    },

  ];

  const handleClick = (item: any) => {
    // 🔒 点击普通项时关闭其他 Popover
    setActiveKey(null);
    if (item.url) {
      window.open(item.url);
    }
  };

  return (
    <div
      className={classNames(
        styles.shadowHelp,
        'fixed bg-kiwi-elements-background-depth-1 right-6 bottom-30 w-[72px] rounded-lg overflow-hidden customer-shadow-help z-max',
      )}
    >
      {helpCenter.map((item: any, index: number) => {
        const { key, icon, darkIcon, title } = item;

        if (['product_contact', 'product_applet', 'product_officical'].includes(key)) {
          return (
            <Popover
              key={index}
              placement="left"
              title={null}
              content={<ContentNode product={key} />}
              // trigger={key === 'product_applet' ? ['click', 'hover'] : ['click']}
              trigger={['click', 'hover']}
              open={activeKey === key}
              onOpenChange={(visible) => {
                setActiveKey(visible ? key : null);
                // @ts-ignore
                visible && window?.tracker?.trackAction('click', { id: key, text: title });
              }}
            >
              <div
                className="w-[72px] h-[72px] flex items-center justify-center cursor-pointer bg-kiwi-elements-help-bg hover:bg-kiwi-elements-help-bgHover"
                id={key}
                data-track
              >
                <div className="flex flex-col justify-center items-center">
                  <div className="img mb-1">
                    <img
                      src={theme === 'dark' ? `/images/icons/${darkIcon}` : `/images/icons/${icon}`}
                      className="w-[28px] h-[28px]"
                      alt={title}
                    />
                  </div>
                  <p className="text-sm text-kiwi-elements-textSecondary">{title}</p>
                </div>
              </div>
            </Popover>
          );
        }

        return (
          <div
            key={index}
            className="w-[72px] h-[72px] flex items-center justify-center cursor-pointer bg-kiwi-elements-help-bg hover:bg-kiwi-elements-help-bgHover"
            id={item.key}
            onClick={() => handleClick(item)}
            data-track
          >
            <div className="flex flex-col justify-center items-center">
              <div className="img mb-1">
                <img
                  src={theme === 'dark' ? `/images/icons/${darkIcon}` : `/images/icons/${icon}`}
                  className="w-[28px] h-[28px]"
                  alt={title}
                />
              </div>
              <p className="text-sm text-kiwi-elements-textSecondary">{title}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default FlatRight;
