export const parseIrregularJSON = (str: string) => {
  try {
    // 尝试直接解析，若为规范的 JSON 字符串可直接解析
    return JSON.parse(str);
  } catch (error) {
    // 替换单引号为双引号
    str = str.replace(/'/g, '"');
    // 为没有引号的键名添加双引号
    str = str.replace(/([{,]\s*)([^"'\s]+)(\s*:)/g, '$1"$2"$3');
    // 移除多余的逗号
    str = str.replace(/,\s*([}\]])/g, '$1');
    // 先对已有的转义字符 \ 前面多添加一个 \
    str = str.replace(/\\/g, '\\\\');

    try {
      return JSON.parse(str);
    } catch (newError) {
      console.info('newLine =', str);
      console.error('解析仍然失败:', newError);
      return null;
    }
  }
}