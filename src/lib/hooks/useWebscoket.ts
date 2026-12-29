import { runtimeText } from '~/locales/runtimeText';
import { atom } from 'nanostores';
import { useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CODE_PLAN_ENTERPRISE, CODE_PLAN_PRO_MONTH, CODE_PLAN_PRO_YEARLY } from '~/utils/recharge';

const retryCount = atom<number>(0);
const retryCountTimer = null;

interface useWebsocketProps {
  url: string;
  token: string;
  permissions?: any;
  enabled?: boolean;
}

const useWebsocket = ({ url, token, permissions, enabled = true }: useWebsocketProps) => {
  const { i18n } = useTranslation();
  const ws = useRef<WebSocket | null>(null);
  // const retryCount = useRef(0);
  const retryTimeout = useRef<any>(null);
  const isManuallyClosed = useRef(false);
  const isConnecting = useRef(false);
  const initialized = useRef(false);

  const MAX_RETRY = 5;

  const [wsMessage, setWsMessage] = useState<any>(null);
  const [wsReadyState, setWsReadyState] = useState({ key: 0, value: runtimeText('正在连接中', 'Connecting') });

  const stateArr = [
    { key: 0, value: runtimeText('正在连接中', 'Connecting') },
    { key: 1, value: runtimeText('已经连接并且可以通讯', 'Connected') },
    { key: 2, value: runtimeText('连接正在关闭', 'Closing connection') },
    { key: 3, value: runtimeText('连接已关闭或者没有连接成功', 'Disconnected') },
  ];

  useEffect(() => {
    setWsReadyState(stateArr[ws.current?.readyState ?? 0]);
  }, [i18n.language]);

  const sendMessage = (msg: string) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(msg);
    }
  };

  const closeWebSocket = () => {
    isManuallyClosed.current = true;
    retryTimeout.current && clearTimeout(retryTimeout.current);
    ws.current?.close(1000);
  };

  const scheduleReconnect = () => {
    if (retryCount.get() < MAX_RETRY) {
      retryTimeout.current = setTimeout(() => {
        console.log(`🔁 尝试重新连接，第 ${retryCount.get() + 1} 次`);
        retryCount.set(retryCount.get() + 1)
        creatWebSocket();
      }, 3000);
    } else {
      console.warn('🚫 已达到最大重连次数');
    }
  };

  const creatWebSocket = () => {
    if (isConnecting.current || !url || !token || !permissions) return;

    const { userPermissionInfoList } = permissions;
    const { backendCode, expired } = userPermissionInfoList?.[0] || {};
    const hasPermission =
      [CODE_PLAN_ENTERPRISE, CODE_PLAN_PRO_MONTH, CODE_PLAN_PRO_YEARLY].includes(backendCode) && !expired;

    if (!hasPermission) return;

    isConnecting.current = true;

    try {
      let newURL = `${url}?user_id=${token}`;
      const socket = new WebSocket(newURL);
      ws.current = socket;

      socket.onopen = () => {
        console.log('✅ WebSocket 已连接');
        isConnecting.current = false;
        isManuallyClosed.current = false;
        setWsReadyState(stateArr[socket.readyState]);
        retryTimeout.current = setTimeout(() => {
          retryCount.set(0);
        }, 1000);
        setWsReadyState(stateArr[socket.readyState]);
        // sendMessage(JSON.stringify({ user_id: String(token) }));
      };

      socket.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          setWsMessage(data);
        } catch {
          console.warn('非 JSON 消息：', e.data);
        }
      };

      socket.onclose = () => {
        console.log('❎ WebSocket 已关闭');
        clearTimeout(retryTimeout.current);
        setWsReadyState(stateArr[socket.readyState]);
        isConnecting.current = false;
        if (!isManuallyClosed.current) scheduleReconnect();
      };

      socket.onerror = () => {
        console.log('⚠️ WebSocket 出错');
        clearTimeout(retryTimeout.current);
        setWsReadyState(stateArr[socket.readyState]);
        isConnecting.current = false;
        if (!isManuallyClosed.current) scheduleReconnect();
      };
    } catch (err) {
      console.error('WebSocket 创建失败：', err);
      isConnecting.current = false;
    }
  };

  const reconnect = () => {
    try {
      closeWebSocket();
      ws.current = null;
      creatWebSocket();
    } catch (err) {
      console.log(err);
    }
  };

  useEffect(() => {
    if (enabled && token && url && permissions && !initialized.current) {
      initialized.current = true;
      creatWebSocket();
    }

    return () => {
      initialized.current = false;
      closeWebSocket();
    };
  }, [enabled, token, url, permissions]);

  return {
    wsMessage,
    setWsMessage,
    wsReadyState,
    reconnect,
    sendMessage,
    closeWebSocket,
  };
};

export default useWebsocket;
