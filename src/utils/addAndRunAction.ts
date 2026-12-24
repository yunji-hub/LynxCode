import { workbenchStore } from '~/lib/stores/workbench';
import { saveProjectCommands } from '~/lib/persistence/db';
import { getHistoryCommands } from './historyCommands';
import { toast } from 'react-toastify';
import { isBackendChatLength, isLastChatNormal, isLastChatNormalId } from '~/lib/persistence';

export const addActionAndRunAction = (lastArtifaces: any, messageId: string) => {
  let boolShell = false;
  let boolStart = false;
  let isEquals = false;

  for (const action in lastArtifaces) {
    if (lastArtifaces[action].type === 'shell') {
      if (lastArtifaces[action].content === 'npm run dev') {
        // boolShell = false;
        boolStart = true;
        // isEquals = true;
      } else if (lastArtifaces[action].content === 'npm install') {
        boolShell = true;
      }
    }

    if (lastArtifaces[action].type === 'start') {
      boolStart = true;
    }
  }

  // if (isEquals) return;

  let maxLength = Object.keys(lastArtifaces).length;

  const actionDataSehll: any = (isEquals: boolean) => {
    return {
      artifactId: workbenchStore.lastNowArtifactId || '',
      messageId: messageId,
      actionId: isEquals ? maxLength - 1 : maxLength || parseInt(String(Math.random() * 100)) + 100,
      action: {
        type: 'shell',
        content: 'npm install',
      },
    };
  };
  const actionDataStart: any = (isEquals: boolean) => {
    return {
      artifactId: workbenchStore.lastNowArtifactId || '',
      messageId: messageId,
      actionId: isEquals ? maxLength : maxLength + 1 || parseInt(String(Math.random() * 1000)) + 1000,
      action: {
        type: 'start',
        content: 'npm run dev',
      },
    };
  };

  if (!boolShell && boolStart) {
    const shell = actionDataSehll(true);
    const start = actionDataStart(true);
    workbenchStore.updateAction(String(maxLength - 1), shell);
    workbenchStore.runAction(shell);

    workbenchStore.addAction(start);
    workbenchStore.runAction(start);
    return;
  }

  // ! npm install 和 run dev 必须两个都没有的情况下才能去执行添加操作
  if (!boolShell && !boolStart) {
    const shell = actionDataSehll(false);
    const start = actionDataStart(false);

    workbenchStore.addAction(shell);
    workbenchStore.runAction(shell);

    workbenchStore.addAction(start);
    workbenchStore.runAction(start);
    return;
  }

  if (!boolStart && boolShell) {
    const start = actionDataStart(true);

    workbenchStore.addAction(start);
    workbenchStore.runAction(start);
    return;
  }
};

// deepbase和web页面执行 npm run dev
export const editCodeRunLastAction = () => {
  const artifacts = workbenchStore.artifacts.get();
  const lastMessageId = isLastChatNormalId.get() || workbenchStore.lastMessageId;

  let runner: any = null;
  let lastArtifaces: any = null;
  if (lastMessageId) {
    runner = artifacts[lastMessageId]?.runner;
  } else {
    runner = artifacts[Object.keys(artifacts)[0]]?.runner;
  }
  workbenchStore.runEditAction.set(true);
  lastArtifaces = runner?.actions?.get?.();
  const lastIdActionId = Object.keys(lastArtifaces).length - 1;
  runner?.runStartEditAction(String(lastIdActionId));
};

// 执行-处理数据库
export const editCodeRunProcessDatabase = () => {
  const artifacts = workbenchStore.artifacts.get();
  let runnerFirst: any = null;
  let runerActionId: any = null;
  let whatBreak = false;
  for (const key in artifacts) {
    const runner = artifacts[key]?.runner;
    const lastArtifaces = runner?.actions?.get?.();
    for (let subkey in lastArtifaces) {
      if (lastArtifaces[subkey].content === 'Processing Database') {
        runnerFirst = runner;
        runerActionId = subkey;
        whatBreak = true;
        break;
      }
    }

    if (runnerFirst) break;
  }

  if (runnerFirst && runerActionId >= 0) {
    workbenchStore.handlerRunProcessDataBase.set(true);
    runnerFirst?.runStartEditAction(String(runerActionId));
  }
};

