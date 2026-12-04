import { useStore } from '@nanostores/react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import i18n from '~/locales/il8n';
import { authStore, permissionStore } from '~/lib/stores/auth';
import {
  CODE_PLAN_ENTERPRISE,
  CODE_PLAN_FREE,
  CODE_PLAN_PERMIUM,
  CODE_PLAN_PRO,
  CODE_PLAN_ADVANCE,
  CODE_PLAN_TASTE,
  CODE_PLAN_PRO_YEARLY,
  CODE_PLAN_PRO_MONTH,
  CODE_PLAN_QUARTER,
  formatTimestampDiff,
} from '~/utils/recharge';

const usePermissions = () => {
  const { t } = useTranslation();
  const auth: any = useStore(authStore);
  const state = useStore(permissionStore); // 订阅全局状态
  const locales = import.meta.env.VITE_BASE_LOCALES;

  // === 提取公共逻辑函数 ===
  const updatePermissionState = () => {
    // 默认 Free 配置
    let newState = {
      username: '',
      member: CODE_PLAN_FREE,
      memberText: t('pay.level.free'),
      memberTextInfo: t('settings.tokens.free'),
      buttonText: t('settings.tokens.membership'),
      memberDesc: t('settings.tokens.desc1'),
      discountTimes: '',
      expiredTime: '',
      endTime: '',
      canInject: false,
      hasDeepBase: false,
      hasGrade: false,
      hasDownload: false,
      channel: null,
    };

    try {
      const username = auth?.userinfo?.username
        ? auth.userinfo.username
        : auth.userinfo?.phone
          ? auth.userinfo.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')
          : t('settings.self.notSet');
      newState = { ...newState, username };

      const permissionInfo = auth?.userinfo?.permissions?.userPermissionInfoList?.[0];

      if (!permissionInfo) {
        permissionStore.set(newState);
        return;
      }

      const { backendCode, expired, authorizeEndTime, channel } = permissionInfo;
      // 过期时间
      const expiryInfo = !expired ? dayjs(authorizeEndTime).format(locales ? 'MM/DD/YYYY' : 'YYYY.MM.DD') : t('settings.tokens.free');


      switch (backendCode) {
        case CODE_PLAN_ADVANCE:
          if (!expired) {
            const sceleTime = authorizeEndTime - Date.now();
            const expiredTime = formatTimestampDiff(sceleTime, t);
            newState = {
              ...newState,
              member: CODE_PLAN_ADVANCE,
              memberText: t('pay.level.advance'),
              memberTextInfo: expiryInfo,
              memberDesc: t('settings.tokens.desc2'),
              buttonText: t('settings.tokens.membership2'),
              expiredTime,
              endTime: dayjs(authorizeEndTime).format(locales ? 'MM/DD/YYYY' : 'YYYY.MM.DD'),
              canInject: true,
              hasDeepBase: true,
              hasGrade: true,
              hasDownload: true,
            };
          }
          break;

        case CODE_PLAN_TASTE:
          const foldTime = authorizeEndTime + 3 * 24 * 3600 * 1000 - Date.now();
          const folderText = formatTimestampDiff(foldTime, t);
          if (!expired) {
            const sceleTime = authorizeEndTime - Date.now();
            const expiredTime = formatTimestampDiff(sceleTime, t);
            newState = {
              ...newState,
              member: CODE_PLAN_TASTE,
              memberText: t('pay.level.taste'),
              memberTextInfo: expiryInfo,
              memberDesc: t('pay.experienceTime') + expiredTime,
              buttonText: t('settings.tokens.membership2'),
              discountTimes: folderText,
              expiredTime,
              endTime: dayjs(authorizeEndTime).format(locales ? 'MM/DD/YYYY' : 'YYYY.MM.DD'),
              canInject: true,
              hasDeepBase: true,
              hasGrade: true,
              hasDownload: false,
            };
          } else {
            if (foldTime >= 0) {
              newState = {
                ...newState,
                member: CODE_PLAN_FREE,
                memberText: t('pay.level.free'),
                memberTextInfo: t('settings.tokens.free'),
                buttonText: t('settings.tokens.membership'),
                memberDesc: t('settings.tokens.desc1'),
                discountTimes: folderText,
                expiredTime: '',
                canInject: false,
                hasDeepBase: false,
                hasGrade: false,
                hasDownload: false,
              };
            }
          }
          break;

        case CODE_PLAN_QUARTER:
        case CODE_PLAN_PRO:
          if (!expired) {
            const sceleTime = authorizeEndTime - Date.now();
            const expiredTime = formatTimestampDiff(sceleTime, t);
            newState = {
              ...newState,
              member: backendCode,
              memberText: backendCode === CODE_PLAN_QUARTER ? t('pay.level.quarter') : t('pay.level.pro'),
              memberTextInfo: expiryInfo,
              memberDesc: t('settings.tokens.desc2'),
              buttonText: t('settings.tokens.membership2'),
              expiredTime,
              endTime: dayjs(authorizeEndTime).format(locales ? 'MM/DD/YYYY' : 'YYYY.MM.DD'),
              canInject: true,
              hasDeepBase: true,
              hasGrade: true,
              hasDownload: true,
            };
          }
          break;

        case CODE_PLAN_PERMIUM:
          newState = {
            ...newState,
            member: CODE_PLAN_PERMIUM,
            memberText: t('pay.level.all'),
            memberTextInfo: t('settings.tokens.free'),
            memberDesc: t('settings.tokens.desc3'),
            discountTimes: '',
            buttonText: '',
            canInject: true,
            hasDeepBase: true,
            hasGrade: true,
            hasDownload: true,
          };
          break;

        case CODE_PLAN_ENTERPRISE:
          if (!expired) {
            const sceleTime = authorizeEndTime - Date.now();
            const expiredTime = formatTimestampDiff(sceleTime, t);
            console.log(channel);
            newState = {
              ...newState,
              member: CODE_PLAN_ENTERPRISE,
              memberText: t('pay.level.enterprise'),
              channel: channel,
              memberTextInfo: expiryInfo,
              memberDesc: t('settings.tokens.desc3'),
              expiredTime,
              endTime: dayjs(authorizeEndTime).format(locales ? 'MM/DD/YYYY' : 'YYYY.MM.DD'),
              discountTimes: '',
              buttonText: '',
              canInject: true,
              hasDeepBase: true,
              hasGrade: true,
              hasDownload: true,
            };
          }
          break;

        case CODE_PLAN_PRO_MONTH:
          if (!expired) {
            const sceleTime = authorizeEndTime - Date.now();
            const expiredTime = formatTimestampDiff(sceleTime, t);
            newState = {
              ...newState,
              member: CODE_PLAN_PRO_MONTH,
              memberText: t('locales.subcriptionMonth'),
              memberTextInfo: expiryInfo,
              memberDesc: t('settings.tokens.desc3'),
              expiredTime,
              endTime: dayjs(authorizeEndTime).format(locales ? 'MM/DD/YYYY' : 'YYYY.MM.DD'),
              discountTimes: '',
              buttonText: '',
              canInject: true,
              hasDeepBase: true,
              hasGrade: true,
              hasDownload: true,
            };
          }
          break;

        case CODE_PLAN_PRO_YEARLY:
          if (!expired) {
            const sceleTime = authorizeEndTime - Date.now();
            const expiredTime = formatTimestampDiff(sceleTime, t);
            newState = {
              ...newState,
              member: CODE_PLAN_PRO_YEARLY,
              memberText: t('locales.subcriptionYear'),
              memberTextInfo: expiryInfo,
              memberDesc: t('settings.tokens.desc3'),
              expiredTime,
              endTime: dayjs(authorizeEndTime).format(locales ? 'MM/DD/YYYY' : 'YYYY.MM.DD'),
              discountTimes: '',
              buttonText: '',
              canInject: true,
              hasDeepBase: true,
              hasGrade: true,
              hasDownload: true,
            };
          }
          break;
      }
    } catch (error) {
      const username = auth?.userinfo?.username
        ? auth.userinfo.username
        : (auth?.userinfo?.phone ?? t('settings.self.notSet'));
      newState = { ...newState, username };
    }

    // ✅ 更新到 nanostore
    permissionStore.set(newState);
  };

  // === 首次和语言切换时自动刷新 ===
  useEffect(() => {
    if (!auth || !auth.userinfo) return;
    // 初始化
    updatePermissionState();

    // 当语言切换时，重新生成翻译文本
    i18n.on('languageChanged', updatePermissionState);

    // 清理监听
    return () => {
      i18n.off('languageChanged', updatePermissionState);
    };
  }, [auth]); // 注意：auth 变化时重新计算

  return state;
};

export default usePermissions;
