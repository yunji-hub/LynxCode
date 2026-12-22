import { useEffect, useMemo, useState } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { useStore } from '@nanostores/react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { IconButton } from '~/components/ui/IconButton';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { isElectron, electronAPI } from '~/lib/electronBridge';
import { uniqueModels, getCatalogErrors } from '~/utils/modelCatalog';
import { PROVIDER_LIST, getModelList } from '~/utils/constants';
import type { ModelInfo } from '~/utils/types';
import type { ProviderInfo } from '~/types/model';
import type { IProviderSetting } from '~/types/model';
import { toastConfigNone } from '~/utils/toast.config';
import {
  llmConfigStore,
  setLlmProvider,
  setLlmModel,
  getApiKeys,
  setApiKey,
  getProviderSettings,
} from '~/lib/stores/llmConfig';
import { useSettings } from '~/lib/hooks/useSettings';
import { getWorkspaceDir, setWorkspaceDir } from '~/lib/stores/workspaceDir';

/** 支持自定义接口地址的服务商（与设置中心保持一致） */
const URL_CONFIGURABLE_PROVIDERS = ['Ollama', 'LMStudio', 'OpenAILike'];

type TabKey = 'provider' | 'workspace';

/**
 * 右上角「设置」图标 + 弹窗。
 * 分区块展示模型服务商配置与本地工作目录（Electron）。
 */