// 执行 - 手动执行相关命令
export const customerRunCommand = async (command: string, messageId: string, actionId?: string) => {
  const artifacts = workbenchStore.artifacts.get();
  const runner = artifacts[messageId]?.runner;
  const actions = runner?.actions?.get?.() || {};
  const selectedId = actionId ?? Object.keys(actions).reverse().find(id => actions[id].content === command && ['shell','start'].includes(actions[id].type));
  if (!runner || selectedId === undefined || !actions[selectedId] || actions[selectedId].content !== command) throw new Error('指令已失效，请重新打开当前项目后重试。');
  return await runner.runStartEditAction(selectedId);
};

// 过滤几乎相同的命令
const EXCLUSIVE_COMMAND_GROUPS = [['npm install', 'pnpm install']];
const shellAndStartWebList = [
  { type: 'shell', content: 'npm install' },
  { type: 'start', content: 'npm run dev' },
];
const shellAndStartBackendList = [
  { type: 'shell', content: 'npm install' },
  { type: 'shell', content: 'cd backend && pip install -r requirements.txt' },
  { type: 'start', content: 'npm run dev' },
  { type: 'start', content: 'cd backend && python main.py' },
];
const filterExclusiveCommands = (list: any) => {
  const usedGroups = new Set();

  return list.filter((item: any) => {
    for (const group of EXCLUSIVE_COMMAND_GROUPS) {
      if (group.includes(item.content)) {
        const groupKey = group.join('|');
        if (usedGroups.has(groupKey)) {
          return false; // 已经有同组命令了，过滤掉
        }
        usedGroups.add(groupKey);
      }
    }
    return true;
  });
};

