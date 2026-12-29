import { runtimeText } from '~/locales/runtimeText';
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
  if (!runner || selectedId === undefined || !actions[selectedId] || actions[selectedId].content !== command) throw new Error(runtimeText('指令已失效，请重新打开当前项目后重试。', 'This command is no longer valid. Reopen the current project and retry.'));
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
  const project = workbenchStore.siteUUID;
  const repairing = workbenchStore.fixProblems.get();
  while (workbenchStore.nowEndingStreaming) {
    await new Promise(resolve => setTimeout(resolve, 50));
    if (workbenchStore.siteUUID !== project) return;
  }
  if (workbenchStore.siteUUID !== project) return;
  const commands = Object.entries(runner.actions.get()).filter(([, action]: any) => ['shell', 'start'].includes(action.type));
  const startsPreview = (action: any) => action.type === 'start' || /\bnpm\s+(?:run\s+(?:dev|start|serve|preview)|start)\b/.test(action.content);
  // Preserve the commands the model actually returned, with their original IDs.
  // Do not manufacture install/start actions for file-only repair responses.
  if (project && commands.some(([, action]) => startsPreview(action))) {
    const content = commands.map(([, action]: any) => `<kiwiAction type="${action.type}">${action.content}</kiwiAction>`).join('\n');
    await saveProjectCommands(project, getHistoryCommands([{role:'assistant',content}]));
  }
  // A missing installation may have been appended after a model's start action.
  // Execute prerequisites first without renumbering or replacing any action IDs.
  const priority = (action: any) => /^(?:npm|pnpm|yarn|bun)\s+(?:install|ci|i|add)\b/.test(action.content.trim()) ? 0 : startsPreview(action) ? 2 : 1;
  const executionOrder = [...commands].sort(([, a], [, b]) => priority(a) - priority(b));
  for (const [actionId, action] of executionOrder as Array<[string, any]>) {
    if (workbenchStore.siteUUID !== project) return;
    // verifyRepair independently builds first and then starts the preview.
    if (repairing && startsPreview(action)) continue;
    workbenchStore.runAction({messageId, artifactId:'commands', actionId, action:{type:action.type, content:action.content}});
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
