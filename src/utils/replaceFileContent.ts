import { isArguments } from 'lodash';
import { findFontSize, findFontWeight, findColors, findRadius, findRadiusValue, findRadiusLabel } from './attrs';
import { twMerge } from 'tailwind-merge'

export const replaceClassAndContent = (
  content: string,
  start: string,
  end: string,
  newClassName: string,
  oldTextContent: any,
  newTextContent: any,
  imgSrc: any,
  isMap: boolean = false,
  elementType: string,
  newSvgSrc: string | null = null,
  pluginLanguage = 'react',
  isDeleted: boolean = false,
  editedStyles: string = "",
) => {
  const lines = content.split('\n');
  const offset = (position: string) => {
    const [line, column] = position.split(':').map(Number);
    if (!Number.isInteger(line) || line < 1 || line > lines.length || column < 0) throw new Error('Invalid source position');
    return lines.slice(0, line - 1).reduce((sum, value) => sum + value.length + 1, 0) + column;
  };
  const from = offset(start), to = offset(end);
  if (to <= from) throw new Error('Invalid source range');
  let fragment = content.slice(from, to);
  if (!fragment.startsWith('<')) throw new Error('Source changed; reload preview before editing');
  if (isDeleted) return content.slice(0, from) + content.slice(to);
  const quote = (value: string) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/{/g, '&#123;').replace(/}/g, '&#125;');
  if (elementType === 'svg' && newSvgSrc) {
    fragment = `<img src="${quote(newSvgSrc)}" className="${quote(newClassName || '')}" />`;
  } else {
    const openingEnd = fragment.indexOf('>');
    let opening = fragment.slice(0, openingEnd + 1);
    const attr = pluginLanguage === 'react' ? 'className' : 'class';
    const pattern = new RegExp(`\\s${attr}=("[^\"]*"|'[^']*')`);
    if (newClassName !== undefined) {
      if (new RegExp(`\\s${attr}=\\{`).test(opening)) throw new Error('Dynamic class expressions cannot be edited directly');
      if (pattern.test(opening)) opening = opening.replace(pattern, ` ${attr}="${quote(newClassName)}"`);
      else opening = opening.replace(/\s*\/?>$/, match => ` ${attr}="${quote(newClassName)}"${match}`);
    }
    if (imgSrc) {
      if (/\ssrc=\{/.test(opening)) throw new Error('Dynamic image sources cannot be edited directly');
      opening = opening.replace(/\ssrc=("[^\"]*"|'[^']*')/, ` src="${quote(imgSrc)}"`);
    }
    if (editedStyles) {
      if (/\sstyle=/.test(opening)) throw new Error('This element already has inline styles; edit its source instead');
      const styleObject = Object.fromEntries(editedStyles.split(';').filter(Boolean).map(rule => {
        const colon = rule.indexOf(':');
        return [rule.slice(0, colon).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), rule.slice(colon + 1).trim()];
      }));
      opening = opening.replace(/\s*\/?>$/, match => ` style={${JSON.stringify(styleObject)}}${match}`);
    }
    let tail = fragment.slice(openingEnd + 1);
    if (!isMap && elementType === 'text' && newTextContent !== undefined) {
      const closing = tail.lastIndexOf('</');
      if (closing >= 0 && !/[<{]/.test(tail.slice(0, closing))) tail = quote(newTextContent) + tail.slice(closing);
    }
    fragment = opening + tail;
  }
  return content.slice(0, from) + fragment + content.slice(to);
};

// 新增函数：删除包裹当前元素的父级元素
const deleteElement = (content: string, start: string, end: string): string => {
  const lines = content.split('\n');
  const [startLine, startChar] = start.split(':').map(Number);
  const [endLine, endChar] = end.split(':').map(Number);
  const startIndex = startLine - 1;
  const endIndex = endLine - 1;

  // 获取当前元素的文本内容
  let currentElementContent = '';
  if (startLine === endLine) {
    currentElementContent = lines[startIndex].slice(startChar, endChar);
  } else {
    const targetLines = lines.slice(startIndex, endIndex + 1);
    targetLines[0] = targetLines[0].slice(startChar);
    targetLines[targetLines.length - 1] = targetLines[targetLines.length - 1].slice(0, endChar);
    currentElementContent = targetLines.join('\n');
  }

  // 分析当前元素类型，找到对应的开始和结束标签
  const elementMatch = currentElementContent.match(/^<([a-zA-Z][a-zA-Z0-9]*)(\s|>)/);
  if (!elementMatch) {
    // 如果不是元素开始标签，可能是文本节点，需要找到包裹它的父元素
    return deleteParentElement(content, startIndex, endIndex, lines);
  }

  const tagName = elementMatch[1];
  return deleteElementByTag(content, startIndex, endIndex, tagName, lines);
};

// 辅助函数：根据标签名删除元素
const deleteElementByTag = (
  content: string,
  startIndex: number,
  endIndex: number,
  tagName: string,
  lines: string[],
): string => {
  let elementStartIndex = startIndex;
  let elementEndIndex = endIndex;

  // 向上查找开始标签
  for (let i = startIndex; i >= 0; i--) {
    if (new RegExp(`<${tagName}(\\s|>|/)`).test(lines[i])) {
      elementStartIndex = i;
      break;
    }
  }

  // 向下查找结束标签
  const endTag = `</${tagName}>`;
  for (let i = Math.max(endIndex, elementStartIndex); i < lines.length; i++) {
    if (lines[i].includes(endTag)) {
      elementEndIndex = i;
      break;
    }
  }

  // 删除整个元素
  const newLines = [...lines.slice(0, elementStartIndex), ...lines.slice(elementEndIndex + 1)];

  return newLines.join('\n');
};

// 辅助函数：删除父级元素（用于文本节点）
const deleteParentElement = (content: string, startIndex: number, endIndex: number, lines: string[]): string => {
  // 向上查找最近的开始标签
  let parentStartIndex = startIndex;
  let parentTagName = '';

  for (let i = startIndex; i >= 0; i--) {
    const line = lines[i];
    const tagMatch = line.match(/<([a-zA-Z][a-zA-Z0-9]*)(\s|>)/);
    if (tagMatch) {
      parentStartIndex = i;
      parentTagName = tagMatch[1];
      break;
    }
  }

  if (!parentTagName) {
    // 如果找不到父元素，直接删除文本范围
    const newLines = [...lines.slice(0, startIndex), ...lines.slice(endIndex + 1)];
    return newLines.join('\n');
  }

  // 向下查找对应的结束标签
  return deleteElementByTag(content, parentStartIndex, endIndex, parentTagName, lines);
};

// 分类处理类字符串
export const classify = (classStr: string) => classStr.trim().split(/\s+/).filter(Boolean);

export const mergeTailwindClasses = (oldClassStr: string, newClassStr: string) => {
  if (!newClassStr || newClassStr.length === 0) return oldClassStr;

  // 更精确的冲突规则
  const conflictRules: any = {
    m: {
      m: ['m-', 'mt-', 'mb-', 'ml-', 'mr-', 'mx-', 'my-'],
      mx: ['mx-', 'ml-', 'mr-'],
      my: ['my-', 'mt-', 'mb-'],
      mt: ['mt-', 'my-'],
      mb: ['mb-', 'my-'],
      ml: ['ml-', 'mx-'],
      mr: ['mr-', 'mx-'],
    },
    p: {
      p: ['p-', 'pt-', 'pb-', 'pl-', 'pr-', 'px-', 'py-'],
      px: ['px-', 'pl-', 'pr-'],
      py: ['py-', 'pt-', 'pb-'],
      pt: ['pt-', 'py-'],
      pb: ['pb-', 'py-'],
      pl: ['pl-', 'px-'],
      pr: ['pr-', 'px-'],
    },
    w: {
      w: ['w', 'w-auto', 'w-full'],
    },
    h: {
      h: ['h', 'h-auto', 'h-full'],
    },
  };

  // 获取类前缀（带连字符）
  const getClassPrefix = (cls: string) => {
    // 处理带方括号的类（如 py-[10px]）
    if (cls.includes('[')) {
      const base = cls.split('[')[0];
      return base.endsWith('-') ? base : `${base}-`;
    }

    const parts = cls.split('-');
    if (parts.length < 2) return null;
    return `${parts[0]}-`;
  };

  const oldClasses = classify(oldClassStr);
  const newClasses = classify(newClassStr);

  // 收集需要移除的旧类前缀
  const prefixesToRemove = new Set<string>();

  for (const cls of newClasses) {
    const prefix = getClassPrefix(cls);
    if (!prefix) continue;

    // 处理 margin/padding 冲突
    if (prefix.startsWith('m') || prefix.startsWith('p')) {
      const type = prefix[0] as 'm' | 'p';
      const key = prefix.replace('-', '');

      if (conflictRules[type]?.[key]) {
        conflictRules[type][key].forEach((p: any) => prefixesToRemove.add(p));
      }
    }
    // 处理颜色类冲突（text-和bg-）
    else if (prefix === 'text-' || prefix === 'bg-') {
      prefixesToRemove.add(prefix);
    }
  }

  // 过滤旧类（保留不冲突的）
  const filteredOldClasses = oldClasses.filter((cls) => {
    const prefix = getClassPrefix(cls);
    if (!prefix) return true;

    // 不移除文本大小类（如text-xl）
    if (prefix === 'text-' && /^text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)$/.test(cls)) {
      return true;
    }

    return !prefixesToRemove.has(prefix);
  });

  // 合并结果（新类始终在最后）
  return [...filteredOldClasses, ...newClasses].join(' ');
};