// npm pip 之类的命令补全设置
export const actionsEditor = async (runner: any, manage: number, messageId: string) => {
  const currentProjectId = workbenchStore.siteUUID;
  while (workbenchStore.nowEndingStreaming) {
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  await new Promise((resolve) => setTimeout(resolve, 100));
  if (workbenchStore.siteUUID !== currentProjectId) return;

  let allActions = runner.actions.get();
  let startAndShellActions: any = {};
  let filesActions: any = {};
  let lastActionId = -1;
  let startActionId = -1;
  const tempActionList: any = {};

  for (let action in allActions) {
    if (['shell', 'start'].includes(allActions[action].type)) {
      startAndShellActions[action] = allActions[action];
    } else {
      filesActions[action] = allActions[action];
    }
  }

  if (Object.entries(allActions).length > 0) {
    const ilen = Object.entries(filesActions).length - 1;
    lastActionId = ilen + 1;
    startActionId = ilen + 1;
  }

  const createAction = (id: string | number, type: string, content: string) => {
    const actionObj: any = {
      artifactId: workbenchStore.lastNowArtifactId || '',
      messageId: messageId,
      actionId: id,
      action: { type, content },
    };
    return actionObj;
  };

  // 检查内容是否存在
  const checkContentExists = (contentToCheck: string) => {
    for (let actionId in startAndShellActions) {
      const content = startAndShellActions[actionId].content || '';
      if (content.includes(contentToCheck)) {
        return true;
      }
    }
    return false;
  };

  // 公共检查逻辑
  const installExist = checkContentExists('npm install');
  const devExist = checkContentExists('npm run dev');
  const buildExist = checkContentExists('npm run build');

  // 如果 manage > 1 才处理额外内容
  if (manage > 1) {
    // const pipInstallExist = checkContentExists('cd backend && pip install -r requirements.txt');
    // const pythonMainExist = checkContentExists('cd backend && python main.py');
    // if (!pipInstallExist) {
    //   const newAction = createAction(lastActionId, 'shell', 'cd backend && pip install -r requirements.txt');
    //   tempActionList[lastActionId] = newAction;
    //   lastActionId = lastActionId + 1;
    // }
    // if (!pythonMainExist) {
    //   const newAction = createAction(lastActionId, 'start', 'cd backend && python main.py');
    //   tempActionList[lastActionId] = newAction;
    //   lastActionId = lastActionId + 1;
    // }
  } else {
    // 添加npm install和dev/build的公共逻辑
    // if (!installExist) {
    //   const newAction = createAction(lastActionId, 'shell', 'npm install');
    //   tempActionList[lastActionId] = newAction;
    //   lastActionId = lastActionId + 1;
    // }

    // if (!devExist && !buildExist) {
    //   const newAction = createAction(lastActionId, 'start', 'npm run dev');
    //   tempActionList[lastActionId] = newAction;
    //   lastActionId = lastActionId + 1;
    // }
  }

  let result: any = [];
  const nowShells = Object.entries(startAndShellActions).map((item: any) => ({
    type: item[1].type,
    content: item[1].content,
  }));
  let intersection: any = [];

  if (manage <= 1) {
    // result = mergeActions(tempActionList, startAndShellActions);
    // console.log(result, tempActionList, startAndShellActions);
    // if (Object.entries(result).length === 0) return;
    // result = sortActionsByCommandOrder(result, startActionId);

    // 根据 content 取并集
    intersection = [...shellAndStartWebList, ...nowShells].filter(
      (item, index, arr) => arr.findIndex((i) => i.content === item.content) === index,
    );
  } else {
    let shells = workbenchStore.backendPendingRun.get();
    // 交集做法
    // shells.filter((shellItem: any) => nowShells.some((nowItem: any) => nowItem.content === shellItem.content))

    // 根据 content 取并集
    intersection = [
      ...(isBackendChatLength.get() <= 2 ? shellAndStartBackendList : [{ type: 'start', content: 'npm run dev' }]),
      // 先放 shells 所有元素
      ...shells,
      // 再补充 nowShells 中 content 不在 shells 里的元素
      ...nowShells.filter((nowItem) => !shells.some((shellItem) => shellItem.content === nowItem.content)),
    ].filter((item, index, arr) => arr.findIndex((i) => i.content === item.content) === index);
  }

  // 命令数据获取
  intersection = filterExclusiveCommands(intersection);
  intersection = sortShells(intersection);
  intersection.forEach((item: any, index: number) => {
    const newAction = createAction(lastActionId + index, item.type, item.content);
    result.push(newAction);
  });

  // Preserve the actual completed command list, including program-added startup actions.
  if (currentProjectId && result.length) {
    const actions = result.map((item: any) => `<kiwiAction type="${item.action.type}">${item.action.content}</kiwiAction>`).join('\n');
    try { await saveProjectCommands(currentProjectId, getHistoryCommands([{ role: 'assistant', content: actions }])); }
    catch (error) {
      console.error('Failed to save project startup commands', error);
      toast.error('启动指令保存失败，刷新后可能无法自动启动。');
    }
  }
  if (workbenchStore.siteUUID !== currentProjectId) return;

  // 统一执行这个
  for (let actionId in result) {
    let actionNow = parseInt(actionId) + startActionId;
    if (startAndShellActions[String(actionNow)]) {
      workbenchStore.updateAction(String(actionNow), result[actionId]);
    } else {
      workbenchStore.addAction(result[actionId]);
    }
    workbenchStore.runAction(result[actionId]);
  }
};

const mergeActions = (tempActionList: Record<string, any>, startAndShellActions: Record<string, any>) => {
  // if (Object.keys(tempActionList).length === 0) return {};

  const baseKey = Math.min(...Object.keys(tempActionList).map((k) => parseInt(k, 10)));
  let currentKey = baseKey;

  if (Infinity === currentKey) return;

  // 提取基础信息（用 tempActionList 第一个为参考）
  const baseItem = tempActionList[String(baseKey)];
  const { artifactId, messageId } = baseItem;

  // 1. 标准化 startAndShellActions → tempActionList 结构
  const normalizedStartActions = Object.entries(startAndShellActions).map(([_, v], index) => {
    return {
      artifactId,
      messageId,
      actionId: undefined, // 之后赋值
      action: {
        type: v.type,
        content: v.content,
      },
      // 如果你需要保留 status/executed，可放 action 里面，也可以放同级
      status: v.status,
      executed: v.executed,
      abortSignal: v.abortSignal,
    };
  });

  // 2. 合并并排序（先 shell 后 start）
  const allActions = [...Object.values(tempActionList), ...normalizedStartActions].sort((a, b) => {
    const typeA = a.action?.type;
    const typeB = b.action?.type;
    return (typeA === 'shell' ? 0 : 1) - (typeB === 'shell' ? 0 : 1);
  });

  // 3. 赋新 key 和 actionId，并输出结构
  const result: Record<string, any> = {};
  for (const action of allActions) {
    action.actionId = currentKey; // 设置 actionId
    result[String(currentKey)] = action;
    currentKey++;
  }

  return result;
};

const sortActionsByCommandOrder = (actionsObj: Record<string, any>, lastActionId: number | string) => {
  // 定义命令模式的优先级顺序
  const commandPatterns = [
    { pattern: /(pnpm|npm|yarn) install/, priority: 0 },
    { pattern: /cd backend && pip install -r requirements\.txt/, priority: 1 },
    { pattern: /npm run dev/, priority: 2 },
    { pattern: /cd backend && python main\.py/, priority: 3 },
  ];

  // 将对象转换为数组
  const actionsArray = Object.entries(actionsObj);

  // 根据命令模式匹配进行排序
  const sortedArray = actionsArray.sort((a, b) => {
    const commandA = a[1].action.content;
    const commandB = b[1].action.content;

    // 查找命令匹配的模式优先级
    const priorityA = commandPatterns.findIndex((pattern) => pattern.pattern.test(commandA));
    const priorityB = commandPatterns.findIndex((pattern) => pattern.pattern.test(commandB));

    // 如果找不到匹配的模式，放在最后
    const finalPriorityA = priorityA === -1 ? commandPatterns.length : priorityA;
    const finalPriorityB = priorityB === -1 ? commandPatterns.length : priorityB;

    return finalPriorityA - finalPriorityB;
  });

  // 将排序后的数组转换回对象
  let lastActionIdNum: number | string = lastActionId;
  const sortedObj: Record<string, any> = {};
  sortedArray.forEach(([key, value]) => {
    sortedObj[String(lastActionIdNum)] = { ...value, actionId: lastActionIdNum };
    lastActionIdNum = parseInt(String(lastActionIdNum), 10) + 1;
  });

  return sortedObj;
};

const sortShells = (shellArr: any[]) => {
  return shellArr.sort((a: any, b: any) => {
    const aProcessing = a.content.includes('Processing Database');
    const bProcessing = b.content.includes('Processing Database');
    if (aProcessing !== bProcessing) {
      return aProcessing ? -1 : 1;
    }

    // 1) shell 在前，start 在后
    if (a.type !== b.type) {
      return a.type === 'shell' ? -1 : 1;
    }

    // 2) 同类型下，npm 相关命令在前，其他在后
    const aHasNpm = a.content.includes('npm');
    const bHasNpm = b.content.includes('npm');
    if (aHasNpm && !bHasNpm) return -1;
    if (!aHasNpm && bHasNpm) return 1;

    // 3) 若 npm 状态相同，保持原顺序（稳定排序）
    return 0;
  });
};
