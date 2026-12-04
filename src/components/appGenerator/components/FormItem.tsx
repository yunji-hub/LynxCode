import React, { useState } from 'react';
import { useStore } from '@nanostores/react';
import WithTooltip from '~/components/ui/Tooltip';
import { useTranslation } from 'react-i18next';
import { getOSSSetting } from '~/http/user';
import { toast } from 'react-toastify';
import OSS from 'ali-oss';

import { themeStore } from '~/lib/stores/theme';
import { classNames } from '~/utils/classNames';
import { Popover } from 'antd';
import { authStore } from '~/lib/stores/auth';
import { toastConfigNone } from '~/utils/toast.config';
import { workbenchStore } from '~/lib/stores/workbench';
import dayjs from 'dayjs';
import { md5 } from 'js-md5';

interface FormItemFieldProps {
  name: string;
  type?: string;
  value: string | Record<string, any>;
  label: string;
  placeholder: string;
  fileType?: string;
  errorText: string;
  suffix?: string[];
  specificationText?: string;
  tooltip?: string;
  windowURL?: string;
  membership?: string;
  maxLength?: number;
  showCount?: boolean;
  required?: boolean;
  changeValue: (value: string | any) => void;
}

interface FormItemSelectFieldProps {
  name: string;
  options: any[];
  value: string | Record<string, any>;
  label: string;
  errorText: string;
  tooltip?: string;
  required?: boolean;
  changeValue: (value: string | any) => void;
}

const TootipReactNode = ({ tooltip, membership, windowURL }: any) => {
  return (
    <div className="max-w-[180px] whietespace-pre-wrap word-break break-all text-kiwi-elements-background-depth-7">
      {tooltip}
      {windowURL && (
        <>
          ({membership}
          <a href={windowURL} target="_blank" className="text-[#2563eb] hover:text-[#2563eb]">
            {windowURL}
          </a>
          )
        </>
      )}
    </div>
  );
};

export const FormItemField = ({
  name,
  value,
  type,
  label,
  placeholder,
  changeValue,
  errorText,
  tooltip,
  membership = '',
  windowURL = '',
  maxLength,
  required = false,
  showCount = false,
}: FormItemFieldProps) => {
  const { t } = useTranslation();
  const [foucused, setFoucused] = useState(false);

  return (
    <div
      className={classNames('flex gap-4', errorText ? 'mb-[10px]' : 'mb-[28px]')}
      style={{ alignItems: 'first baseline' }}
    >
      <div className="w-2/12 flex items-center">
        <span className="text-red text-sm mr-1">{required ? '*' : ' '}</span>
        <label htmlFor={name} className="text-base text-kiwi-elements-textPrimary">
          {label}
        </label>

        {tooltip && (
          <Popover
            mouseLeaveDelay={0.4}
            rootClassName={classNames('PopoverRootClass')}
            content={<TootipReactNode tooltip={tooltip} membership={membership} windowURL={windowURL} />}
          >
            <div className="i-ph:question-thin w-5 h-5 ml-2 cursor-pointer text-kiwi-elements-application-extraText"></div>
          </Popover>
        )}
      </div>
      <div className="flex-1">
        <div>
          <div
            className={classNames(
              'rounded-md px-4 py-1.5 h-[40px] box-border w-7/12 bg-transparent inline-flex items-center justify-between',
              'border focus:border-kiwi-elements-application-fieldBorderActive',
              {
                'border-kiwi-elements-application-fieldBorderActive': foucused,
                'border-kiwi-elements-application-fieldBorder': !foucused,
              },
            )}
          >
            <input
              className="text-kiwi-elements-textPrimary bg-transparent flex-1 h-full outline-none foucus:outline-none focus-visible:outline-none "
              type={type ? type : 'text'}
              id={name}
              name={name}
              value={value as any}
              onFocus={() => setFoucused(true)}
              onBlur={() => setFoucused(false)}
              onChange={(e) => changeValue(e.target.value)}
              placeholder={placeholder}
              maxLength={maxLength}
              autoComplete="off"
            />
            {showCount && (
              <div className="shrink-0 text-sm text-kiwi-elements-application-extraText">
                {value.length} / {maxLength}
              </div>
            )}
          </div>
        </div>
        {errorText && <div className="text-[#ff1100] text-sm h-[18px] py-0.5 box-border">{errorText}</div>}
      </div>
    </div>
  );
};

