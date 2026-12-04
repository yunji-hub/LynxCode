import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import il8n from '~/locales/il8n';
import { classNames } from '~/utils/classNames';

interface PresetDefaultLoadingProps {
  type: string;
}

interface PresetItem {
  src: string;
  title: string;
  iconClassName: string;
}

/**
 * 垂直居中显示图片和内容的组件
 * 上方为图片，下方为内容
 */
const PresetDefaultLoading = ({ type }: PresetDefaultLoadingProps) => {
  const { t } = useTranslation();
  // 历史记录空的
  const historyEmpty: PresetItem = {
    src: '/images/default/icon_history_empty.png',
    title: t('default.historyEmpty'),
    iconClassName: 'w-[80px] h-[95px]',
  };
  // 历史记录搜索空的
  const historySearchEmpty: PresetItem = {
    src: '/images/default/icon_history_search_empty.png',
    title: t('default.historySearchEmpty'),
    iconClassName: 'w-[100px] h-[100px]',
  };
  // 打包记录
  const bundlePackageEmpty: PresetItem = {
    src: '/images/default/icon_bundle_empty.png',
    title: t('default.bundlePackageEmpty'),
    iconClassName: 'w-[110px] h-[114px]',
  };
  // 小程序打包记录
  const bundleAppletEmpty: PresetItem = {
    src: '/images/default/icon_bundle_empty.png',
    title: t('default.bundleAppletEmpty'),
    iconClassName: 'w-[110px] h-[114px]',
  };
  // 订单
  const orderEmpty: PresetItem = {
    src: '/images/default/icon_order_empty.png',
    title: t('default.orderEmpty'),
    iconClassName: 'w-[80px] h-[110px]',
  };
  // 资源列表
  const resourceEmpty: PresetItem = {
    src: '/images/default/icon_order_empty.png',
    title: t('default.resourceEmpty'),
    iconClassName: 'w-[80px] h-[110px]',
  };

  const presetDefault = () => {
    return {
      historyEmpty,
      historySearchEmpty,
      bundlePackageEmpty,
      bundleAppletEmpty,
      orderEmpty,
      resourceEmpty,
    };
  };

  const [preset, setPreset] = useState<Record<string, PresetItem> | null>(null);

  useEffect(() => {
    setPreset(presetDefault());
  }, [il8n.language]);

  if (!preset || !type) {
    return null;
  }

  return (
    <div className="flex flex-col items-center justify-center w-full h-full">
      <div className="flex items-center justify-center">
        <img src={preset?.[type].src} className={classNames(preset?.[type].iconClassName)} alt={preset?.[type].title} />
      </div>
      <div className="text-[14px] leading-[20px] text-[#666] dark:text-[#999]">{preset?.[type].title}</div>
    </div>
  );
};

export default PresetDefaultLoading;