export function ModelSettingsButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabKey>('provider');

  // 工作目录：主存储为 IndexedDB（settings 仓库 key `workspace-dir`）
  const [workingDir, setWorkingDir] = useState(() => getWorkspaceDir());
  const [defaultDir, setDefaultDir] = useState('');
  const [selecting, setSelecting] = useState(false);

  const config = useStore(llmConfigStore);

  // 与设置中心共用同一份服务商配置（IndexedDB `llm-providers`）
  const { providers: sharedProviders, updateProviderSettings } = useSettings();

  // 服务商列表（含启用状态、接口地址），由 IndexedDB 派生
  const [providerSettings, setLocalProviderSettings] = useState<Record<string, IProviderSetting>>(() =>
    getProviderSettings(),
  );
  const [apiKeys, setLocalApiKeys] = useState<Record<string, string>>(() => getApiKeys());
  const [modelList, setModelList] = useState<ModelInfo[]>(() => uniqueModels(PROVIDER_LIST.flatMap((p) => p.staticModels)));
  const [modelsLoading, setModelsLoading] = useState(false);
  const [catalogErrors, setCatalogErrors] = useState<Record<string,string>>({});
  const [refreshModels, setRefreshModels] = useState(0);

  const providerList = useMemo<ProviderInfo[]>(() => [...PROVIDER_LIST].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })), []);

  const currentProvider = providerList.find((p) => p.name === config.provider) || providerList[0];

  /* -------------------- 弹窗打开时的初始化 -------------------- */
  useEffect(() => {
    if (!open) {
      return;
    }

    setLocalProviderSettings(getProviderSettings());
    setLocalApiKeys(getApiKeys());

    if (isElectron) {
      electronAPI
        ?.getWorkingDir()
        .then((dir) => {
          setDefaultDir(dir);

          // IndexedDB 中尚未保存过工作目录时，沿用主进程的目录并落库，保证两边一致
          if (!getWorkspaceDir() && dir) {
            setWorkspaceDir(dir);
          }

          setWorkingDir(getWorkspaceDir() || dir);
        })
        .catch(() => {});
    } else {
      setWorkingDir(getWorkspaceDir());
    }
  }, [open]);

  /* -------------------- 设置中心修改后 → 同步到当前弹窗 -------------------- */
  useEffect(() => {
    if (!open) {
      return;
    }

    setLocalProviderSettings(getProviderSettings());
  }, [open, sharedProviders]);

  /* -------------------- 动态模型列表 -------------------- */
  useEffect(() => {
    if (!open) {
      return;
    }

    let mounted = true;
    setModelsLoading(true);

    getModelList(apiKeys, providerSettings)
      .then((list) => {
        if (mounted) {
          setModelList(list);
          setCatalogErrors(getCatalogErrors());
        }
      })
      .catch(() => {
        if (mounted) {
          setModelList([]);
        }
      })
      .finally(() => {
        if (mounted) setModelsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [open, apiKeys, providerSettings, refreshModels]);

  const modelsOfProvider = useMemo(
    () => modelList.filter((m) => m.provider === currentProvider?.name && m.name),
    [modelList, currentProvider],
  );

  /* -------------------- 交互 -------------------- */
  const changeBaseUrl = (name: string, baseUrl: string) => {
    // 统一走 useSettings，内部写入 IndexedDB 并同步 providersStore（设置中心实时可见）
    updateProviderSettings(name, { baseUrl });
    setLocalProviderSettings(getProviderSettings());
  };

  const saveApiKey = (name: string, key: string) => {
    setApiKey(name, key.trim());
    setLocalApiKeys(getApiKeys());
    toast.success(t('settings.modelDialog.apiKeySaved'), toastConfigNone);
  };

  const selectDirectory = async () => {
    setSelecting(true);

    const dir = await electronAPI?.selectDirectory();
    setSelecting(false);

    if (dir) {
      // 写入 IndexedDB（主存储）+ localStorage 副本，并同步给 Electron 主进程
      setWorkspaceDir(dir);
      setWorkingDir(dir);
    }
  };

  const copyWorkingDir = async () => {
    try {
      await navigator.clipboard.writeText(workingDir || defaultDir);
      toast.success(t('settings.modelDialog.copied'), toastConfigNone);
    } catch {
      toast.error(t('settings.modelDialog.copyFailed'), toastConfigNone);
    }
  };

  /* -------------------- 渲染 -------------------- */
  return (
    <>
      <IconButton title={t('chat.modelSetting')} onClick={() => setOpen(true)}>
        <div className="i-ph:gear" />
      </IconButton>

      <RadixDialog.Root open={open} onOpenChange={setOpen}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay asChild onClick={() => setOpen(false)}>
            <motion.div
              className="bg-black/50 fixed inset-0 z-max backdrop-blur-sm"
              initial="closed"
              animate="open"
              exit="closed"
              variants={dialogBackdropVariants}
            />
          </RadixDialog.Overlay>
          <RadixDialog.Content asChild aria-describedby={undefined}>
            <motion.div
              className="fixed top-[50%] left-[50%] z-max w-[94vw] max-w-[620px] translate-x-[-50%] translate-y-[-50%] bg-kiwi-elements-background-depth-14 border border-kiwi-elements-borderColor rounded-2xl shadow-2xl focus:outline-none overflow-hidden"
              initial="closed"
              animate="open"
              exit="closed"
              variants={dialogVariants}
            >
              {/* 头部 */}
              <div className="flex items-center gap-3 px-6 py-4 border-b border-kiwi-elements-borderColor bg-kiwi-elements-background-depth-13">
                <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-kiwi-elements-background-depth-9 text-kiwi-elements-textPrimary">
                  <div className="i-ph:gear-six text-lg" />
                </div>
                <div className="flex-1 min-w-0">
                  <DialogTitle className="text-base font-semibold text-kiwi-elements-textPrimary border-none">
                    {t('chat.modelSetting')}
                  </DialogTitle>
                  <p className="text-xs text-kiwi-elements-textSecondary mt-0.5 truncate">
                    {t('settings.modelDialog.desc')}
                  </p>
                </div>
                <RadixDialog.Close asChild onClick={() => setOpen(false)}>
                  <IconButton icon="i-ph:x" title={t('settings.modelDialog.close')} />
                </RadixDialog.Close>
              </div>

              {/* Tab 切换 */}
              <div className="flex items-center gap-1 px-4 pt-3 border-b border-kiwi-elements-borderColor">
                <TabButton
                  active={tab === 'provider'}
                  icon="i-ph:sparkle"
                  label={t('settings.modelDialog.providerTab')}
                  onClick={() => setTab('provider')}
                />
                <TabButton
                  active={tab === 'workspace'}
                  icon="i-ph:folder"
                  label={t('settings.modelDialog.workspaceTab')}
                  onClick={() => setTab('workspace')}
                />
              </div>

              {/* 内容 */}
              <div className="px-6 py-5 max-h-[62vh] overflow-y-auto">
                {tab === 'provider' ? (
                  <div className="flex flex-col gap-4">
                    {/* 当前模型 */}
                    <section className="flex flex-col gap-2">
                      <SectionTitle icon="i-ph:robot" title={t('settings.modelDialog.currentModel')} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={currentProvider?.name ?? ''}
                          onChange={(e) => {
                            const next = providerList.find((p) => p.name === e.target.value);

                            if (!next) {
                              return;
                            }

                            setLlmProvider(next.name);

                            const firstModel = modelList.find((m) => m.provider === next.name);
                            setLlmModel(firstModel ? firstModel.name : '');
                          }}
                          aria-label={t('settings.modelDialog.providerLabel')}
                          className="w-full h-9 px-3 text-sm rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary focus:outline-none focus:ring-2 focus:ring-kiwi-elements-focus transition-all"
                        >
                          {providerList.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          key={currentProvider?.name}
                          value={config.model}
                          onChange={(e) => setLlmModel(e.target.value)}
                          aria-label={t('settings.modelDialog.modelLabel')}
                          className="w-full h-9 px-3 text-sm rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary focus:outline-none focus:ring-2 focus:ring-kiwi-elements-focus transition-all"
                        >
                          {!modelsOfProvider.some((m) => m.name === config.model) && (
                            <option value={config.model}>{config.model || t('settings.modelDialog.noModel')}</option>
                          )}
                          {modelsOfProvider.map((m) => (
                            <option key={`${m.provider}-${m.name}`} value={m.name}>
                              {m.label || m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className="flex flex-col gap-1 mt-2 text-xs text-kiwi-elements-textSecondary">
                        {t('settings.modelDialog.customModel')}
                        <input
                          key={currentProvider?.name}
                          type="text"
                          value={config.model}
                          onChange={(e) => setLlmModel(e.target.value.trim())}
                          placeholder={t('settings.modelDialog.customModelPlaceholder')}
                          className="w-full h-9 px-3 text-sm rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary"
                        />
                      </label>
                      <button type="button" disabled={modelsLoading} onClick={() => setRefreshModels((value) => value + 1)}
                        className="mt-2 text-xs text-kiwi-elements-lynx-backgroundPrimary disabled:opacity-50">
                        {t(modelsLoading ? 'settings.modelDialog.modelsLoading' : 'settings.modelDialog.refreshModels')}
                      </button>
                      <p className="mt-1 text-xs text-kiwi-elements-textSecondary">{t('settings.modelDialog.catalogHint')}</p>
                      {!modelsLoading && currentProvider && catalogErrors[currentProvider.name] && <p role="alert" className="text-xs text-amber-600 dark:text-amber-400">{t('settings.modelDialog.catalogError', {
                        name:currentProvider.name,
                        reason:catalogErrors[currentProvider.name].startsWith('HTTP ')?catalogErrors[currentProvider.name]:t(`settings.modelDialog.catalogReason.${catalogErrors[currentProvider.name]==='timeout'?'timeout':catalogErrors[currentProvider.name]==='invalid-catalog'?'invalid':'network'}`),
                      })}</p>}
                    </section>

                    {/* API Key */}
                    {currentProvider && (
                      <section className="flex flex-col gap-2">
                        <SectionTitle
                          icon="i-ph:key"
                          title={t('settings.modelDialog.apiKeyTitle', { name: currentProvider.name })}
                        />
                        <ApiKeyField
                          key={currentProvider.name}
                          value={apiKeys[currentProvider.name] || ''}
                          placeholder={t('settings.modelDialog.apiKeyPlaceholder')}
                          saveLabel={t('settings.modelDialog.save')}
                          onSave={(key) => saveApiKey(currentProvider.name, key)}
                        />
                        {currentProvider.getApiKeyLink && (
                          <a
                            href={currentProvider.getApiKeyLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-kiwi-elements-lynx-backgroundPrimary hover:underline w-fit"
                          >
                            <div className="i-ph:arrow-square-out" />
                            {currentProvider.labelForGetApiKey || t('settings.modelDialog.getApiKey')}
                          </a>
                        )}
                      </section>
                    )}
                    {/* 接口地址（仅支持自定义地址的服务商） */}
                    {currentProvider && ['Kimi', 'Qwen'].includes(currentProvider.name) && (
                      <details key={currentProvider.name}>
                        <summary className="cursor-pointer text-sm text-kiwi-elements-textPrimary">{t('settings.modelDialog.advanced')}</summary>
                        <input type="text" value={providerSettings[currentProvider.name]?.baseUrl || ''}
                          onChange={(e) => changeBaseUrl(currentProvider.name, e.target.value)}
                          placeholder={currentProvider.name === 'Qwen' ? 'https://dashscope.aliyuncs.com/compatible-mode/v1' : 'https://api.moonshot.cn/v1'}
                          aria-label={t('settings.providers.baseUrl')}
                          className="w-full h-9 px-3 text-sm rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary" />
                      </details>
                    )}
                    {currentProvider && URL_CONFIGURABLE_PROVIDERS.includes(currentProvider.name) && (
                      <section className="flex flex-col gap-2">
                        <SectionTitle icon="i-ph:link" title={t('settings.providers.baseUrl')} />
                        <input
                          type="text"
                          value={providerSettings[currentProvider.name]?.baseUrl || ''}
                          onChange={(e) => changeBaseUrl(currentProvider.name, e.target.value)}
                          placeholder={t('settings.providers.baseUrlPlaceholder', { name: currentProvider.name })}
                          aria-label={t('settings.providers.baseUrl')}
                          className="w-full h-9 px-3 text-sm rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary focus:outline-none focus:ring-2 focus:ring-kiwi-elements-focus transition-all"
                        />
                      </section>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {isElectron ? (
                      <>
                        <section className="flex flex-col gap-2">
                          <SectionTitle icon="i-ph:folder-open" title={t('settings.modelDialog.workingDir')} />
                          <p className="text-xs text-kiwi-elements-textSecondary">
                            {t('settings.modelDialog.workingDirDesc')}
                          </p>
                          <div className="flex items-center gap-2">
                            <div
                              className="flex-1 min-w-0 truncate text-xs text-kiwi-elements-textPrimary bg-kiwi-elements-background-depth-9 rounded-lg px-3 py-2 border border-kiwi-elements-borderColor"
                              title={workingDir || defaultDir}
                            >
                              {workingDir || defaultDir || t('settings.modelDialog.notSet')}
                            </div>
                            <button
                              type="button"
                              onClick={copyWorkingDir}
                              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg bg-kiwi-elements-background-depth-9 text-kiwi-elements-textPrimary border border-kiwi-elements-borderColor hover:bg-kiwi-elements-background-depth-3 transition-colors"
                            >
                              <div className="i-ph:copy" />
                            </button>
                            <button
                              type="button"
                              onClick={selectDirectory}
                              disabled={selecting}
                              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text hover:bg-kiwi-elements-lynx-backgroundPrimaryActive disabled:opacity-60 transition-colors"
                            >
                              <div className="i-ph:folder-open" />
                              {selecting ? t('settings.modelDialog.selecting') : t('settings.modelDialog.selectDir')}
                            </button>
                          </div>
                        </section>
                        <div className="flex items-start gap-2 rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-background-depth-9 px-3 py-2.5">
                          <div className="i-ph:info text-kiwi-elements-textSecondary mt-0.5" />
                          <p className="text-xs leading-relaxed text-kiwi-elements-textSecondary">
                            {t('settings.modelDialog.workingDirTip')}
                          </p>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 py-10 text-kiwi-elements-textSecondary">
                        <div className="i-ph:desktop text-[28px]" />
                        <p className="text-xs text-center max-w-[320px] leading-relaxed">
                          {t('settings.modelDialog.desktopOnly')}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 局部小组件                                                          */
/* ------------------------------------------------------------------ */

function TabButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-t-lg border-b-2 bg-transparent transition-colors ${
        active
          ? 'text-kiwi-elements-lynx-backgroundPrimary border-kiwi-elements-lynx-backgroundPrimary'
          : 'text-kiwi-elements-textSecondary border-transparent hover:text-kiwi-elements-textPrimary'
      }`}
    >
      <div className={icon} />
      {label}
    </button>
  );
}

function SectionTitle({ icon, title }: { icon: string; title: string }) {
  return (
    <div className="flex items-center gap-2 text-sm font-medium text-kiwi-elements-textPrimary">
      <div className={`${icon} text-kiwi-elements-textSecondary`} />
      {title}
    </div>
  );
}

function ApiKeyField({
  value,
  placeholder,
  saveLabel,
  onSave,
}: {
  value: string;
  placeholder: string;
  saveLabel: string;
  onSave: (key: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [visible, setVisible] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <input
          type={visible ? 'text' : 'password'}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full h-9 pl-3 pr-9 text-sm rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary focus:outline-none focus:ring-2 focus:ring-kiwi-elements-focus transition-all"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-md bg-transparent text-kiwi-elements-textSecondary hover:bg-kiwi-elements-background-depth-3"
          aria-label={visible ? 'hide' : 'show'}
        >
          <div className={visible ? 'i-ph:eye-slash' : 'i-ph:eye'} />
        </button>
      </div>
      <button
        type="button"
        onClick={() => onSave(draft)}
        className="shrink-0 inline-flex items-center gap-1.5 px-3 h-9 text-xs font-medium rounded-lg bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text hover:bg-kiwi-elements-lynx-backgroundPrimaryActive transition-colors"
      >
        <div className="i-ph:check" />
        {saveLabel}
      </button>
    </div>
  );
}
