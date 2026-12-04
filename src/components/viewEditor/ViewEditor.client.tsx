import { createPortal } from 'react-dom';
import { useStore } from '@nanostores/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { classNames } from '~/utils/classNames';
import { FonstSizeList, FonstWeightList, RadiusList, borderStyleList } from '~/utils/attrs';
import ViewButton from './ViewButton';
import InjectElementSelector from '../inject/Inject.Selector';
import InjectElementDraggableInput from '../inject/Inject.Input';
import InjectElementPopover from '../inject/Inject.Popover';

import { authStore } from '~/lib/stores/auth';
import { workbenchStore } from '~/lib/stores/workbench';

import { themeStore } from '~/lib/stores/theme';
import { motion } from 'framer-motion';

import ViewUpload from './ViewUpload';
import {
  newEditorElements,
  currentEditorElementId,
  iframePosition,
  oldEditorElements,
  injectElementPosition,
  pluginEditorLanguage,
} from '~/lib/stores/inject';
import {
  getEffectiveAttrs,
  parseTailwindClasses,
  replaceClassName,
  buildStyleFromClass,
} from '~/utils/replaceFileContent';

interface ViewEditorInjectProps {
  open: boolean;
  onClose: () => void;
}

const DIALOGWIDTH = 380;
const maxSize = 1024 * 1024 * 10;

