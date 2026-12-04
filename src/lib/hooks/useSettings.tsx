import { useStore } from '@nanostores/react';
import { isDebugMode, isLocalModelsEnabled, LOCAL_PROVIDERS, providersStore } from '~/lib/stores/settings';
import { getProviderSettings, setProviderSettings, llmConfigStore } from '~/lib/stores/llmConfig';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Cookies from 'js-cookie';
import type { IProviderSetting, ProviderInfo } from '~/types/model';

/**
 * 设置中心 / 聊天区共用的服务商配置 Hook。
 *
 * 存储口径（v2 起统一）：
 * - 服务商的 `enabled` 与 `baseUrl` 统一存到 IndexedDB `settings` 仓库的 `llm-providers`
 *   （经 `~/lib/stores/llmConfig` 的 `getProviderSettings` / `setProviderSettings`），
 *   与右上角「模型设置」弹窗共用同一份数据，任一处修改另一处实时可见。
 * - 调试开关 / 本地模型开关仍存 Cookie（与模型配置无关）。
 * - 首次加载时若 `llm-providers` 为空而 Cookie `providers` 有旧值，自动迁移到 IndexedDB。
 */
export function useSettings() {
  const providers = useStore(providersStore);
  const debug = useStore(isDebugMode);
  const isLocalModel = useStore(isLocalModelsEnabled);
  const llmConfig = useStore(llmConfigStore);
  const [activeProviders, setActiveProviders] = useState<ProviderInfo[]>([]);

  /* -------------------- 初始化：IndexedDB 为主，Cookie 兼容迁移 -------------------- */
  useEffect(() => {
    const stored = getProviderSettings();

    // 1) 先应用 IndexedDB 中的配置
    Object.keys(stored).forEach((name) => {
      const current = providersStore.get()[name];

      if (!current) {
        return;
      }

      providersStore.setKey(name, {
        ...current,
        settings: { ...current.settings, ...stored[name] },
      });
    });

    // 2) Cookie 中存在、IndexedDB 中缺失的服务商 → 迁移写入 IndexedDB
    const savedProviders = Cookies.get('providers');

    if (savedProviders) {
      try {
        const parsedProviders: Record<string, IProviderSetting> = JSON.parse(savedProviders);
        const migrated: Record<string, IProviderSetting> = {};

        Object.keys(parsedProviders).forEach((name) => {
          if (stored[name]) {
            return;
          }

          const setting = parsedProviders[name] || {};

          migrated[name] = {
            ...setting,
            enabled: setting.enabled !== false,
          };
        });

        if (Object.keys(migrated).length > 0) {
          Object.entries(migrated).forEach(([name, setting]) => {
            const current = providersStore.get()[name];

            if (!current) {
              return;
            }

            providersStore.setKey(name, {
              ...current,
              settings: { ...current.settings, ...setting },
            });
          });

          // 写入 IndexedDB（与模型设置弹窗共用同一份数据）
          Object.entries(migrated).forEach(([name, setting]) => {
            setProviderSettings(name, setting);
          });
        }
      } catch (error) {
        console.error('Failed to parse providers from cookies:', error);
      }
    }

    // 3) 调试开关 / 本地模型开关（Cookie）
    const savedDebugMode = Cookies.get('isDebugEnabled');

    if (savedDebugMode) {
      isDebugMode.set(savedDebugMode === 'true');
    }

    const savedLocalModels = Cookies.get('isLocalModelsEnabled');

    if (savedLocalModels) {
      isLocalModelsEnabled.set(savedLocalModels === 'true');
    }
  }, []);

  /* -------------------- 模型设置弹窗修改后 → 同步回 providersStore -------------------- */
  useEffect(() => {
    const stored = getProviderSettings();

    Object.keys(stored).forEach((name) => {
      const current = providersStore.get()[name];

      if (!current) {
        return;
      }

      const next = stored[name];

      if (current.settings.enabled === next.enabled && current.settings.baseUrl === next.baseUrl) {
        return;
      }

      providersStore.setKey(name, {
        ...current,
        settings: { ...current.settings, ...next },
      });
    });
  }, [llmConfig]);

  /* -------------------- 计算启用中的服务商 -------------------- */
  useEffect(() => {
    let active = Object.entries(providers)
      .filter(([_key, provider]) => provider.settings.enabled)
      .map(([_k, p]) => p);

    if (!isLocalModel) {
      active = active.filter((p) => !LOCAL_PROVIDERS.includes(p.name));
    }

    setActiveProviders(active);
  }, [providers, isLocalModel]);

  /* -------------------- 更新服务商配置（写 IndexedDB，两处共用） -------------------- */
  const updateProviderSettings = useCallback((provider: string, config: IProviderSetting) => {
    const current = providersStore.get()[provider];

    if (!current) {
      return;
    }

    const nextSettings = { ...current.settings, ...config };

    providersStore.setKey(provider, { ...current, settings: nextSettings });

    // 统一落到 IndexedDB（llmConfig 内部同步写 localStorage 副本并异步落库）
    setProviderSettings(provider, { enabled: nextSettings.enabled, baseUrl: nextSettings.baseUrl });
  }, []);

  const enableDebugMode = useCallback((enabled: boolean) => {
    isDebugMode.set(enabled);
    Cookies.set('isDebugEnabled', String(enabled));
  }, []);

  const enableLocalModels = useCallback((enabled: boolean) => {
    isLocalModelsEnabled.set(enabled);
    Cookies.set('isLocalModelsEnabled', String(enabled));
  }, []);

  // 供组件做依赖判断：服务商配置变化时重新计算
  const providerSettingsVersion = useMemo(() => JSON.stringify(getProviderSettings()), [llmConfig, providers]);

  return {
    providers,
    activeProviders,
    updateProviderSettings,
    debug,
    enableDebugMode,
    isLocalModel,
    enableLocalModels,
    providerSettingsVersion,
  };
}
