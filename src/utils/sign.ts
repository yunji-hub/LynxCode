import { fromPairs, sortBy, toPairs } from 'lodash';

// 签名密钥通过环境变量注入，开源仓库仅提供 mock 默认值
export const AppKey = import.meta.env.VITE_APP_KEY || 'mock-app-key';
export const AppSercret = import.meta.env.VITE_APP_SECRET || 'mock-app-secret';
export const salt = import.meta.env.VITE_APP_SALT || 'mock-salt';

// 随机串
export const getNonce = () => {
  return Math.random().toString(36).substring(2, 12);
};

/**
 * 对象重新排序
 * @param {*} obj
 * @returns
 */
export const sortObjASCII = (data: any) => {
  const jsonString = JSON.stringify(data);
  const obj = JSON.parse(jsonString);
  let arr = Object.keys(obj).sort();
  if (arr.length === 0) {
    return {};
  }
  let sortObj: any = {};
  for (let ii in arr) {
    sortObj[arr[ii]] = obj[arr[ii]];
  }
  return sortObj;
};

// 数组按照ASCII 排序
export const sortArrayByASCII = (arr: any[]) => {
  return arr.sort((a, b) => {
    // 将字符串转换为ASCII码，然后比较第一个不相等的字符的ASCII值
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      let codeA = a.charCodeAt(i);
      let codeB = b.charCodeAt(i);
      if (codeA !== codeB) {
        return codeA - codeB;
      }
    }
    // 如果所有对应位置的ASCII值都相等，则较短的字符串应排在前面
    return a.length - b.length;
  });
};

/**
 * 将嵌套对象扁平化为一个新对象，其中嵌套属性通过点号连接键名来表示。
 * 例如，对于对象 { a: { b: { c: 1 } } }，扁平化后的新对象为 { 'a.b.c': 1 }。
 * 如果属性值是数组，数组的每个元素也将被扁平化，并通过索引连接键名来表示。
 * 例如，对于对象 { d: [1, { e: 2 }] }，扁平化后的新对象为 { 'd.0': 1, 'd.1.e': 2 }。
 *
 * @param {Object} obj - 待扁平化的对象。
 * @param {string} prefix - 当前对象的键名前缀，用于构建扁平化后的键名。
 * @returns {Object} - 扁平化后的新对象。
 */
export const flattenObject = (obj: any, prefix = '') => {
  let result: any = {};

  for (const key in obj) {
    if (!obj.hasOwnProperty(key)) continue;

    const newKey = prefix ? `${prefix}.${key}` : key;

    if (Array.isArray(obj[key])) {
      // 处理数组，将每个元素转换为键值对，如 "d.0", "d.1"...
      obj[key].forEach((item, index) => {
        if (typeof item === 'object' && item !== null) {
          // 如果数组元素是对象，则递归处理
          Object.assign(result, flattenObject(item, `${newKey}[${index}]`));
        } else {
          result[newKey + `[${index}]`] = item;
        }
      });
    } else if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
      // 处理嵌套对象，递归调用
      Object.assign(result, flattenObject(obj[key], newKey));
    } else {
      // 处理基本类型值
      if (obj[key] == 0) {
        result[newKey] = obj[key];
      } else if (obj[key] === null) {
        result[newKey] = 'null';
      } else if (obj[key] === undefined) {
        // result[newKey] = 'null';
      } else {
        if (obj[key]) {
          if (typeof obj[key] === 'string') {
            if (obj[key].length <= 500) {
              result[newKey] = obj[key];
            }
          } else {
            result[newKey] = obj[key];
          }
        }
      }
    }
  }

  return result;
};

class SignUtil {
  static flattenAndSortJson (map: any, sortedMap: any, parentKey = '') {
    let newMap = sortObjASCII(map);
    Object.keys(newMap).forEach(key => {
      const newKey = parentKey ? `${parentKey}.${key}` : key;
      const value = newMap[key];
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        this.flattenAndSortJson(value, sortedMap, newKey);
      } else if (Array.isArray(value)) {
        this.flattenAndSortList(value, sortedMap, newKey);
      } else if (value === undefined) {
        // sortedMap.set(newKey, '');
      } else if (value === null) {
        sortedMap.set(newKey, 'null');
      } else if (this.isLengthValid(value.toString())) {
        sortedMap.set(newKey, value.toString());
      }
    });
  }

  static flattenAndSortList (list: any, sortedMap: any, parentKey: any) {
    let newList = [];
    if (typeof list[0] !== 'object' && list[0] === null) {
      newList = sortArrayByASCII(list);
    } else {
      newList = list;
    }
    
    newList.forEach((item: any, index: number | string) => {
      const key = `${parentKey}[${index}]`;
      if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
        this.flattenAndSortJson(item, sortedMap, key);
      } else if (Array.isArray(item)) {
        this.flattenAndSortList(item, sortedMap, key);
      } else if (this.isLengthValid(item.toString())) {
        sortedMap.set(key, item.toString());
      }
    });
  }

  static isLengthValid (input: string) {
    return input.length <= 500;
  }

  static getSignString (signSortMap: any) {
    // const sortedMap = new Map();
    // this.flattenAndSortJson(signSortMap, sortedMap);
    
    // const keyValues = fromPairs(sortBy(toPairs(sortedMap), 0));

    let result = '';
    // for (const [key, value] of sortedMap.entries()) {
    //   result += `${key}=${value}&`;
    // }
    // for (const [key, value] of Object.entries(keyValues)) {
    //   result += `${key}=${value}&`;
    // }

    const resultMap = flattenObject(signSortMap);
    const keyValues = fromPairs(sortBy(toPairs(resultMap), 0));
    for (const [key, value] of Object.entries(keyValues)) {
      result += `${key}=${value}&`;
    }

    return result.slice(0, -1); // Remove the trailing '&'
  }
}

export const signHeaders = () => {
  
}

export {
  SignUtil
};
