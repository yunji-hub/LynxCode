/**
 * 开源版：后端已移除。
 * 以下接口均为空实现，返回默认值，使前端在无后端情况下可正常编译与运行。
 * 核心 AI 生成已改走本地模型（src/lib/llm.ts），终端改走本地执行服务（src/utils/shell.ts）。
 */

const ok = (data: any = {}) => Promise.resolve({ code: 200, data, message: '' });

/** 已由本地模型替代；保留空实现避免残留调用点崩溃 */
export const chatInProjectOperation = async (_type: string, _data: any, _options?: any): Promise<Response> => {
  return new Response('', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};

export const chatXHROperation = async (_data: any): Promise<any> => ({ url: '' });

export const fetchChat = ok;
export const websiteFileSystemInfo = ok;
export const websiteOperationByFork = ok;
export const websiteOperationByBack = ok;
export const executeCommandFetch = ok;

export const createChatProject = ok;
export const getPublicProjectList = ok;
export const updateProjectPics = ok;
export const updateChatProject = ok;
export const getChatProjectInfoById = ok;
export const deleteChatProject = ok;
export const deleteAllChatProject = ok;
export const getChatProjectList = () => Promise.resolve({ code: 200, data: { list: [], total: 0 }, message: '' });
export const createGetNewProjectUUID = ok;

export const advertisementList = () => Promise.resolve({ code: 200, data: [], message: '' });

export const backupTeachHeartBeat = ok;
export const sendPreviewSuccess = ok;
export const deployMentIntentionPost = ok;

export const createGeneratorTask = ok;
export const getGeneratorList = ok;
export const putGeneratorStatus = ok;

export const getPayProductList = ok;
export const createPayOrder = ok;
export const checkPayOrderStatus = ok;
export const createPayOrderLocales = ok;
export const checkPayOrderLocalesStatus = ok;
export const payOrderRecordList = ok;
export const getPayProductV2List = ok;
export const createPayOrderV2 = ok;
export const createSubcriptionOrder = ok;
export const checkSubcriptionLocalesStatus = ok;
export const deleteSubscriptionLocales = ok;
export const checkSubscriptionLocalesStatus = ok;
export const checkSubscriptionHighestLocales = ok;

export const getAppletQrcode = ok;
export const createExperienceQrcode = ok;
export const getAppletGeneratorList = ok;
export const getFormalQrStatus = ok;
export const getFormalAuthorizeUrl = ok;
export const getFormalSubmitAudit = ok;
export const getFormalReSubmitAudit = ok;
export const getFormalRedoSubmitAudit = ok;
export const getFormalRelease = ok;

export const getMemberStatus = ok;
export const checkMemberStatusReminder = ok;
export const getProjectAndUserCount = ok;
export const getProjectLimit = ok;