export const mergeTailwindClassesOld = (oldClassStr: string, newClassStr: string) => {
  if (!newClassStr || newClassStr.length === 0) return oldClassStr;

  const conflictRules: any = {
    m: {
      m: ['m', 'mt', 'mb', 'ml', 'mr', 'mx', 'my'],
      mx: ['ml', 'mr'],
      my: ['mt', 'mb', 'my'],
    },
    p: {
      p: ['p', 'pt', 'pb', 'pl', 'pr', 'px', 'py'],
      px: ['pl', 'pr'],
      py: ['pt', 'pb', 'py'],
    },
    w: {
      w: ['w', 'w-auto', 'w-full'],
    },
    h: {
      h: ['h', 'h-auto', 'h-full'],
    },
  };

  const regexGroups: any = {
    text: /^text-(.+)$/,
    bg: /^bg-(.+)$/,
  };

  // 提取 m*/p* 前缀（如 my、mt）
  const getPaddingMarginPrefix = (cls: string) => {
    const match = cls.match(/^(m[trblxy]?|p[trblxy]?)-/);
    return match?.[1] || null;
  };

  // 提取颜色类 basePrefix（如 text、bg）
  const getColorPrefix = (cls: string) => {
    for (const key in regexGroups) {
      if (regexGroups[key].test(cls)) return key;
    }
    return null;
  };

  const oldClasses = classify(oldClassStr);
  const newClasses = classify(newClassStr);

  // 收集 newClassStr 中的前缀
  const pmPrefixesToRemove = new Set(); // padding / margin
  const colorPrefixesToRemove = new Set(); // text / bg

  for (const cls of newClasses) {
    const pmPrefix = getPaddingMarginPrefix(cls);
    if (pmPrefix) {
      const type = pmPrefix[0]; // 'm' or 'p'
      const conflictList = conflictRules[type]?.[pmPrefix];
      if (conflictList) {
        for (const p of conflictList) pmPrefixesToRemove.add(p);
      }
    }

    const colorPrefix = getColorPrefix(cls);
    if (colorPrefix) {
      colorPrefixesToRemove.add(colorPrefix);
    }
  }

  // 过滤 old class
  const cleanedOld = oldClasses.filter((cls) => {
    const pmPrefix = getPaddingMarginPrefix(cls);
    if (pmPrefix && pmPrefixesToRemove.has(pmPrefix)) return false;

    const colorPrefix = getColorPrefix(cls);
    if (colorPrefix && colorPrefixesToRemove.has(colorPrefix)) return false;

    return true;
  });

  return [...cleanedOld, ...newClasses].join(' ');
};