export const FormItemTextArea = ({
  name,
  value,
  label,
  placeholder,
  changeValue,
  errorText,
  tooltip,
  membership = '',
  windowURL = '',
  maxLength,
  required = false,
  showCount = false,
}: FormItemFieldProps) => {
  const { t } = useTranslation();
  const [foucused, setFoucused] = useState(false);

  return (
    <div className={classNames('flex gap-4', errorText ? 'mb-[10px]' : 'mb-[28px]')} style={{ alignItems: 'start' }}>
      <div className="w-2/12 flex items-center">
        <span className="text-red text-sm mr-1">{required ? '*' : ' '}</span>
        <label htmlFor={name} className="text-base text-kiwi-elements-textPrimary">
          {label}
        </label>
        {tooltip && (
          <Popover
            mouseLeaveDelay={0.4}
            rootClassName={classNames('PopoverRootClass')}
            content={<TootipReactNode tooltip={tooltip} membership={membership} windowURL={windowURL} />}
          >
            <div className="i-ph:question-thin w-5 h-5 ml-2 cursor-pointer text-kiwi-elements-application-extraText"></div>
          </Popover>
        )}
      </div>
      <div className="flex-1">
        <div>
          <div
            className={classNames(
              'rounded-md px-4 py-1.5 min-h-[40px] box-border w-full bg-transparent inline-flex items-center justify-between relative',
              'border focus:border-kiwi-elements-application-fieldBorderActive',
              {
                'border-kiwi-elements-application-fieldBorderActive': foucused,
                'border-kiwi-elements-application-fieldBorder': !foucused,
              },
            )}
          >
            <textarea
              cols={3}
              rows={3}
              className={classNames(
                'bg-transparent resize-none w-full',
                'text-kiwi-elements-textPrimary foucus:outline-none focus-visible:outline-none',
              )}
              id={name}
              name={name}
              value={value as any}
              onFocus={() => setFoucused(true)}
              onBlur={() => setFoucused(false)}
              onChange={(e) => changeValue(e.target.value)}
              placeholder={placeholder}
              maxLength={maxLength}
              autoComplete="off"
            />
            {showCount && (
              <div className="shrink-0 text-sm text-kiwi-elements-application-extraText absolute right-2 bottom-[-28px]">
                {value.length} / {maxLength}
              </div>
            )}
          </div>
        </div>
        {errorText && <div className="text-[#ff1100] text-sm h-[18px] py-0.5 box-border">{errorText}</div>}
      </div>
    </div>
  );
};

export const FormItemSelectField = ({
  name,
  value,
  options,
  label,
  changeValue,
  errorText,
  tooltip,
  required = false,
}: FormItemSelectFieldProps) => {
  const { t } = useTranslation();
  const handleToggle = (optionValue: string | number) => {
    const newValue = value.includes(optionValue)
      ? value.filter((v: any) => v !== optionValue)
      : [...value, optionValue];
    changeValue?.(newValue);
  };

  return (
    <div className={classNames('flex gap-4', errorText ? 'mb-[10px]' : 'mb-[28px]')} style={{ alignItems: 'start' }}>
      <div className="w-2/12 flex items-center">
        <span className="text-red text-sm mr-1">{required ? '*' : ' '}</span>
        <label htmlFor={name} className="text-base text-kiwi-elements-textPrimary">
          {label}
        </label>
        {tooltip && (
          <Popover
            mouseLeaveDelay={0.4}
            rootClassName={classNames('PopoverRootClass')}
            content={<TootipReactNode tooltip={tooltip} />}
          >
            <div className="i-ph:question-thin w-5 h-5 ml-2 cursor-pointer text-kiwi-elements-application-extraText"></div>
          </Popover>
        )}
      </div>
      <div className="flex-1">
        <div>
          <div className="grid grid-cols-3 md:grid-cols-4">
            {options &&
              options.map((option: any, index: number) => {
                const isChecked = value.includes(option.value);
                const checkboxId = `${name}-${index}`;

                return (
                  <label key={index} htmlFor={checkboxId} className="flex items-center gap-2 cursor-pointer mb-2">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      value={option.value}
                      checked={isChecked}
                      onChange={() => handleToggle(option.value)}
                      className="hidden"
                    />
                    <div
                      className={classNames(
                        'w-18px h-18px',
                        isChecked
                          ? 'i-ph:check-square-fill text-[#2563eb] dark:text-white'
                          : 'i-ph:square-thin text-[#757575] dark:text-white',
                      )}
                    />
                    <span className="text-base text-[#757575] dark:text-white">{option.label}</span>
                  </label>
                );
              })}
          </div>
        </div>
        {errorText && <div className="text-[#ff1100] text-sm h-[18px] py-0.5 box-border">{errorText}</div>}
      </div>
    </div>
  );
};