export const ViewEditorInject = ({ open, onClose }: ViewEditorInjectProps) => {
  const { t } = useTranslation();

  const dialogRef = useRef<HTMLDivElement>(null);
  const changeNewClassNameRef = useRef<string>('');
  const boolInjectRef = useRef<boolean>(false);

  const auth = useStore(authStore);
  const theme = useStore(themeStore);
  const siteUUID = useStore(workbenchStore.site_uuid);
  const injectPosition: Object | null = useStore(injectElementPosition);
  const offsetPosition: Object | null = useStore(iframePosition);

  // 元素位置
  const [offset, setOffset] = useState({ left: 0, top: 0 });
  const [elementType, setElementType] = useState('');
  const [isMapElement, setIsMapElement] = useState<boolean>(false);

  // 元素信息内容
  const currentElement: any = useStore(currentEditorElementId); // * 当前选择的element
  const oldElementAttrs: any = useStore(oldEditorElements);
  const newElementAttrs: any = useStore(newEditorElements); // * 当前选择的element的属性集合

  const [elementClassName, setElementClassName] = useState<string>('');

  const [borderColor, setBorderColor] = useState<number | string>('');
  const [borderStyle, setBorderStyle] = useState<number | string>('');
  const [borderWidth, setBorderWidth] = useState<number | string>(0);
  const [marginX, setMarginX] = useState<number | string>(0);
  const [marginY, setMarginY] = useState<number | string>(0);
  const [paddingX, setPaddingX] = useState<number | string>(0);
  const [paddingY, setPaddingY] = useState<number | string>(0);
  const [fontSize, setFontSize] = useState<string | number>('');
  const [fontWeight, setFontWeight] = useState<string | number>('');
  const [borderRadius, setBorderRadius] = useState<string | number>('');
  const [fillColor, setFillColor] = useState<string | number>('');
  const [textColor, setTextColor] = useState<string | number>('');
  // 图片上传
  const [imgUrl, setImgUrl] = useState<string>('');
  const [uploadUrl, setUploadUrl] = useState<string>('');
  // svg 内容
  const [svgContent, setSvgContent] = useState<string>('');
  // 背景图片
  const [bgImgUrl, setBgImgUrl] = useState<string>('');
  const [bgUploadUrl, setBgUploadUrl] = useState<string>('');
  const [width, setWidth] = useState<string | number>(0);
  const [height, setHeight] = useState<string | number>(0);

  // 值改变
  const handleValueChange = (type: string, value: number | string) => {
    // 同步更新状态（如 marginX、marginY 等）
    if (type === 'mx') setMarginX(value);
    if (type === 'my') setMarginY(value);
    if (type === 'py') setPaddingY(value);
    if (type === 'px') setPaddingX(value);
    if (type === 'w') setWidth(value);
    if (type === 'h') setHeight(value);
    if (type === 'borderWidth') setBorderWidth(value);

    if (!boolInjectRef.current) return;
    const currentElementClass = elementClassName;
    const currentNewClass = changeNewClassNameRef.current;
    const { oldCls, newCls } = replaceClassName(type, currentElementClass, currentNewClass, value);
    setElementClassName(oldCls);
    changeNewClassNameRef.current = newCls;
  };

  // 计算元素位置
  const clacEditorPosition = async () => {
    if (injectPosition && offsetPosition) {
      const leftCalc = (injectPosition?.left || 0) + (offsetPosition?.left || 0) - DIALOGWIDTH - 20;
      const baseTop = (injectPosition?.top || 0) + (offsetPosition?.top || 0);
      await new Promise((resolve) => setTimeout(resolve, 100));
      const elHeight = dialogRef.current?.offsetHeight || 0;
      const viewportHeight = window.innerHeight || 0;
      const calcTop = baseTop + elHeight > viewportHeight ? Math.max(0, viewportHeight - elHeight - 8) : baseTop;
      const top = calcTop < 0 ? 0 : calcTop;
      const left = Math.max(8, Math.min(leftCalc, window.innerWidth - DIALOGWIDTH - 8));
      setOffset({ left, top });
    }
  };

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
    e.stopPropagation();

    const target = e.target as HTMLElement | null;
    const insideDialog = target ? (dialogRef.current?.contains(target) ?? false) : false;
    const insideViewEditorContainer = target?.closest?.('.viewEditorContainer') ? true : false;
    const isBody = target?.closest?.('body') ? true : false;
    const bodyHasPointerNone = (() => {
      const inline = document.body?.style?.pointerEvents === 'none';
      const computed = window.getComputedStyle(document.body || document.documentElement).pointerEvents === 'none';
      return inline || computed;
    })();
    if (open && !insideDialog && !insideViewEditorContainer && isBody && !bodyHasPointerNone) {
      onClose();
    }
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    clacEditorPosition();
  }, [open, injectPosition, offsetPosition]);

  useEffect(() => {
    if (!currentElement || !newElementAttrs || !oldElementAttrs) return;
    boolInjectRef.current = false;
    try {
      const attrs = getEffectiveAttrs(String(currentElement), oldElementAttrs, newElementAttrs);
      const {
        className,
        newClassName,
        changeClassName = '',
        elementType = '',
        src, // 图片地址
        bgImgSrc, // 旧的背景图片地址
        newBgSrc, // 新的背景图片地址
        isMap,
        isChart,
        newSvgSrc,
        imgHeight,
        imgWidth,
        pluginLanguage,
        svgElementText,
      } = attrs;

      setIsMapElement(isMap || isChart);
      setElementType(elementType);
      setImgUrl('');
      setUploadUrl('');
      setBgImgUrl('');
      setBgUploadUrl('');
      setSvgContent('');

      let mergeClassName = newClassName ? newClassName : className;
      setElementClassName(mergeClassName);
      changeNewClassNameRef.current = changeClassName;

      const parsed: any = parseTailwindClasses(mergeClassName);
      setMarginX(parsed.mx);
      setMarginY(parsed.my);
      setPaddingX(parsed.px);
      setPaddingY(parsed.py);
      setFontSize(parsed.fontSize);
      setFontWeight(parsed.fontWeight);
      setBorderRadius(parsed.borderRadius);
      setFillColor(parsed.fillColor);
      setTextColor(parsed.textColor);
      setBorderColor(parsed.borderColor);
      setBorderStyle(parsed.borderStyle);
      setBorderWidth(parsed.borderWidth);
      setWidth(parsed.w);
      setHeight(parsed.h);
      pluginEditorLanguage.set(pluginLanguage);

      // 普通图片
      if (src) {
        setImgUrl(src);
        setWidth(parsed.w ? parsed.w : imgWidth);
        setHeight(parsed.h ? parsed.h : imgHeight);
      }
      // svg图
      if (newSvgSrc) {
        setImgUrl(newSvgSrc);
      }
      if (elementType === 'svg') {
        setWidth(parsed.w ? parsed.w : imgWidth);
        setHeight(parsed.h ? parsed.h : imgHeight);
        setSvgContent(svgElementText || '');
      }
      // 背景图
      if (bgImgSrc) {
        setBgImgUrl(parsed.bgImgUrl);
      }
      if (newBgSrc) {
        setBgUploadUrl(newBgSrc);
      }
    } catch (e) {}
    setTimeout(() => {
      boolInjectRef.current = true;
    }, 20);
  }, [currentElement, newElementAttrs, oldElementAttrs]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (fontSize) {
      const { oldCls, newCls } = replaceClassName(
        'fontSize',
        elementClassName,
        changeNewClassNameRef.current,
        fontSize,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [fontSize]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (fontWeight) {
      const { oldCls, newCls } = replaceClassName(
        'fontWeight',
        elementClassName,
        changeNewClassNameRef.current,
        fontWeight,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [fontWeight]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (borderRadius) {
      const { oldCls, newCls } = replaceClassName(
        'borderRadius',
        elementClassName,
        changeNewClassNameRef.current,
        borderRadius,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [borderRadius]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (fillColor) {
      const { oldCls, newCls } = replaceClassName(
        'fillColor',
        elementClassName,
        changeNewClassNameRef.current,
        fillColor,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [fillColor]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (textColor) {
      const { oldCls, newCls } = replaceClassName(
        'textColor',
        elementClassName,
        changeNewClassNameRef.current,
        textColor,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [textColor]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (borderColor) {
      const { oldCls, newCls } = replaceClassName(
        'borderColor',
        elementClassName,
        changeNewClassNameRef.current,
        borderColor,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [borderColor]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (borderStyle) {
      const { oldCls, newCls } = replaceClassName(
        'borderStyle',
        elementClassName,
        changeNewClassNameRef.current,
        borderStyle,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [borderStyle]);

  useEffect(() => {
    if (!boolInjectRef.current) return;
    if (bgUploadUrl) {
      const { oldCls, newCls } = replaceClassName(
        'bgUploadUrl',
        elementClassName,
        changeNewClassNameRef.current,
        bgUploadUrl,
      );
      setElementClassName(oldCls);
      changeNewClassNameRef.current = newCls;
    }
  }, [bgUploadUrl]);

  const updateCurrentInjectAttrs = () => {
    if (!currentElement || !newElementAttrs) return;
    if (!boolInjectRef.current) return;
    const current = newElementAttrs[currentElement] || {};
    const attrs = oldElementAttrs[currentElement];
    const { tagName = '' } = attrs || {};
    const styles = buildStyleFromClass(changeNewClassNameRef.current);
    const newAttrs = {
      ...current,
      tagName,
      styles,
      elementType,
      newBgSrc: bgUploadUrl ? bgUploadUrl : '',
      ...(elementType === 'img' && { src: uploadUrl ? uploadUrl : current.src ? current.src : '' }),
      ...(elementType === 'svg' && { newSvgSrc: uploadUrl ? uploadUrl : current.newSvgSrc ? current.newSvgSrc : '' }),
      changeClassName: changeNewClassNameRef.current,
      newClassName: elementClassName,
      isEdit: true,
    };
    newEditorElements.set({
      ...newElementAttrs,
      [currentElement]: newAttrs,
    });
  };

  useEffect(() => {
    updateCurrentInjectAttrs();
  }, [currentElement, elementClassName, uploadUrl, bgUploadUrl]);

  // 删除
  const onDeleteElement = () => {
    if (!currentElement || !oldElementAttrs) return;
    const origin = oldElementAttrs[currentElement] || {};
    const current = (newElementAttrs && newElementAttrs[currentElement]) || {};
    newEditorElements.set({
      ...newElementAttrs,
      [currentElement]: { ...current, tagName: origin.tagName, isDeleted: true, isEdit: true },
    });

    onClose();
  };

  return createPortal(
    <motion.div
      className={classNames(
        'p-[15px] box-border rounded-lg shadow-md transition-all duration-300 bg-white dark:bg-[#1d2127]',
        'fixed z-[1000]',
        `${open ? '' : 'hidden'}`
      )}
      style={{
        width: DIALOGWIDTH,
        maxWidth: "calc(100vw - 16px)",
        maxHeight: "calc(100vh - 16px)",
        overflowY: "auto",
        left: offset.left,
        top: offset.top,
      }}
      ref={dialogRef}
      initial="closed"
      animate="open"
      exit="closed"
    >
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          {isMapElement && (
            <ViewButton
              tooltip={t('inject.mapNoEditorTooltip')}
              iconClassName="i-ph:pencil-slash"
              disabled={true}
              handlerClick={() => {}}
            />
          )}
          {!isMapElement && (
            <>
              {elementType === 'text' && (
                <ViewButton
                  tooltip={t('inject.textTooltip')}
                  iconClassName="i-ph:text-t text-kiwi-elements-item-contentActive"
                  disabled={false}
                  active
                  handlerClick={() => {}}
                />
              )}
              {['img', 'svg'].includes(elementType) && (
                <ViewButton
                  tooltip={t('inject.imgTooltip')}
                  iconClassName="i-ph:image text-kiwi-elements-item-contentActive"
                  disabled={false}
                  active
                  handlerClick={() => {}}
                />
              )}
              {elementType === 'element' && (
                <ViewButton
                  tooltip={t('inject.styleTooltip')}
                  iconClassName="i-ph:gear-fine text-kiwi-elements-item-contentActive"
                  disabled={false}
                  active
                  handlerClick={() => {}}
                />
              )}

              {/* 添加超链接 */}
              {/* <ViewButton
                tooltip={t('inject.linkTooltip')}
                iconClassName="i-ph:link-simple text-kiwi-elements-item-contentActive"
                disabled={false}
                handlerClick={() => {}}
              /> */}
              <ViewButton
                tooltip={t('buttons.delete')}
                iconClassName="i-ph:trash-simple text-kiwi-elements-item-contentActive"
                disabled={false}
                handlerClick={onDeleteElement}
                id="inject-delete-eleement"
              />
            </>
          )}
        </div>
        {/* 关闭按钮 */}
        <button
          onClick={onClose}
          className="p-1.5 rounded-md cursor-pointer bg-transparent hover:bg-[#e8e9eb] dark:hover:bg-[#35383c] outline-none focus:outline-none focus-within:outline-none"
          id="inject-popup-closed"
        >
          <div className={classNames(`i-ph:x text-kiwi-elements-item-contentActive text-[16px]`)}></div>
        </button>
      </div>

      <div className="flex flex-col">
        {isMapElement && <div className="mt-[16px] text-[#7b7b7b] text-md">{t('inject.mapNoEditor')}</div>}

        {elementType === 'text' && !isMapElement && currentElement && (
          <textarea aria-label="Element text" className="w-full mt-3 border rounded p-2 text-black" value={newElementAttrs?.[currentElement]?.elementText ?? ''}
            onChange={(event) => newEditorElements.set({ ...newElementAttrs, [currentElement]: { ...newElementAttrs[currentElement], elementText: event.target.value, elementType: 'text', isEdit: true } })} />
        )}
        {!isMapElement && (
          <>
            {/* 图片 */}
            {['img', 'svg'].includes(elementType) && (
              <div>
                <ViewUpload
                  imgUrl={uploadUrl || imgUrl}
                  setImgUrl={setImgUrl}
                  setUploadUrl={setUploadUrl}
                  elementType={elementType}
                  svgContent={svgContent}
                  width={width}
                  height={height}
                  handleValueChange={handleValueChange}
                />
              </div>
            )}

            {/* 非图片 */}
            {elementType && !['img', 'svg'].includes(elementType) && (
              <>
                {elementType === 'text' && (
                  <>
                    {/* 字体 */}
                    <div className="mt-[16px]">
                      <h6 className="text-sm text-kiwi-elements-pay-textB">{t('inject.font')}</h6>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1 relative">
                          <div className="i-ph:text-aa w-4.5 h-4.5 absolute text-kiwi-elements-item-contentActive"></div>
                          <InjectElementSelector
                            type={'size'}
                            list={FonstSizeList}
                            value={fontSize}
                            setValue={setFontSize}
                          />
                        </div>
                        <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1 relative">
                          <div className="i-ph:text-b w-4.5 h-4.5 absolute text-kiwi-elements-item-contentActive"></div>
                          <InjectElementSelector
                            type={'weight'}
                            list={FonstWeightList}
                            value={fontWeight}
                            setValue={setFontWeight}
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}
                {/* 文字颜色 背景 */}
                <div className="mt-[16px]">
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {elementType === 'text' && (
                      <div className="">
                        {/* 文字颜色 */}
                        <h6 className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.color')}
                        </h6>
                        <div className="mt-3 border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1 flex-1 relative">
                          <InjectElementPopover type="text" value={textColor} setValue={setTextColor} />
                        </div>
                      </div>
                    )}
                    <div className="">
                      {/* 背景 */}
                      <h6 className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                        {t('inject.fillColor')}
                      </h6>
                      <div className="mt-3 border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1 flex-1 relative">
                        <InjectElementPopover
                          type="bg"
                          value={fillColor}
                          setValue={setFillColor}
                          bgImgUrl={bgUploadUrl || bgImgUrl}
                          setBgImgUrl={setBgImgUrl}
                          setBgUploadUrl={setBgUploadUrl}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                {/* 边框设置 */}
                <div className="mt-[16px]">
                  <h6 className="text-sm text-kiwi-elements-pay-textB">{t('inject.border')}</h6>
                  <div className="mt-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="">
                        {/* 边框颜色 */}
                        <div className="border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1 flex-1 relative">
                          <InjectElementPopover type="border" value={borderColor} setValue={setBorderColor} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center justify-between gap-3 p-1">
                          <div className="i-ph:square-thin w-4.5 h-4.5 absolute text-kiwi-elements-item-contentActive"></div>
                          <InjectElementSelector
                            type={'borderStyle'}
                            list={borderStyleList}
                            value={borderStyle}
                            setValue={setBorderStyle}
                          />
                        </div>
                        <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1">
                          <div className="i-ph:arrows-in-line-vertical w-4.5 h-4.5 text-kiwi-elements-item-contentActive"></div>
                          <InjectElementDraggableInput
                            value={borderWidth}
                            setValue={(val) => handleValueChange('borderWidth', val)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                {/* 边距 */}
                <div className="mt-[16px] grid grid-cols-2 gap-3">
                  {/* 内边距 */}
                  <div className="">
                    <h6 className="text-sm text-kiwi-elements-pay-textB">{t('inject.padding')}</h6>
                    <div className="mt-3 flex-1 flex justify-between gap-3">
                      <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1">
                        <div className="i-ph:square-split-horizontal w-4.5 h-4.5 text-kiwi-elements-item-contentActive"></div>
                        <InjectElementDraggableInput
                          value={paddingX}
                          setValue={(val) => handleValueChange('px', val)}
                        />
                      </div>
                      <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1">
                        <div className="i-ph:square-split-vertical w-4.5 h-4.5 text-kiwi-elements-item-contentActive"></div>
                        <InjectElementDraggableInput
                          value={paddingY}
                          setValue={(val) => handleValueChange('py', val)}
                        />
                      </div>
                    </div>
                  </div>
                  {/* 外边距 */}
                  <div className="">
                    <h6 className="text-sm text-kiwi-elements-pay-textB">{t('inject.margin')}</h6>
                    <div className="mt-3 flex-1 flex justify-between gap-3">
                      <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1">
                        <div className="i-ph:split-horizontal w-4.5 h-4.5 text-kiwi-elements-item-contentActive"></div>
                        <InjectElementDraggableInput value={marginX} setValue={(val) => handleValueChange('mx', val)} />
                      </div>
                      <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1">
                        <div className="i-ph:split-vertical w-4.5 h-4.5 text-kiwi-elements-item-contentActive"></div>
                        <InjectElementDraggableInput value={marginY} setValue={(val) => handleValueChange('my', val)} />
                      </div>
                    </div>
                  </div>
                </div>
                {/* 圆角 */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="mt-[16px]">
                    <h6 className="text-sm text-kiwi-elements-pay-textB">{t('inject.radius')}</h6>
                    <div className="mt-3 flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center justify-between gap-3 p-1">
                      <div className="i-ph:arrow-arc-right w-4.5 h-4.5 absolute text-kiwi-elements-item-contentActive"></div>
                      <InjectElementSelector
                        type={'radius'}
                        list={RadiusList}
                        value={borderRadius}
                        setValue={setBorderRadius}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {import.meta.env.MODE === 'development' && (
              <div className="mt-[16px] border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 flex-1">
                <textarea
                  value={elementClassName}
                  rows={3}
                  disabled={true}
                  className="text-sm flex-1 w-full h-full px-1 py-0.5 resize-none bg-transparent bg-kiwi-elements-background-depth-1 outline-none foucus:outline-none text-kiwi-elements-textPrimary rounded w-fit"
                ></textarea>
              </div>
            )}
          </>
        )}
      </div>
    </motion.div>,
    document.body
  );
};