export function getEffectiveAttrs(
  elementId: string,
  oldElementAttrs: Record<string, any>,
  newElementAttrs: Record<string, any>,
) {
  const origin = oldElementAttrs[elementId];
  const edited = newElementAttrs?.[elementId] ?? {};

  const tagName = origin?.tagName || '';
  const attributes = origin?.attributes || {};
  const svgElementText = origin?.svgElementText || '';
  const newImgSrc = edited?.src || '';
  const newBgSrc = edited?.newBgSrc || '';
  const newSvgSrc = edited?.newSvgSrc || '';
  const changeClassName = edited?.changeClassName || '';
  const isEdit = edited?.isEdit || false;
  const rawContext = attributes['data-plugin-component-context'] || '';
  const isSvg = attributes['data-plugin-is-svg'];
  const rawText = attributes['data-plugin-tag-content'] || '';
  const hasChildren = attributes['data-plugin-has-element-children'] || 'false';
  const decodedText = decodeURIComponent(rawText);
  const isNewText = 'elementText' in edited;
  const isMap = origin.attributes['data-plugin-element-map'] || false;
  const isChart = origin?.isChart || false;
  const pluginLanguage = origin.attributes['data-plugin-language'] || 'react';

  let JSONContext: any = {};
  try {
    JSONContext = JSON.parse(decodeURIComponent(rawContext));
  } catch (error) {}

  let elementType = 'element';
  if (hasChildren === 'false' || !hasChildren) {
    if (tagName.toLowerCase() === 'img') {
      elementType = 'img';
    } else {
      elementType = 'text';
    }
  }
  if (isSvg === 'true' || tagName.toLowerCase() === 'svg') {
    elementType = 'svg';
  }

  let imgSrc = '';
  let imgWidth = 0;
  let imgHeight = 0;
  if (elementType === 'img') {
    imgSrc = newImgSrc || origin.attributes.src;
    imgWidth = origin.attributes.displayWidth || 0;
    imgHeight = origin.attributes.displayHeight || 0;
  } else if (elementType === 'svg') {
    imgWidth = origin.attributes.width || 0;
    imgHeight = origin.attributes.height || 0;
  }

  let bgImgSrc = '';
  if (JSONContext.className) {
    const bgImgMatch = JSONContext.className.match(/\bbg-\[url\((.+?)\)\]/);
    if (bgImgMatch) bgImgSrc = bgImgMatch[1];
  }

  return {
    tagName,
    className: origin?.className || '', // 原始元素的 className
    newClassName: edited.newClassName ?? '', // 修改过的className
    changeClassName, // 记录新修改的class
    elementText: isNewText ? edited.elementText : decodedText,
    decodedText,
    styles: edited.styles ?? '',
    elementType,
    src: imgSrc,
    bgImgSrc, // 旧的背景图片,
    newBgSrc, // 新的背景图片
    newSvgSrc, // svg图片
    ...(['img', 'svg'].includes(elementType) && {
      imgWidth: parseInt(String(imgWidth), 10),
      imgHeight: parseInt(String(imgHeight), 10),
    }),
    svgElementText,
    isMap,
    isChart,
    rawContext,
    hasChildren,
    isEdit,
    pluginLanguage,
  };
}

