import React, { useEffect, useRef, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Popover } from 'antd';
import Cookies from 'js-cookie';
import { useTranslation } from 'react-i18next';
import { useStore } from '@nanostores/react';
import { toast } from 'react-toastify';

import { IconButton } from '~/components/ui/IconButton';

import styles from './header.module.scss';
import setCookitDomain from '~/utils/cookieDomain';
import {
  authStore,
  clearAuthInfo,
  updateUserCenterOpen,
  updateUserCenterType,
  fetchCurrentUserTokens,
  fetchPermission,
  generatorAppTooltipVisible,
  setGeneratorAppTooltipVisible,
  setGeneratorAppListVisible,
  generatorAppTooltipText,
  updateGeneratorAppTooltipText,
  generatorAppNoticeNums,
  updateGeneratorAppNoticeNums,
  setRechargeTabValue,
  setRechargeVisible,
  setRechargeTypeString,
} from '~/lib/stores/auth';
import { userSignOut } from '~/http/user';
import { formatterScaleInteger } from '~/utils/formatterScale';

import { themeStore } from '~/lib/stores/theme';
import { classNames } from '~/utils/classNames';
import { toastConfigNone } from '~/utils/toast.config';
import {
  CODE_PLAN_FREE,
  CODE_PLAN_PERMIUM,
  CODE_PLAN_PRO,
  CODE_PLAN_ENTERPRISE,
  CODE_PLAN_ADVANCE,
  CODE_PLAN_TASTE,
  CODE_PLAN_PRO_MONTH,
  CODE_PLAN_PRO_YEARLY,
} from '~/utils/recharge';
import usePermissions from '~/lib/hooks/usePermissions';

interface HeaderDropDownProps {
  username: any;
  loading: boolean;
}

const ContentNode = ({ product }: any) => {
  const { t } = useTranslation();
  return (
    <div className="">
      <div>
        <img
          src={product === 'product_user_applet' ? '/images/icons/icon_applet.jpg' : '/images/icons/qrcode.png'}
          className="w-[170px] h-[170px]"
          alt={product === 'product_user_applet' ? t('applet.title') : t('help.wechatQrcode')}
        />
      </div>
      <p className="pt-2 font-semibold text-kiwi-elements-textPrimary text-base text-center">
        {product === 'product_user_applet' ? t('applet.scan') : t('help.wechatQrcode')}
      </p>
    </div>
  );
};

