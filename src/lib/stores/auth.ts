import { atom, map } from 'nanostores';

/**
 * 开源版：无账号体系。
 * 保留最小 authStore 供 UI 读取（始终为未登录/无会员状态），
 * 其余账号/会员/充值/订单相关状态与操作均为空实现（no-op），
 * 仅用于保证删除商业组件后其余代码仍可正常编译运行。
 */

/* -------------------- 最小核心状态 -------------------- */

export const authStore = map<{
  window: 'web' | 'app';
  token: string | null;
  refreshToken: string | null;
  userinfo: any;
}>({
  window: 'web',
  token: null,
  refreshToken: null,
  userinfo: null,
});

export const permissionStore = map<Record<string, any>>({});

/* -------------------- 商业相关原子（占位） -------------------- */

export const signStatus = atom(false);
export const isUserInfoFetched = atom(false);
export const inviteCode = atom('');
export const sourceWebUrl = atom('');
export const currentChatInfo = atom<any>(null);
export const usersReturnVisible = atom(false);
export const rechargeFromSide = atom(false);
export const rechargeVisible = atom(false);
export const rechargeTabValue = atom('');
export const rechargeProduct = atom<any>(null);
export const rechargeAmountType = atom('');
export const insufficientVisible = atom(false);
export const taskVisible = atom(false);
export const taskInformations = atom<any>(null);
export const generatorType = atom('');
export const memberShipVisible = atom(false);
export const memberShipType = atom('');
export const tipVisible = atom(false);
export const tipType = atom('');
export const userCenterOpen = atom(false);
export const userCenterType = atom('');
export const shareVisible = atom(false);
export const shareProjectVisible = atom(false);
export const generatorAppVisible = atom(false);
export const generatorAppListVisible = atom(false);
export const generatorAppTooltipVisible = atom(false);
export const generatorAppTooltipText = atom('');
export const generatorAppNoticeNums = atom(0);
export const caseVisible = atom(false);
export const stepVideoVisible = atom(false);
export const BindQrcodeVisible = atom(false);
export const bindQrcodeInfo = atom<any>(null);
export const autoFixProblemVisible = atom(false);
export const autoFixProblemNums = atom(0);
export const isBindWechatVisible = atom(false);
export const appletCallback = atom<any>(null);
export const isAppletVisible = atom(false);
export const unSubscriptionsVisible = atom(false);
export const isSubscriptionCancel = atom(false);
export const riskOpenVisible = atom(false);
export const deployVisible = atom(false);
export const backupVisible = atom(false);
export const projectLimitVisible = atom(false);
export const projectLimitMessage = atom('');
export const projectViewLimit = atom<any>(null);
export const projectViewLimitVisible = atom(false);
export const tyCloudVisible = atom(false);
export const tyCloudTicket = atom<any>(null);

/* -------------------- no-op 操作 -------------------- */

export function setToken(_token: string) {}
export function setRefreshToken(_token: string) {}
export function clearAuthInfo() {}
export function setWindowType(_type: string) {}
export function setGeneratorType(_type: string) {}
export function setTaskViaible(_v: boolean) {}
export function updateTaskInformations(_info: any) {}
export function updatCurrentChatInfo(_info: any) {}
export function updateCurrentChatInfo(_info: any) {}
export function setMemberShipType(_type: string) {}
export function setMemberShipVisible(_v: boolean) {}
export function setRechargeVisible(_v: boolean) {}
export function setRechargeTabValue(_v: any) {}
export function setRechargeProduct(_p: any) {}
export function setRechargeAmountType(_s: string) {}
export function setRechargeFromSide(_v: boolean) {}
export function updateRechargeFromSide(_v: boolean) {}
export function setRechargeTypeString(_s: string) {}
export function setShareVisible(_v: boolean) {}
export function setShareProjectVisible(_v: boolean) {}
export function setGeneratorAppVisible(_v: boolean) {}
export function setGeneratorAppListVisible(_v: boolean) {}
export function setGeneratorAppTooltipVisible(_v: boolean) {}
export function updateGeneratorAppTooltipText(_t: string) {}
export function updateGeneratorAppNoticeNums(_n: number) {}
export function setCaseVisible(_v: boolean) {}
export function updateCaseVisible(_v: boolean) {}
export function setStepVideoVisible(_v: boolean) {}
export function updateStepVideoVisible(_v: boolean) {}
export function setBindQrcodeVisible(_v: boolean) {}
export function setUnSubscriptionsVisible(_v: boolean) {}
export function setIsSubscriptionCancel(_v: boolean) {}
export function setRiskOpenVisible(_v: boolean) {}
export function setDeployVisible(_v: boolean) {}
export function setBackupVisible(_v: boolean) {}
export function setProjectLimitVisible(_v: boolean) {}
export function setProjectLimitMessage(_m: string) {}
export function setProjectViewLimit(_v: any) {}
export function setProjectViewLimitVisible(_v: boolean) {}
export function setTYCloudVisible(_v: boolean) {}
export function setTYCloudTicket(_t: any) {}
export function setAppletCallback(_cb: any) {}
export function setIsAppletVisible(_v: boolean) {}
export function setIsBindWechatVisible(_v: boolean) {}
export function setTipType(_t: string) {}
export function setTipVisible(_v: boolean) {}
export function setInsufficientVisible(_v: boolean) {}
export function setUsersReturnVisible(_v: boolean) {}
export function updateInviteCode(_code: string) {}
export function updateSourceWebUrl(_url: string) {}
export function updateSignStatus(_v: boolean) {}
export function updateUserCenterOpen(_v: boolean) {}
export function updateUserCenterType(_t: string) {}
export function updateAutoFixProblemVisible(value: boolean) { autoFixProblemVisible.set(value); }
export function updateAutoFixProblemNums(value: number) { autoFixProblemNums.set(value); }
export function checkSubscriptionStatus() {}

/* -------------------- no-op 异步接口 -------------------- */

export async function fetchCurrentUserTokens() {
  return { code: 200, data: { tokens: 0 } };
}

export async function fetchPermission() {
  return { code: 200, data: {} };
}

export async function fetchCurrentUserInfo() {
  return { code: 200, data: null };
}

export async function fetchInviteInfo() {
  return { code: 200, data: null };
}

export async function fetchQrcodeInfoToToken() {
  return { code: 200, data: null };
}