export function getCurrmentAttrs(element: any) {
  const tagName = element?.tagName || '';
  const newImgSrc = element?.attributes?.src || '';
  const rawText = element?.attributes['data-plugin-tag-content'] || '';
  const isMap = element.attributes['data-plugin-element-map'] || false;
  const hasChildren = element.attributes['data-plugin-has-element-children'] || false;

  let obj: any = { tagName, isMap, hasChildren };
  if (newImgSrc) {
    obj.src = newImgSrc;
  }
  if (rawText) {
    obj.elementText = decodeURIComponent(rawText);
  } else {
    obj.elementText = '';
  }
  if (hasChildren === 'false' || !hasChildren) {
    obj.hasChildren = false;
  } else {
    obj.hasChildren = true;
  }

  return obj;
}

export function parseTailwindClasses(classStr: string) {
  const result: any = {
    mx: 0,
    my: 0,
    px: 0,
    py: 0,
    w: 0,
    h: 0,
    fontSize: '',
    fontWeight: '',
    borderRadius: '',
    fillColor: '',
    textColor: '',
    borderColor: '',
    borderStyle: '',
    borderWidth: 0,
    bgImgUrl: '',
  };

  // 数值类（形如 mx-[12px]）
  const distancePattern = /(\b(?:mx|my|px|py|w|h)-\[(\d+)px])/g;
  let match;
  while ((match = distancePattern.exec(classStr))) {
    const key = match[1].split('-[')[0];
    result[key] = parseInt(match[2], 10);
  }

  // 字体大小，如 text-sm, text-xl
  const fontSizeMatch = classStr.match(/\btext-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)\b/);
  if (fontSizeMatch) result.fontSize = fontSizeMatch[1];

  // 字体粗细，如 font-bold、font-normal
  const fontWeightMatch = classStr.match(
    /\bfont-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/,
  );
  if (fontWeightMatch) result.fontWeight = fontWeightMatch[1];

  // 边角圆角，如 rounded-md、rounded-full
  const borderRadiusMatch = classStr.match(/\brounded(?:-(none|sm|md|lg|xl|2xl|3xl|full))?\b/);
  if (borderRadiusMatch) {
    const findValue = findRadiusLabel(borderRadiusMatch[0]);
    result.borderRadius = findValue || 'None';
  }

  // 背景色，如 bg-red-500
  const fillColorMatch = classStr.match(/\bbg-([^\s]+)/);
  if (fillColorMatch) result.fillColor = fillColorMatch[0];

  // 文字颜色（排除 text-size 类）
  const textColorMatch = classStr.match(
    /\btext-(inherit|transparent|current|black|white|rose|pink|fuchsia|purple|violet|indigo|blue|sky|cyan|teal|emerald|green|lime|yellow|amber|orange|red|stone|neutral|gray|zinc|slate)(-\d{1,3})?(?:\/\d{1,3})?\b|\btext-\[(\#[0-9a-fA-F]{3,8}|[^[\]]+)\]/,
  );
  if (textColorMatch) result.textColor = textColorMatch[0];

  // 边框宽度，如 border-[1px]
  const borderWidthMatch = classStr.match(/\bborder-\[(\d+)px\]/);
  if (borderWidthMatch) result.borderWidth = parseInt(borderWidthMatch[1], 10);

  // 边框样式，如 border-solid|border-dashed|border-dotted|border-none
  const borderStyleMatch = classStr.match(/\bborder-(solid|dashed|dotted|none)\b/);
  if (borderStyleMatch) result.borderStyle = `border-${borderStyleMatch[1]}`;

  // 边框颜色，如 border-red-500 或 border-[#000]
  const borderColorMatch = classStr.match(
    /\bborder-(inherit|transparent|current|black|white|rose|pink|fuchsia|purple|violet|indigo|blue|sky|cyan|teal|emerald|green|lime|yellow|amber|orange|red|stone|neutral|gray|zinc|slate)(-\d{1,3})?(?:\/\d{1,3})?\b|\bborder-\[(#(?:[0-9a-fA-F]{3}){1,2}|#(?:[0-9a-fA-F]{4}){1,2}|(?:rgb|hsl)a?\(.*?\)|var\(.*?\))\]/,
  );
  if (borderColorMatch) result.borderColor = borderColorMatch[0];

  // 背景图片，如 bg-[url(...)]
  const bgImgMatch = classStr.match(/\bbg-\[url\((.+?)\)\]/);
  if (bgImgMatch) result.bgImgUrl = bgImgMatch[1];

  return result;
}

export const replaceClassName = (type: string, className: string, newClassName: string, value: string | number) => {
  const patterns: any = {
    fontSize: /^(text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|(\[\d+(\.\d+)?(px|rem|em|%|vh|vw)\])))$/,
    fontWeight: /^(font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black))$/,
    textColor:
      /text-(inherit|transparent|current|black|white|rose|pink|fuchsia|purple|violet|indigo|blue|sky|cyan|teal|emerald|green|lime|yellow|amber|orange|red|stone|neutral|gray|zinc|slate)(-\d{1,3})?(?:\/\d{1,3})?\b|\btext-\[(\#[0-9a-fA-F]{3,8}|[^[\]]+)\]/,
    fillColor: /bg-([^\s]+)/,
    my: /^(my-\[\d+px\])$/,
    mx: /^(mx-\[\d+px\])$/,
    py: /^(py-\[\d+px\])$/,
    px: /^(px-\[\d+px\])$/,
    borderRadius: /^(rounded|rounded-(none|sm|md|lg|xl|2xl|3xl|full|(?:\[.*\])))$/,
    w: /^(w-\[\d+px\])$/,
    h: /^(h-\[\d+px\])$/,
    borderColor:
      /\bborder-(inherit|transparent|current|black|white|rose|pink|fuchsia|purple|violet|indigo|blue|sky|cyan|teal|emerald|green|lime|yellow|amber|orange|red|stone|neutral|gray|zinc|slate)(-\d{1,3})?(?:\/\d{1,3})?\b|\bborder-\[(#(?:[0-9a-fA-F]{3}){1,2}|#(?:[0-9a-fA-F]{4}){1,2}|(?:rgb|hsl)a?\(.*?\)|var\(.*?\))\]/,
    borderStyle: /^(border-(solid|dashed|dotted|none))$/,
    borderWidth: /^(border-\[\d+px\])$/,
    bgUploadUrl: /\bbg-\[url\(.+?\)\]/,
  };

  // 分类处理类字符串
  const classifyArr = classify(className);
  const classifyNewArr = classify(newClassName);
  let arr = String(value).split('-');

  const newCls = classifyArr.filter((cls) => !patterns[type].test(cls));
  const newNewCls = classifyNewArr.filter((cls) => !patterns[type].test(cls));
  if (['my', 'mx', 'py', 'px', 'w', 'h'].includes(type)) {
    newCls.push(`${type}-[${value}px]`);
    newNewCls.push(`${type}-[${value}px]`);
  } else if (type === 'borderRadius') {
    let unit = findRadiusValue(value);
    newCls.push(`${unit}`);
    newNewCls.push(`${unit}`);
  } else if (type === 'fontSize') {
    newCls.push(`text-${value}`);
    newNewCls.push(`text-${value}`);
  } else if (type === 'fontWeight') {
    newCls.push(`font-${value}`);
    newNewCls.push(`font-${value}`);
  } else if (type === 'textColor') {
    let valueTemp = arr.length > 2 ? value : `${value}`;
    newCls.push(`${valueTemp}`);
    newNewCls.push(`${valueTemp}`);
  } else if (type === 'fillColor') {
    let valueTemp = arr.length > 2 ? value : `${value}`;
    const urlRegex = /\bbg-\[url\(.+?\)\]/;
    for (let i = newCls.length - 1; i >= 0; i--) {
      if (urlRegex.test(newCls[i])) newCls.splice(i, 1);
    }
    for (let i = newNewCls.length - 1; i >= 0; i--) {
      if (urlRegex.test(newNewCls[i])) newNewCls.splice(i, 1);
    }
    newCls.push(`${valueTemp}`);
    newNewCls.push(`${valueTemp}`);
  } else if (type === 'borderColor') {
    let valueTemp = arr.length > 2 ? value : `${value}`;
    newCls.push(`${valueTemp}`);
    newNewCls.push(`${valueTemp}`);
  } else if (type === 'borderStyle') {
    newCls.push(`border-${value}`);
    newNewCls.push(`border-${value}`);
  } else if (type === 'borderWidth') {
    newCls.push(`border-[${value}px]`);
    newNewCls.push(`border-[${value}px]`);
  } else if (type === 'bgUploadUrl') {
    newCls.push(`bg-[url(${value})]`);
    newNewCls.push(`bg-[url(${value})]`);
    const bgDefaults = ['bg-no-repeat', 'bg-center', 'bg-cover', 'bg-inherit'];
    bgDefaults.forEach((c) => {
      if (!newCls.includes(c)) newCls.push(c);
      if (!newNewCls.includes(c)) newNewCls.push(c);
    });
  }

  return {
    oldCls: newCls.join(' '),
    newCls: newNewCls.join(' '),
  };
};

export const buildStyleFromClass = (classes: string) => {
  let styles = '';
  let parsed: any = parseTailwindClasses(classes);
  for (const prefix in parsed) {
    if (prefix === 'mx') {
      Number(parsed[prefix]) > 0 && (styles += `margin-left: ${parsed[prefix]}px; margin-right: ${parsed[prefix]}px; `);
    } else if (prefix === 'my') {
      Number(parsed[prefix]) > 0 && (styles += `margin-top: ${parsed[prefix]}px; margin-bottom: ${parsed[prefix]}px; `);
    } else if (prefix === 'py') {
      Number(parsed[prefix]) > 0 &&
        (styles += `padding-top: ${parsed[prefix]}px; padding-bottom: ${parsed[prefix]}px; `);
    } else if (prefix === 'px') {
      Number(parsed[prefix]) > 0 &&
        (styles += `padding-left: ${parsed[prefix]}px; padding-right: ${parsed[prefix]}px; `);
    } else if (prefix === 'w') {
      Number(parsed[prefix]) > 0 && (styles += `width: ${parsed[prefix]}px; `);
    } else if (prefix === 'h') {
      Number(parsed[prefix]) > 0 && (styles += `height: ${parsed[prefix]}px; `);
    } else if (prefix === 'textColor') {
      if (parsed[prefix]) {
        const parts = parsed[prefix].split('-');
        let colorValue: string = '';
        if (parts[1].startsWith('[#')) {
          colorValue = parts[1].slice(1, -1);
        } else {
          colorValue = findColors(parsed[prefix].replace('text-', ''));
        }
        colorValue && (styles += `color: ${colorValue}; `);
      }
    } else if (prefix === 'fontSize') {
      const fontSize = findFontSize(parsed[prefix]);
      fontSize && (styles += `font-size: ${fontSize}px; `);
    } else if (prefix === 'borderRadius') {
      const radius = findRadius(parsed[prefix]);
      radius && (styles += `border-radius: ${radius}px; `);
    } else if (prefix === 'fontWeight') {
      const fontWeight = findFontWeight(parsed[prefix]);
      fontWeight && (styles += `font-weight: ${fontWeight}; `);
    } else if (prefix === 'fillColor') {
      if (parsed[prefix]) {
        const parts = parsed[prefix].split('-');
        let colorValue: string = '';
        if (parts[1].startsWith('[#')) {
          colorValue = parts[1].slice(1, -1);
        } else {
          colorValue = findColors(parsed[prefix].replace('bg-', ''));
        }
        colorValue && (styles += `background-color: ${colorValue};`);
      }
    } else if (prefix === 'borderWidth') {
      Number(parsed[prefix]) > 0 && (styles += `border-width: ${parsed[prefix]}px; `);
    } else if (prefix === 'borderStyle') {
      if (parsed[prefix]) {
        const styleVal = parsed[prefix].replace('border-', '');
        styles += `border-style: ${styleVal}; `;
      }
    } else if (prefix === 'borderColor') {
      if (parsed[prefix]) {
        const b = parsed[prefix];
        let colorValue: string = '';
        if (b.includes('-[')) {
          const inner = b.match(/\[(.+)\]/);
          colorValue = inner ? inner[1] : '';
        } else {
          colorValue = findColors(b.replace('border-', ''));
        }
        colorValue && (styles += `border-color: ${colorValue}; `);
      }
    } else if (prefix === 'bgImgUrl') {
      if (parsed[prefix]) {
        styles += `background: url(${parsed[prefix]}) no-repeat center center; `;
      }
    }
  }

  return styles;
};

const strOld = `import { Heart } from 'lucide-react'

function Header() {
  return (
    <header className="bg-white shadow-sm sticky top-0 z-50">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Heart className="h-8 w-8 text-orange-500" />
            <h1 className="text-2xl font-bold text-gray-800">狸花猫之家</h1>
          </div>
          <nav className="hidden md:flex space-x-6">
            <a href="#home" className="text-gray-600 hover:text-orange-500 transition-colors">首页</a>
            <a href="#features" className="text-gray-600 hover:text-orange-500 transition-colors">特征</a>
            <a href="#gallery" className="text-gray-600 hover:text-orange-500 transition-colors">图集</a>
            <a href="#care" className="text-gray-600 hover:text-orange-500 transition-colors">养护指南</a>
          </nav>
        </div>
      </div>
    </header>
  )
}

export default Header`;
const patch = {
  startLine: '9:12',
  endLine: '9:57',
  oldText: 'undefined',
  elementText: '',
  newClassNameSave: 'h-8 w-8 text-orange-500',
  isMap: false,
  elementType: 'svg',
  newSvgSrc:
    'https://source.example.com/example/lynx/1912106885873504258/2025/12/25/ceea22feb47f4e7b9f425b0de8dfe11b.png',
  isDeleted: false,
};