const HeaderDropDown = ({ username, loading }: HeaderDropDownProps) => {
  const { t } = useTranslation();
  const copyRef: any = useRef(null);
  const theme = useStore(themeStore);
  let domain = setCookitDomain()?.domain || '.example.com';

  const locales = import.meta.env.VITE_BASE_LOCALES;

  let phoneAndFeedback = [
    {
      icon: 'icon_phon_sm_light.png',
      darkIcon: 'icon_phon_sm_dark.png',
      url: '',
      key: 'phone',
      title: t('help.phone'),
    },
    {
      icon: 'icon_feedback_sm_light.png',
      darkIcon: 'icon_feedback_sm_dark.png',
      url: '',
      key: 'feedback',
      title: t('help.feedback'),
    },
  ];
  const packageMenu = {
    icon: 'icon_build_header_light.png',
    darkIcon: 'icon_build_header_dark.png',
    key: 'product_build',
    title: locales ? t('application.list.titleLocales') : t('application.list.title'),
  };
  let resourceAndContact = [
    {
      icon: 'icon_resource_light.png',
      darkIcon: 'icon_resource_dark.png',
      key: 'product_resource',
      title: t('settings.resource.title'),
    },
    {
      icon: 'icon_contact_header_light.png',
      darkIcon: 'icon_contact_header_dark.png',
      key: 'product_user_contact',
      title: t('help.contact'),
    },
  ];
  let applet = () => [
    {
      icon: 'icon_applet_sm_light.png',
      darkIcon: 'icon_applet_sm_dark.png',
      key: 'product_user_applet',
      title: t('applet.title'),
    },
  ];
  let enterprise = () => [
    {
      icon: 'icon_enterprise_entrance_light.png',
      darkIcon: 'icon_enterprise_entrance_dark.png',
      url: window.origin.includes('example.com')
        ? 'https://hub.example.com/enterprise/'
        : 'https://hub.example.com/enterprise/',
      key: 'product_user_enterprise',
      title: t('help.enterprise'),
    },
  ];

  const helpCenterData = () => {
    return [
      {
        icon: 'icon_user_sm_light.png',
        darkIcon: 'icon_user_sm_dark.png',
        url: '',
        key: 'product_user_center',
        title: t('help.usercenter'),
      },
      ...(locales ? [] : resourceAndContact),
      // {
      //   icon: 'icon_help_sm_light.png',
      //   darkIcon: 'icon_help_sm_dark.png',
      //   url: locales ? 'https://example.com/faqs/' : 'https://document.example.com/',
      //   key: 'product_user_help',
      //   title: t('help.help'),
      // },
      ...(locales ? [] : enterprise()),
      {
        icon: 'icon_site_sm_light.png',
        darkIcon: 'icon_site_sm_dark.png',
        url: locales
          ? window.origin
          : `https://${domain?.indexOf('example') > -1 ? 'lynx' + domain : domain.startsWith('.') ? domain.slice(1) : domain}/`,
        // url: window.origin,
        key: 'product_user_web',
        title: t('help.site'),
      },
      ...(locales ? [] : applet()),
    ];
  };

  const auth: any = useStore(authStore);
  const appTooltopVisible = useStore(generatorAppTooltipVisible);
  const appTooltopText = useStore(generatorAppTooltipText);
  const nums = useStore(generatorAppNoticeNums);
  const [open, setOpen] = useState(false);
  const [helpCenter, setHelpCenter] = useState(helpCenterData());

  const { member, memberText, memberTextInfo, buttonText, memberDesc, expiredTime } = usePermissions();

  const signOut = async () => {
    await userSignOut();
    Cookies.remove('auth.token', { ...setCookitDomain() });
    Cookies.remove('auth.refreshToken', { ...setCookitDomain() });
    Cookies.remove('Authorization', { ...setCookitDomain() });
    Cookies.remove('Refresh-Token', { ...setCookitDomain() });
    clearAuthInfo();
    (window as any)._USER_ID = 0;
    localStorage.removeItem('_USER_ID');
    localStorage.removeItem('taste_last_show_nums');
    localStorage.removeItem('taste_last_show_time');
    window.location.href = '/chat';
  };

  const getMerberText = () => {
    try {
      let helpCenterTemp = helpCenterData();
      if (locales) {
        if ([CODE_PLAN_ENTERPRISE].includes(member)) {
          helpCenterTemp.splice(1, 0, packageMenu);
        }
      } else {
        helpCenterTemp.splice(1, 0, packageMenu);
      }
      setHelpCenter(helpCenterTemp);
    } catch (error) {
      console.log(error);
    }
  };

  const dropdownItemClick = (item: any) => {
    if (item.key === 'product_user_center') {
      updateUserCenterOpen(true);
      updateUserCenterType('product_self');
    } else if (item.key === 'product_build') {
      updateGeneratorAppNoticeNums(0);
      setGeneratorAppListVisible(true);
    } else if (item.key === 'product_resource') {
      updateUserCenterOpen(true);
      updateUserCenterType('product_resource');
    } else {
      if (item.url) {
        window.open(item.url);
      }
    }
    if (item.key !== 'product_contact') {
      setOpen(false);
    }
  };

  const onOpenChange = (open: boolean) => {
    setOpen(open);
  };

  useEffect(() => {
    if (open) {
      (async () => {
        await fetchCurrentUserTokens();
        await fetchPermission();
      })();
    }
  }, [open]);

  useEffect(() => {
    if (auth && auth.userinfo) {
      getMerberText();
    }
  }, [auth]);

  const copyUserNo = async (text: string) => {
    if (!text) return toast.error(t('tips.copyText'));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      // 使用现代API
      navigator.clipboard
        .writeText(text)
        .then(() => toast.success(t('tips.copySuccess'), toastConfigNone))
        .catch((err) => toast.error(t('tips.copyFalied'), toastConfigNone));
    } else {
      try {
        if (copyRef.current) {
          // 回退到旧方法
          const textarea = document.createElement('textarea');
          textarea.value = text;
          // ✅ 避免闪动 + 屏幕外放置
          textarea.style.position = 'fixed';
          textarea.style.top = '-9999px';
          textarea.style.left = '-9999px';
          textarea.style.opacity = '0';

          copyRef.current.appendChild(textarea);
          textarea.focus(); // 添加这一行确保元素获得焦点
          textarea.select();
          document.execCommand('copy');

          toast.success(t('tips.copySuccess'), toastConfigNone);
          // ✅ 安全移除 textarea
          if (copyRef.current.contains(textarea)) {
            copyRef.current.removeChild(textarea);
          }
        }
      } catch (error) {
        console.log(error);
        toast.error(t('tips.copyFalied'), toastConfigNone);
      }
    }
  };

  useEffect(() => {
    if (!appTooltopVisible) return;

    const t1 = setTimeout(() => {
      setGeneratorAppTooltipVisible(false);
      const t2 = setTimeout(() => {
        updateGeneratorAppTooltipText(null);
        clearTimeout(t1);
        clearTimeout(t2);
      }, 250);
    }, 2500);

    return () => clearTimeout(t1);
  }, [appTooltopVisible]);

  const TooltipBuildContent = ({ text }: any) => {
    return <div className="">{text.text}</div>;
  };

  return (
    <DropdownMenu.Root onOpenChange={onOpenChange} open={open}>
      <Popover
        open={appTooltopVisible}
        content={<TooltipBuildContent text={appTooltopText} />}
        rootClassName={
          appTooltopText && appTooltopText.type === 'error' ? 'applicationPopoverError' : 'applicationPopover'
        }
      >
        <DropdownMenu.Trigger asChild className="bg-transparent focus:outline-none" id="product_user" data-track="true">
          <div className="w-8 h-8 cursor-pointer">
            <img src="/images/icon_normal_avatar.png" className="w-8 h-8 rounded-full" alt={username} />
          </div>
        </DropdownMenu.Trigger>
      </Popover>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          key={Math.random().toString()}
          className={classNames(
            theme === 'light' ? styles.shadowHelp : styles.shadowHelpDark,
            'w-[320px] max-w-[320px] cursor-pointer mt-1 rounded-2xl bg-kiwi-elements-help-bg mr-4 z-max overflow-hidden',
            'will-change-[opacity,transform] data-[side=bottom]:animate-slideUpAndFade data-[side=left]:animate-slideRightAndFade data-[side=right]:animate-slideLeftAndFade data-[side=top]:animate-slideDownAndFade',
          )}
          sideOffset={5}
        >
          <DropdownMenu.Item
            className={classNames(
              'min-w-[180px] px-[20px] pt-[20px] outlone-none foucse:outline-none hover:outline-none',
            )}
          >
            <div className="flex items-center gap-2">
              <div className="w-[40px] h-[40px] shrink-0">
                <img src="/images/icon_normal_avatar.png" className="w-[40px] h-[40px] rounded-full" alt={username} />
              </div>
              <div className="flex-1 overflow-hidden">
                <h2 className="text-kiwi-elements-textPrimary leading-[20px] text-lg font-bold truncate pt-1 flex items-center gap-2 truncate">
                  <div className="truncate">{username}</div>
                  {/* <div
                    className={classNames('py-0.5 px-3 rounded-3xl text-sm font-medium', {
                      'bg-[#E5F2FF] text-[#3E70A3]': CODE_PLAN_FREE === member,
                      'bg-[#FFEEC9] text-[#933800]': CODE_PLAN_FREE !== member,
                    })}
                  >
                    {memberText}
                  </div> */}
                </h2>
                <h6 className="mt-1 text-base text-[#808792] flex items-center gap-2">
                  <div className="align-middle">ID: {auth?.userinfo?.userNo}</div>
                  <div
                    className="i-ph:copy-thin text-lg cursor-pointer"
                    onClick={() => copyUserNo(auth?.userinfo?.userNo)}
                    ref={copyRef}
                  ></div>
                </h6>
              </div>
            </div>
          </DropdownMenu.Item>
          {/* <DropdownMenu.Separator className="h-px bg-kiwi-elements-borderHeader" /> */}
          <DropdownMenu.Item
            className={classNames('outlone-none foucse:outline-none hover:outline-none', 'p-[20px]')}
            onClick={() => {
              setOpen(false);
              updateUserCenterOpen(true);
              updateUserCenterType('product_token');
            }}
            id="product_user_token"
            data-track
          >
            <div
              className={classNames('p-[16px] rounded-[8px]', {
                'bg-[#EEF6FE] dark:bg-[#2F2F2F]': CODE_PLAN_FREE === member,
                'bg-[#fff0cf] dark:bg-[#2F2F2F]': CODE_PLAN_FREE !== member,
              })}
            >
              <div className={classNames('flex items-center justify-between')}>
                <div className={classNames('flex-1')}>
                  <div className={classNames('flex items-center')}>
                    <img
                      src={`/images/usercenter/${theme === 'light' ? (member === CODE_PLAN_FREE ? 'icon_free_light.png' : 'icon_member_light.png') : member === CODE_PLAN_FREE ? 'icon_free_dark.png' : 'icon_member_dark.png'}`}
                      alt={member}
                      className="w-[16px] h-[16px]"
                    />
                    <span
                      className={classNames('ml-[6px] text-[14px] leading-[20px]', {
                        'text-[#37699B] dark:text-[#fff]': CODE_PLAN_FREE === member,
                        'text-[#933800] dark:text-[#FFE09B]': CODE_PLAN_FREE !== member,
                      })}
                    >
                      {memberText}
                    </span>
                  </div>
                  <div
                    className={classNames('text-[12px] leading-[17px] mt-[6px]', {
                      'text-[#84919E] dark:text-[#959595]': CODE_PLAN_FREE === member,
                      'text-[#90736A] dark:text-[#959595]': CODE_PLAN_FREE !== member,
                    })}
                  >
                    {[CODE_PLAN_PERMIUM, CODE_PLAN_ENTERPRISE, CODE_PLAN_FREE].includes(member)
                      ? memberDesc
                      : t('settings.tokens.expiredTime', { times: expiredTime })}
                  </div>
                </div>
                <div className={classNames('shrink-0 w-[24px]')}>
                  <button
                    className={classNames('bg-transparent')}
                    id="user_dropdown_member"
                    onClick={async (e) => {
                      e.stopPropagation();
                      e.preventDefault();

                      if (locales) {
                      } else {
                        setRechargeTypeString('memberPro');
                      }

                      setOpen(false);
                      setRechargeVisible(true);
                      setRechargeTabValue('PLAN');
                    }}
                  >
                    <img
                      src={`/images/usercenter/${theme === 'light' ? 'icon_recharge_token_light' : 'icon_recharge_token_dark'}.png`}
                      alt={t('sign.recharge')}
                    />
                  </button>
                </div>
              </div>
              {/* tokens */}
              <div
                className={classNames(
                  'mt-[14px] p-[16px] rounded-[8px] box-border',
                  'bg-white dark:bg-transparent border border-white dark:border-[#555]',
                )}
              >
                <div className={classNames('flex items-center justify-between gap-3')}>
                  <div className="flex-1 truncate">
                    <div className="flex items-center gap-2">
                      <div className="text-[13px] leading-[18px] font-normal text-[#333] dark:text-[#b0b0b0]">
                        {t('help.tokens')}
                      </div>
                      <IconButton
                        title={t('help.questions')}
                        className="hover:bg-transparent enabled:hover:bg-transparent"
                      >
                        <div className="text-sm rounded-full">
                          <img src="/images/icon_help_question.png" alt="help" className="w-[14px] h-[14px]" />
                        </div>
                      </IconButton>
                    </div>
                    <div className="mt-[6px] text-[22px] leading-[26px] font-bold text-[#000] dark:text-[#fff] truncate animate-fade-in duration-100">
                      {auth?.userinfo && auth?.userinfo.tokens
                        ? formatterScaleInteger.format(auth?.userinfo?.tokens)
                        : 0}
                    </div>
                  </div>
                  <div className="flex shrink-0">
                    {/* 充值按钮 */}
                    <button
                      className={classNames(
                        'min-w-[68px] px-[6px] font-medium h-[32px] rounded-[8px] text-[13px] flex items-center justify-center font-medium',
                        {
                          'text-[#fff] bg-[#2663EB]': member === CODE_PLAN_FREE,
                          'text-[#933800] bg-[#FFE09B]': member !== CODE_PLAN_FREE,
                        },
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();

                        setOpen(false);
                        setRechargeTabValue('RECHARGE');
                        setRechargeVisible(true);
                      }}
                      id="product_userinfo_recharge"
                    >
                      {t('sign.recharge')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </DropdownMenu.Item>
          {helpCenter.map((item, index) => {
            const { key, icon, darkIcon, title } = item;

            if (['product_user_contact', 'product_user_applet'].includes(key)) {
              return (
                <Popover
                  key={index}
                  placement="left"
                  title={null}
                  content={<ContentNode product={key} />}
                  trigger={['hover']}
                  onOpenChange={(visible) => {
                    // @ts-ignore
                    visible && window?.tracker?.trackAction('click', { id: key, text: title });
                  }}
                >
                  <DropdownMenu.Item
                    onClick={() => dropdownItemClick(item)}
                    textValue={item.key}
                    className="px-[20px] py-3 focus:outline-none text-kiwi-elements-textSecondary hover:bg-kiwi-elements-lynx-backgroundDefaultActive rounded-md"
                    key={item.key}
                    id={item.key}
                    data-track
                  >
                    <div className="flex w-full items-center gap-2">
                      <div className="w-[20px] h-[20px]">
                        <img
                          src={theme === 'light' ? `/images/icons/${item.icon}` : `/images/icons/${item.darkIcon}`}
                          className="w-[20px] h-[20px]"
                          alt={t('sign.signOut')}
                        />
                      </div>
                      {item.title}
                    </div>
                  </DropdownMenu.Item>
                </Popover>
              );
            }

            return (
              <DropdownMenu.Item
                onClick={() => dropdownItemClick(item)}
                textValue={item.key}
                className="px-[20px] py-3 focus:outline-none text-kiwi-elements-textSecondary hover:bg-kiwi-elements-lynx-backgroundDefaultActive rounded-md"
                key={item.key}
                id={item.key}
                data-track
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-[20px] h-[20px]">
                      <img
                        src={theme === 'light' ? `/images/icons/${item.icon}` : `/images/icons/${item.darkIcon}`}
                        className="w-[20px] h-[20px]"
                        alt={t('sign.signOut')}
                      />
                    </div>
                    {item.title}
                  </div>
                  {item.key === 'product_build' && nums > 0 && (
                    <div className="flex items-center justify-end gap-2 ">
                      <div className="flex justify-center w-[16px] h-[16px] rounded-full bg-[#ff0202] text-sm text-white">
                        {nums}
                      </div>
                    </div>
                  )}
                </div>
              </DropdownMenu.Item>
            );
          })}
          <DropdownMenu.Separator className="h-px bg-kiwi-elements-borderHeader" />
          <DropdownMenu.Item
            onClick={signOut}
            textValue="signOut"
            className="px-[20px] py-3 focus:outline-none text-kiwi-elements-textSecondary hover:bg-kiwi-elements-lynx-backgroundDefaultActive rounded-md"
            id="product_logout"
          >
            <div className="flex w-full items-center gap-2">
              <div className="w-[20px] h-[20px]">
                <img
                  src={
                    theme === 'light' ? `/images/icons/icon_quit_sm_light.png` : `/images/icons/icon_quit_sm_dark.png`
                  }
                  className="w-[20px] h-[20px]"
                  alt={t('sign.signOut')}
                />
              </div>
              {t('sign.signOut')}
            </div>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};

export default HeaderDropDown;
