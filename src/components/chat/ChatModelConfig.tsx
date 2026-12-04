import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { ModelSelector } from './ModelSelector';
import { APIKeyManager } from './APIKeyManager';
import { PROVIDER_LIST, getModelList } from '~/utils/constants';
import type { ModelInfo } from '~/utils/types';
import {
  llmConfigStore,
  setLlmProvider,
  setLlmModel,
  getApiKeys,
  setApiKey,
  getProviderSettings,
} from '~/lib/stores/llmConfig';
import { useSettings } from '~/lib/hooks/useSettings';

/**
 * 聊天界面顶部的「当前模型 / 服务商」选择器 + API Key 配置。
 * 绑定到 llmConfigStore，选择结果即用于 useChat 的模型调用。
 *
 * 配置来源统一为 IndexedDB（经 llmConfig 内存缓存），
 * 设置中心或模型设置弹窗修改后，这里通过 providerSettingsVersion 实时刷新。
 */
export function ChatModelConfig() {
  const { activeProviders, providerSettingsVersion } = useSettings();
  const config = useStore(llmConfigStore);
  const [modelList, setModelList] = useState<ModelInfo[]>([]);
  const [apiKeys, setLocalApiKeys] = useState<Record<string, string>>(() => getApiKeys());

  const providerList = activeProviders.length > 0 ? activeProviders : PROVIDER_LIST;
  const provider = providerList.find((p) => p.name === config.provider) || providerList[0];

  // 配置变化（含其它入口修改）时同步 API Key 快照
  useEffect(() => {
    setLocalApiKeys(getApiKeys());
  }, [providerSettingsVersion, config.provider]);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      try {
        const list = await getModelList(getApiKeys(), getProviderSettings());

        if (mounted) {
          setModelList(list);
        }
      } catch {
        if (mounted) {
          setModelList([]);
        }
      }
    };

    load();

    return () => {
      mounted = false;
    };
  }, [config.provider, providerSettingsVersion]);

  if (!provider) {
    return null;
  }

  return (
    <div className="flex flex-col">
      <ModelSelector
        model={config.model}
        setModel={setLlmModel}
        provider={provider}
        setProvider={(p) => setLlmProvider(p.name)}
        modelList={modelList}
        providerList={providerList}
        apiKeys={apiKeys}
      />
      <div className="mt-3 border-t border-kiwi-elements-borderColor pt-3">
        <APIKeyManager
          provider={provider}
          apiKey={apiKeys[provider.name] || ''}
          setApiKey={(key) => {
            setApiKey(provider.name, key);
            setLocalApiKeys(getApiKeys());
          }}
        />
      </div>
    </div>
  );
}
