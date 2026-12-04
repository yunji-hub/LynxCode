/**
 * 开源版：后端已移除。
 * 账号/OSS/验证码等接口均为空实现，返回默认值，使前端在无后端情况下可正常编译与运行。
 */

const ok = (data: any = null) => Promise.resolve({ code: 200, data, message: '' });

export const getCaptcha = ok;
export const getSMSCode = ok;
export const getSMSCodeV2 = ok;
export const userSignIn = ok;
export const getUserInfo = ok;
export const updateUserInfo = ok;
export const updateUserPhone = ok;
export const updateUserEmail = ok;
export const userSignOut = ok;
export const getUserInformations = ok;
export const getUserInviteInformation = ok;
export const userRefreshToken = ok;
export const getLocalesSignUrl = ok;
export const getPermission = ok;
export const getTASTEPermission = ok;
export const getOSSSetting = ok;
export const getOSSSettingV2 = ok;
export const getResourceList = ok;
export const deleteResourcees = ok;
export const addOssResource = ok;
export const getUserResourceInfo = ok;
export const userAuthInQrcode = ok;
export const userSignInQrcode = ok;
export const userSignQrcodeStatus = ok;
export const userBindInQrcode = ok;
export const userBindQrcodeStatus = ok;
export const getActivitySurveyResponse = ok;
export const submitActivitySurveyResponse = ok;
export const submitCodeDownloadRecord = ok;
export const tyCloudSignIn = ok;
export const tyCloudAuthToken = ok;