export const FormItemFileField = ({
  name,
  value,
  label,
  fileType = 'image',
  placeholder,
  suffix,
  changeValue,
  errorText,
  tooltip,
  membership,
  windowURL,
  required = false,
  specificationText = '',
}: FormItemFieldProps) => {
  const { t } = useTranslation();
  const theme = useStore(themeStore);
  const auth = useStore(authStore);
  const siteUUID = useStore(workbenchStore.site_uuid);
  const [uploadLoading, setUploadLoading] = useState(false);

  const getOssStoreAuth = async () => {
    if (!auth.token) return;

    const res: any = await getOSSSetting();

    if (res.code === 200) {
      const store = new OSS({
        region: res.data.region,
        accessKeyId: res.data.accessKeyId,
        accessKeySecret: res.data.accessKeySecret,
        bucket: res.data.bucket,
        stsToken: res.data.securityToken,
        refreshSTSToken: async () => {
          const info: any = await getOSSSetting();
          return {
            accessKeyId: info.data.accessKeyId,
            accessKeySecret: info.data.accessKeySecret,
            stsToken: info.data.securityToken,
          };
        },
        refreshSTSTokenInterval: 600000,
        timeout: 1000 * 600,
      });
      return store;
    } else {
      toast.error(res.message, toastConfigNone);
      return null;
    }
  };

  const uploadFile = async (file: File) => {
    let filename = `application/${siteUUID}/${dayjs().format('YYYY/MM/DD')}/${md5(file.name)}_${Math.random().toString(16).substring(2)}.${suffix}`;
    const OSSStore = await getOssStoreAuth();
    if (OSSStore) {
      try {
        let result = await OSSStore.put(filename, file);
        if (result.res.status === 200) {
          let path = `${import.meta.env.VITE_BASE_OSS_PREFFIX}/${filename}`;
          changeValue({
            ossPath: filename,
            ossURL: path,
            name: file.name,
            size: file.size,
          });
        } else {
          toast.error('上传失败', toastConfigNone);
          return;
        }
      } catch (error) {
        return;
      } finally {
        setUploadLoading(false);
      }
    }
  };

  const handleFileUpload = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (uploadLoading) return false;

    const input: any = document.createElement('input');
    input.type = 'file';
    const accept = suffix?.map((item) => `.${item}`).join(',');
    input.accept = accept;

    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        let suffixName = file.name.split('.').pop();
        if (!suffix?.includes(suffixName.toLocaleLowerCase())) {
          toast.error(t('application.buiid.fileSuffix', { suffix: accept }), toastConfigNone);
          return;
        }

        let shouldUpload = true;
        if (name === 'srcIconOssUrl') {
          const reader = new FileReader();
          reader.onload = (e) => {
            const base64Image = e.target?.result as string;

            // 创建图片对象获取尺寸
            const img = new Image();
            img.onload = function () {
              const width = img.width;
              const height = img.height;

              if (width !== 1024 && height !== 1024) {
                toast.error(t('application.buiid.fileIconSacle'), toastConfigNone);
                shouldUpload = false;
                return;
              } else {
                uploadFile(file);
              }
            };
            img.src = e.target?.result as string;
          };
          reader.readAsDataURL(file);
          return;
        }

        if (!shouldUpload) return;
        uploadFile(file);
      }
    };

    input.click();
  };

  return (
    <div
      className={classNames('flex gap-4', errorText ? 'mb-[10px]' : 'mb-[28px]')}
      style={{ alignItems: fileType === 'image' ? 'start' : 'center' }}
    >
      <div className="w-2/12 flex items-center">
        <span className="text-red text-sm mr-1">{required ? '*' : ' '}</span>
        <label htmlFor={name} className="text-base text-kiwi-elements-textPrimary">
          {label}
        </label>
        {tooltip && (
          <Popover
            mouseLeaveDelay={0.4}
            rootClassName={classNames('PopoverRootClass')}
            content={<TootipReactNode tooltip={tooltip} membership={membership} windowURL={windowURL} />}
          >
            <div className="i-ph:question-thin w-5 h-5 ml-2 cursor-pointer text-kiwi-elements-application-extraText"></div>
          </Popover>
        )}
      </div>
      <div className="flex-1">
        <div
          className={classNames('flex gap-3', {
            'items-end': fileType === 'image',
            'items-center': fileType !== 'image',
          })}
        >
          {fileType === 'image' && (
            <div
              className={classNames(
                'box-border rounded-md flex items-center justify-center w-[88px] h-[88px] cursor-pointer relative',
                {
                  realtive: !!value,
                  'border border-kiwi-elements-application-upload border-dashed': !value,
                },
              )}
              onClick={handleFileUpload}
            >
              {uploadLoading ? (
                <div className="flex justify-center items-center text-2xl h-full">
                  <div className="i-ph:arrow-clockwise w-6 h-6 text-kiwi-elements-textPrimary animate-spin">
                    <div className="i-ph:arrow-counter-clockwise-light"></div>
                  </div>
                </div>
              ) : (
                <>
                  {value ? (
                    <>
                      <img src={value.ossURL} className="w-full h-auto rounded-md" />
                      <div
                        className="absolute right-0 top-0 z-auto cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          changeValue('');
                        }}
                      >
                        <img src="/images/icons/icon_field_closed.png" className="w-5.5 h-5.5" alt="closed" />
                      </div>
                    </>
                  ) : (
                    <img
                      src={
                        theme === 'light'
                          ? '/images/icons/icon_field_upload_light.png'
                          : '/images/icons/icon_field_upload_dark.png'
                      }
                      className="w-12 h-auto"
                    />
                  )}
                </>
              )}
            </div>
          )}

          {fileType === 'file' && (
            <>
              {value && (
                <div
                  className={classNames(
                    'box-border rounded-md flex items-center justify-center h-[40px] cursor-pointer gap-2 box-border rounded-md nter h-[40px] px-2',
                    'border border-kiwi-elements-application-fileBorder bg-kiwi-elements-application-fileBg',
                  )}
                >
                  <div className="max-w-24 text-[#333] dark:text-[#fff] text-base truncate">{value?.name}</div>
                  <div
                    className="i-ph:x-thin w-6 h-6 text-[#a7a7a7] cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      changeValue('');
                    }}
                  ></div>
                </div>
              )}

              <div
                className="border border-kiwi-elements-application-selectBorder bg-kiwi-elements-application-selectBg h-[40px] flex justify-center items-center gap-2 rounded-md px-6 cursor-pointer"
                onClick={handleFileUpload}
              >
                <img
                  src={
                    theme === 'light'
                      ? '/images/icons/icon_field_upload_sm_light.png'
                      : '/images/icons/icon_field_upload_sm_dark.png'
                  }
                  className="w-5 h-auto"
                />
                <span className="text-kiwi-elements-application-selectText text-base">
                  {t('application.buiid.selectFile')}
                </span>
              </div>
            </>
          )}

          <div className="text-[13px] text-kiwi-elements-application-extraText">
            {t('application.specifications')}: {specificationText}
          </div>
        </div>
        {errorText && <div className="text-[#ff1100] text-sm h-[18px] py-0.5 box-border">{errorText}</div>}
      </div>
    </div>
  );
};
