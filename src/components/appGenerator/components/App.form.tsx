import React, { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { useTranslation } from 'react-i18next';

import { FormItemField, FormItemFileField, FormItemSelectField, FormItemTextArea } from './FormItem';

import { workbenchStore } from '~/lib/stores/workbench';
import { classNames } from '~/utils/classNames';
import { themeStore } from '~/lib/stores/theme';
import { platformList } from '~/utils/attrs';
import { createGeneratorTask } from '~/http/api';
import { setGeneratorAppTooltipVisible, updateGeneratorAppTooltipText } from '~/lib/stores/auth';

interface AppFormProps {
  activeKey: string;
  onClose: () => void;
}

let ossURLPic = {
  ossURL:
    'https://source.example.com/application/8spevm1752938969844/2025/07/25/cc35d4b8e796c869289176c383aa3da3_ab813afa068f8.png',
  ossPath: 'application/8spevm1752938969844/2025/07/25/cc35d4b8e796c869289176c383aa3da3_ab813afa068f8.png',
  name: 'icon.png',
  size: 52933,
};

const versionReg = /^\d+\.\d+\.\d+([-+][a-zA-Z0-9.-]+)?$/;
const packageReg = /^[a-z]+(\.[a-z][a-z0-9_]*){1,}$/;

const AppForm = ({ activeKey, onClose }: AppFormProps) => {
  const { t } = useTranslation();
  const theme = useStore(themeStore);
  const siteUUID: any = useStore(workbenchStore.site_uuid);

  const permissionsList = [
    {
      label: t('application.buiid.camera'),
      value: 'camera',
    },
    {
      label: t('application.buiid.location'),
      value: 'location',
    },
    {
      label: t('application.buiid.microphone'),
      value: 'microphone',
    },
    {
      label: t('application.buiid.audioRecording'),
      value: 'audioRecording',
    },
    {
      label: t('application.buiid.photoLibrary'),
      value: 'photoLibrary',
    },
    {
      label: t('application.buiid.contacts'),
      value: 'contacts',
    },
  ];

  const [loading, setLoading] = useState(false);

  const [authorName, setAuthorName] = useState(''); // 	公司名称
  const [authorNameText, setAuthorNameText] = useState(''); // 	公司名称
  const [description, setDescription] = useState(''); // 软件描述
  const [descriptionText, setDescriptionText] = useState(''); // 软件描述
  const [srcIconOssUrl, setSrcIconOssUrl] = useState<any>(''); // 图标（1024*1024）
  const [srcIconOssUrlText, setSrcIconOssUrlText] = useState(''); // 图标（1024*1024）
  const [appName, setAppName] = useState(''); // 软件名称
  const [appNameText, setAppNameText] = useState(''); // 软件名称
  const [packageName, setPackageName] = useState(''); // 包名
  const [packageNameText, setPackageNameText] = useState(''); // 包名
  const [appVersion, setAppVersion] = useState(''); // 版本
  const [appVersionText, setAppVersionText] = useState(''); // 版本
  const [teamId, setTeamId] = useState(''); // 开发者团队 ID
  const [teamIdText, setTeamIdText] = useState(''); // 开发者团队 ID
  const [p12Password, setP12Password] = useState(''); // p12密码
  const [p12PasswordText, setP12PasswordText] = useState(''); // p12密码
  const [p12FileOssUrl, setP12FileOssUrl] = useState<any>(''); // p12文件
  const [p12FileOssUrlText, setP12FileOssUrlText] = useState(''); // p12文件
  const [mobileProvisionFileOssUrl, setMobileProvisionFileOssUrl] = useState<any>(''); // 发布配置文件
  const [mobileProvisionFileOssUrlText, setMobileProvisionFileOssUrlText] = useState(''); // 发布配置文件
  const [permissions, setPermissions] = useState([]); // 发布配置文件
  const [permissionsText, setPermissionsText] = useState(''); // 发布配置文件

  const resetInit = () => {
    setAuthorName('');
    setAuthorNameText('');
    setDescription('');
    setDescriptionText('');
    setSrcIconOssUrl('');
    setSrcIconOssUrlText('');
    setAppName('');
    setAppNameText('');
    setPackageName('');
    setPackageNameText('');
    setAppVersion('');
    setAppVersionText('');
    setTeamId('');
    setTeamIdText('');
    setP12Password('');
    setP12PasswordText('');
    setP12FileOssUrl('');
    setP12FileOssUrlText('');
    setMobileProvisionFileOssUrl('');
    setMobileProvisionFileOssUrlText('');
    setPermissions([]);
    setPermissionsText('');
  };

  const clearErrorText = () => {
    setAuthorNameText('');
    setDescriptionText('');
    setSrcIconOssUrlText('');
    setAppNameText('');
    setPackageNameText('');
    setAppVersionText('');
    setTeamIdText('');
    setP12PasswordText('');
    setP12FileOssUrlText('');
    setMobileProvisionFileOssUrlText('');
    setPermissions([]);
    setPermissionsText('');
  };

  const submitBuild = async () => {
    if (!siteUUID) return;
    const platform = platformList.find((item) => item.value === activeKey);
    if (!platform) return;

    clearErrorText();

    let start = false;

    if (!authorName) {
      start = true;
      setAuthorNameText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldCompany') }));
    }

    if (!description) {
      start = true;
      setDescriptionText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldDescription') }));
    }

    if (!srcIconOssUrl) {
      start = true;
      setSrcIconOssUrlText(t('application.buiid.fieldIcon'));
    }

    if (!appName) {
      start = true;
      setAppNameText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldAppNmae') }));
    }

    if (!appVersion) {
      start = true;
      setAppVersionText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldVersion') }));
    } else if (!versionReg.test(appVersion)) {
      start = true;
      setAppVersionText(t('application.buiid.fieldVersionRule'));
    }

    if (activeKey === 'ios') {
      if (!teamId) {
        start = true;
        setTeamIdText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldTeamId') }));
      }

      if (!p12Password) {
        start = true;
        setP12PasswordText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldIOSPwd') }));
      } else if (p12Password.length < 6 || p12Password.length > 20) {
        start = true;
        setP12PasswordText(t('application.buiid.fieldIOSPwdLength'));
      }

      if (!p12FileOssUrl) {
        start = true;
        setP12FileOssUrlText(t('application.buiid.pressUpload', { filed: t('application.buiid.fieldIOSCertificate') }));
      }

      if (!mobileProvisionFileOssUrl) {
        start = true;
        setMobileProvisionFileOssUrlText(
          t('application.buiid.pressUpload', { filed: t('application.buiid.fieldIOSDescription') }),
        );
      }

      if (!packageName) {
        start = true;
        setPackageNameText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldBundeleId') }));
      } else if (!packageReg.test(packageName)) {
        start = true;
        setPackageNameText(t('application.buiid.fieldBundeleIdRule'));
      }
    } else {
      if (!packageName) {
        start = true;
        setPackageNameText(t('application.buiid.pressenter', { filed: t('application.buiid.fieldPackageName') }));
      } else if (!packageReg.test(packageName)) {
        start = true;
        setPackageNameText(t('application.buiid.fieldPackageNameRule'));
      }
    }

    if (!start) {
      let obj: any = {
        uuid: siteUUID,
        platform: platform?.key,
        authorName,
        description,
        srcIconOssUrl: srcIconOssUrl?.ossPath,
        appName,
        packageName,
        appVersion,
      };
      if (activeKey === 'ios') {
        obj = {
          ...obj,
          teamId,
          p12Password,
          p12FileOssUrl: p12FileOssUrl?.ossPath,
          mobileProvisionFileOssUrl: mobileProvisionFileOssUrl?.ossPath,
        };
      }

      if (['ios', 'android'].includes(activeKey)) {
        for (const permission of permissions) {
          obj[permission] = true;
        }
      }

      try {
        setLoading(true);
        const result: any = await createGeneratorTask(obj);
        if (result.code === 200) {
          setLoading(false);
          resetInit();
          onClose();
          updateGeneratorAppTooltipText({ type: 'info', text: t('application.tooltip') });
          setGeneratorAppTooltipVisible(true);
        }
      } catch (error) {
        console.log(error);
      } finally {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    clearErrorText();
  }, [activeKey]);

  return (
    <form
      onSubmit={(e) => e.preventDefault()}
      autoComplete="off"
      className="flex-1 overflow-hidden p-6 pr-3 box-border flex flex-col min-h-[600px] max-h-[600px]"
    >
      <div className="flex-1 overflow-y-auto mb-3 pr-3">
        {/* 公司名称 */}
        <FormItemField
          name={'authorName'}
          value={authorName}
          label={t('application.buiid.fieldCompany')}
          placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldCompany') })}
          changeValue={setAuthorName}
          errorText={authorNameText}
          maxLength={30}
          showCount={true}
          required={true}
        />
        {/* 描述 */}
        <FormItemTextArea
          name="description"
          value={description}
          changeValue={setDescription}
          errorText={descriptionText}
          label={t('application.buiid.fieldDescription')}
          placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldDescription') })}
          maxLength={150}
          showCount={true}
          required={true}
        />

        {/* 上传图标 */}
        <FormItemFileField
          name="srcIconOssUrl"
          value={srcIconOssUrl}
          fileType="image"
          changeValue={setSrcIconOssUrl}
          errorText={srcIconOssUrlText}
          label={t('application.buiid.fieldIcon')}
          placeholder={t('application.buiid.fieldIcon')}
          suffix={['png']}
          specificationText={'1024*1024 （PNG）'}
          required={true}
        />

        {activeKey !== 'ios' && (
          <>
            {/* 应用名称 */}
            <FormItemField
              name="appName"
              value={appName}
              changeValue={setAppName}
              errorText={appNameText}
              label={t('application.buiid.fieldAppNmae')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldAppNmae') })}
              maxLength={30}
              showCount={true}
              required={true}
            />

            {/* 包名 */}
            <FormItemField
              name="packageName"
              value={packageName}
              changeValue={setPackageName}
              errorText={packageNameText}
              label={t('application.buiid.fieldPackageName')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldPackageNameExample') })}
              maxLength={30}
              showCount={true}
              required={true}
            />

            {/* 版本号 */}
            <FormItemField
              name="appVersion"
              value={appVersion}
              changeValue={setAppVersion}
              errorText={appVersionText}
              label={t('application.buiid.fieldVersion')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldVersionExample') })}
              maxLength={20}
              showCount={true}
              required={true}
            />
          </>
        )}

        {activeKey === 'ios' && (
          <>
            {/* 应用名称 */}
            <FormItemField
              name="appName"
              value={appName}
              changeValue={setAppName}
              errorText={appNameText}
              label={t('application.buiid.fieldAppNmaeIOS')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldAppNmaeIOS') })}
              maxLength={30}
              showCount={true}
              required={true}
            />

            {/* 版本号 */}
            <FormItemField
              name="appVersion"
              value={appVersion}
              changeValue={setAppVersion}
              errorText={appVersionText}
              label={t('application.buiid.fieldVersion')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldVersionExample') })}
              maxLength={20}
              showCount={true}
              required={true}
            />

            {/* 包名 */}
            <FormItemField
              name="packageName"
              value={packageName}
              changeValue={setPackageName}
              errorText={packageNameText}
              tooltip={t('application.tooltipMap.bundleId')}
              label={t('application.buiid.fieldBundeleId')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldBundeleIdExample') })}
              maxLength={30}
              showCount={true}
              required={true}
            />

            {/* teamId */}
            <FormItemField
              name="teamId"
              value={teamId}
              changeValue={setTeamId}
              tooltip={t('application.tooltipMap.fieldTeamId')}
              membership={t('application.tooltipMap.membership')}
              windowURL={'https://developer.apple.com/account'}
              errorText={teamIdText}
              label={t('application.buiid.fieldTeamId')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldTeamId') })}
              maxLength={50}
              showCount={true}
              required={true}
            />

            {/* 上传ios证书 */}
            <FormItemFileField
              name="p12FileOssUrl"
              value={p12FileOssUrl}
              fileType="file"
              suffix={['p12']}
              changeValue={setP12FileOssUrl}
              tooltip={t('application.tooltipMap.certificate')}
              errorText={p12FileOssUrlText}
              label={t('application.buiid.fieldIOSCertificate')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldIOSCertificate') })}
              specificationText={t('application.buiid.certificateFile')}
              required={true}
            />

            {/* 证书密码 */}
            <FormItemField
              name="p12Password"
              type="password"
              value={p12Password}
              changeValue={setP12Password}
              tooltip={t('application.tooltipMap.certificatePwd')}
              errorText={p12PasswordText}
              label={t('application.buiid.fieldIOSPwd')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldIOSPwd') })}
              required={true}
            />

            {/* 上传说明文件 */}
            <FormItemFileField
              name="mobileProvisionFileOssUrl"
              value={mobileProvisionFileOssUrl}
              fileType="file"
              suffix={['mobileprovision']}
              tooltip={t('application.tooltipMap.descriptionFile')}
              windowURL={'https://developer.apple.com/account/resources/profiles/list'}
              changeValue={setMobileProvisionFileOssUrl}
              errorText={mobileProvisionFileOssUrlText}
              label={t('application.buiid.fieldIOSDescription')}
              placeholder={t('application.buiid.pressenter', { filed: t('application.buiid.fieldIOSDescription') })}
              specificationText={t('application.buiid.descriptionFile')}
              required={true}
            />
          </>
        )}

        {/* ios android 权限设置 */}
        {/* {['ios', 'android'].includes(activeKey) && (
          <>
            <FormItemSelectField
              options={permissionsList}
              name="permissions"
              value={permissions}
              tooltip={t('application.tooltipMap.permissionTooltip')}
              changeValue={setPermissions}
              errorText={permissionsText}
              label={t('application.buiid.permissions')}
            />
          </>
        )} */}
      </div>
      {/* 按钮组 */}
      <div className="shrink-0 flex justify-between items-end">
        <div className="flex items-center">
          <img
            src={theme === 'light' ? '/images/icons/icon_build-light.png' : '/images/icons/icon_build-dark.png'}
            className="w-[14px] h-[14px] mr-1"
            alt={t('application.fieldTooltip')}
          />
          <span className="text-[13px] text-[#888]">{t('application.fieldTooltip')}</span>
        </div>
        <div className="flex justify-end gap-3">
          <button
            onClick={() => {
              resetInit();
              onClose();
            }}
            className={classNames(
              'px-8 py-2 rounded-lg bg-kiwi-elements-application-cancel enabled:hover:bg-kiwi-elements-lynx-backgroundDefaultActive border border-kiwi-elements-application-cancelBorder text-kiwi-elements-textPrimary dark:text-kiwi-elements-button-solid-text transition-colors transition-all flex items-center gap-2 ',
              {
                'cursor-not-allowed opacity-60': loading,
              },
            )}
            disabled={loading}
          >
            <span>{t('buttons.cancel')}</span>
          </button>
          <button
            className={classNames(
              'flex items-center justify-center px-6 py-2 rounded-lg text-kiwi-elements-button-solid-text transition-colors transition-all flex items-center gap-2 bg-kiwi-elements-lynx-backgroundPrimary   enabled:hover:bg-kiwi-elements-lynx-backgroundPrimaryActive',
              {
                'cursor-not-allowed opacity-60': loading,
              },
            )}
            type="submit"
            disabled={loading}
            onClick={submitBuild}
          >
            {loading && (
              <div className="i-ph:arrow-clockwise w-4 h-4 animate-spin">
                <div className="i-ph:arrow-counter-clockwise-light"></div>
              </div>
            )}
            <span>{t('application.build')}</span>
          </button>
        </div>
      </div>
    </form>
  );
};

export default AppForm;
