import React, { useEffect, useState, useRef } from 'react';
import { useStore } from '@nanostores/react';
import { useTranslation } from 'react-i18next';
import OSS from 'ali-oss';

import { FonstSizeList, FonstWeightList, RadiusList } from '~/utils/attrs';
import { AppKey, getNonce } from '~/utils/sign';
import { WORK_DIR } from '~/utils/constants';
import { authStore } from '~/lib/stores/auth';
import {
  replaceClassAndContent,
  getEffectiveAttrs,
  parseTailwindClasses,
  replaceClassName,
  buildStyleFromClass,
} from '~/utils/replaceFileContent';
import {
  isInjectElement,
  oldEditorElements,
  currentEditorElementId,
  newEditorElements,
  editRunAction,
} from '~/lib/stores/inject';

import InjectElementSelector from './Inject.Selector';
import InjectElementPopover from './Inject.Popover';
import InjectElementDraggableInput from './Inject.Input';

import { projectId } from '~/lib/persistence';
import { chatXHROperation } from '~/http/api';
import { getOSSSetting, addOssResource, getOSSSettingV2 } from '~/http/user';
import { classNames } from '~/utils/classNames';
import { editCodeRunLastAction } from '~/utils/addAndRunAction';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import { workbenchStore } from '~/lib/stores/workbench';
import dayjs from 'dayjs';
import { md5 } from 'js-md5';

const InjectElement = () => {
  const { t } = useTranslation();

  const changeNewClassNameRef = useRef<string>('');
  const boolInjectRef: any = useRef(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const auth = useStore(authStore);
  const siteUUID = useStore(workbenchStore.site_uuid);
  const boolInject: any = useStore(isInjectElement);
  const elementAttrs: any = useStore(oldEditorElements);
  const injectElement: any = useStore(currentEditorElementId); // * 当前选择的element
  const injectElementAttrs: any = useStore(newEditorElements); // * 当前选择的element的属性集合

  const [uploadLoadiing, setUploadLoading] = useState(false);
  const [saveLoding, setSaveLoading] = useState(false);
  const [imgHover, setImgHover] = useState(false);

  const [OSSStore, setOSSStore] = useState<any>(null);
  const [pluginLanguage, setPluginLanguage] = useState<any>(null);

  const [elementType, setElementType] = useState('text');
  const [elementTagName, setElementTagName] = useState<string>('');
  const [elementText, setElementText] = useState('');
  const [elementClassName, setElementClassName] = useState<string>('');
  const [isMapEllement, setIsMapElement] = useState<boolean>(false);
  const [hasChildren, setHasChildren] = useState<string | boolean>('false');
  const [isEdit, setIsEdit] = useState<boolean>(false);

  const [marginX, setMarginX] = useState(0);
  const [marginY, setMarginY] = useState(0);
  const [paddingX, setPaddingX] = useState(0);
  const [paddingY, setPaddingY] = useState(0);
  const [fontSize, setFontSize] = useState<string>('');
  const [fontWeight, setFontWeight] = useState<string>('');
  const [borderRadius, setBorderRadius] = useState<string>('');
  const [fillColor, setFillColor] = useState<string>('');
  const [textColor, setTextColor] = useState<string>('');
  const [imgUrl, setImgUrl] = useState<string>('');
  const [uploadUrl, setUploadUrl] = useState<string>('');
  const [width, setWidth] = useState<number>(0);
  const [height, setHeight] = useState<number>(0);

  const getOssStoreAuth = async (data) => {
    if (!auth.token) return;

    const res: any = await getOSSSettingV2(data);

    if (res.code === 200) {
      const store = new OSS({
        region: res.data.region,
        accessKeyId: res.data.accessKeyId,
        accessKeySecret: res.data.accessKeySecret,
        bucket: res.data.bucket,
        stsToken: res.data.securityToken,
        refreshSTSToken: async () => {
          const info: any = await getOSSSettingV2(data);
          return {
            accessKeyId: info.data.accessKeyId,
            accessKeySecret: info.data.accessKeySecret,
            stsToken: info.data.securityToken,
          };
        },
        refreshSTSTokenInterval: 600000,
        timeout: 1000 * 600,
      });
      setOSSStore(store);
      return {
        store,
        resourcePath: res.data.resourcePath,
        resourceHost: res.data.resourceHost,
      };
    } else {
      toast.error(res.message, toastConfigNone);
      return null;
    }
  };

  useEffect(() => {
    if (!boolInject) {
      setElementTagName('');
      setElementText('');
      setElementType('');
      oldEditorElements.set(null);
      currentEditorElementId.set(null);
      newEditorElements.set(null);
      setSaveLoading(false);
    }
  }, [boolInject]);

  // useEffect(() => {
  //   if (!boolInject) return;
  //   if (!OSSStore) {
  //     getOssStoreAuth();
  //   }
  // }, [boolInject, OSSStore]);

  const stopInject = async () => {
    isInjectElement.set(false);
    setOSSStore(null);
  };

  // 重置当前选择
  const resetInject = async () => {
    let elementText = '';
    let src = '';
    const attrs = elementAttrs[injectElement];
    const editor = injectElementAttrs[injectElement];
    if (elementType === 'text') {
      elementText = decodeURIComponent(attrs.attributes['data-plugin-tag-content']);
      setElementText(elementText);
    } else if (elementType === 'img') {
      src = attrs.attributes.src;
      setImgUrl(src);
    }
    newEditorElements.set({
      ...injectElementAttrs,
      [injectElement]: {
        styles: '',
        // 如果 elementText 存在且非空，添加 text 属性
        ...(elementText !== '' ? { elementText: elementText } : {}),
        ...(src !== '' ? { src: src } : {}),
        isEdit: false,
        isMap: editor.isMap,
        tagName: editor.tagName,
      },
    });
  };

  const buildSaveObj = () => {
    const fileGroups: Record<
      string,
      {
        filePath: string;
        fileKey: string;
        patches: {
          startLine: string;
          endLine: string;
          oldText: string;
          elementText: string;
          newClassNameSave: string;
          newImgUrl?: string;
          isMap?: boolean;
        }[];
      }
    > = {};

    // Step 1: 聚合
    for (const key in injectElementAttrs) {
      const inject = injectElementAttrs[key];
      const origin = elementAttrs[key];
      const attr = origin.attributes;

      const fileKey = decodeURIComponent(attr['data-plugin-component-file-path']);
      const filePath = `${WORK_DIR}/${fileKey}`;
      const isMap = decodeURIComponent(attr['data-plugin-element-map']) === 'true';
      const startLine = decodeURIComponent(attr['data-plugin-start-line-column']);
      const endLine = decodeURIComponent(attr['data-plugin-end-line-column']);
      const oldText = decodeURIComponent(attr['data-plugin-tag-content']);
      const elementText = inject.elementText ?? oldText;

      const newClassNameSave = inject.newClassName ? inject.newClassName : inject.className;
      const newImgUrl = inject.src;

      if (!fileGroups[fileKey]) {
        fileGroups[fileKey] = {
          filePath,
          fileKey,
          patches: [],
        };
      }

      fileGroups[fileKey].patches.push({
        startLine,
        endLine,
        oldText,
        elementText,
        newClassNameSave,
        newImgUrl,
        isMap,
      });
    }

    const saveList = [];

    for (const fileKey in fileGroups) {
      const { filePath, patches } = fileGroups[fileKey];
      let oldContent = workbenchStore.filePathContent(filePath);

      if (!oldContent) return;

      // 按行号倒序处理，避免修改位置后影响后续定位
      const sortedPatches = patches.sort((a, b) => {
        const aLine = parseInt(a.startLine.split(':')[0], 10);
        const bLine = parseInt(b.startLine.split(':')[0], 10);
        return bLine - aLine;
      });

      for (const patch of sortedPatches) {
        oldContent = replaceClassAndContent(
          oldContent,
          patch.startLine,
          patch.endLine,
          patch.newClassNameSave,
          patch.oldText,
          patch.elementText,
          patch.newImgUrl,
          patch.isMap,
          pluginLanguage,
        );
      }

      saveList.push({
        file_path: fileKey,
        file_content: oldContent,
      });
    }

    return saveList;
  };

  const saveInject = async () => {
    if (!injectElementAttrs) return;

    try {
      let saveObj: any = buildSaveObj();
      // console.log('saveObj', saveObj); return;
      
      setSaveLoading(true);
      
      const res: any = await chatXHROperation({ request_type: 'save_file', site_uuid: siteUUID, files: saveObj });
      if (res.code === 200) {
        workbenchStore.currentView.set('code');
        editRunAction.set(true);
        editCodeRunLastAction();
        // 更新文件内容
        for (let item of saveObj) {
          (async () => {
            await workbenchStore.updateEditorFileConent(item.file_path, item.file_content);
          })();
        }
        isInjectElement.set(false);
        setSaveLoading(false);
      } else {
        setSaveLoading(false);
      }
    } catch (error) {
      setSaveLoading(false);
      console.error('Error parsing elementAttrs:', error);
    }
  };

  const maxSize = 1024 * 1024 * 10;
  const handleFileUpload = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';

    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];

      if (file) {
        if (!file.type.startsWith('image/')) {
          toast.error(t('chat.fileUploadNotImg'), toastConfigNone);
          return;
        }

        if (file.size > maxSize) {
          toast.error(t('chat.fileUploadTooLarge'), toastConfigNone);
          return;
        }
        // const OSSStore = await getOssStoreAuth();
        // if (!OSSStore) {
        //   return;
        // }
        try {
          setUploadLoading(true);
          let suffix = file.name.split('.').pop();
          // let filename = `lynx/${auth?.userinfo?.userId}/${siteUUID}/${dayjs().format('YYYY/MM/DD')}/${md5(file.name)}_${getNonce()}.${suffix}`;

          const ossStore = await getOssStoreAuth({ suffix });
          if (!ossStore) {
            return;
          }

          const { store: OSSStore, resourcePath, resourceHost } = ossStore;
          let result = await OSSStore.put(resourcePath, file);

          if (result.res.status === 200) {
            setUploadLoading(false);
            let path = `${import.meta.env.VITE_BASE_OSS_PREFFIX}/${resourcePath}`;
            setImgUrl(path);
            setUploadUrl(path);

            await addOssResource({
              path: resourcePath,
              uuid: siteUUID,
              suffix,
              size: file.size,
              appKey: AppKey,
              userId: auth?.userinfo?.userId || 0,
              relatedId: projectId.get(),
              usageScene: 'lynx可视化编辑',
              resourceType: 0,
              title: file.name,
              sortOrder: 1,
              remark: '',
            });
          }
        } catch (err) {
          setUploadLoading(false);
        }
      }
    };
    input.click();
  };

  useEffect(() => {
    if (!injectElement || !injectElementAttrs || !elementAttrs) return;
    boolInjectRef.current = false;

    try {
      const {
        tagName,
        className,
        elementText,
        newClassName,
        changeClassName = '',
        elementType,
        src,
        isMap,
        hasChildren,
        isEdit,
        pluginLanguage,
        imgHeight,
        imgWidth,
      } = getEffectiveAttrs(injectElement, elementAttrs, injectElementAttrs);

      setIsMapElement(isMap);
      setElementTagName(tagName);
      setElementText(elementText);
      setElementType(elementType);
      setHasChildren(hasChildren);
      setPluginLanguage(pluginLanguage);
      // ✅ 仅当有 newClassName 时才解析并设置 UI 状态
      let mergeClassName = '';
      if (newClassName) {
        mergeClassName = newClassName;
      } else {
        mergeClassName = className;
      }
      setElementClassName(mergeClassName);
      changeNewClassNameRef.current = changeClassName;
      let parsed: any = parseTailwindClasses(mergeClassName);

      setMarginX(parsed.mx);
      setMarginY(parsed.my);
      setPaddingX(parsed.px);
      setPaddingY(parsed.py);
      setFontSize(parsed.fontSize);
      setFontWeight(parsed.fontWeight);
      setBorderRadius(parsed.borderRadius);
      setFillColor(parsed.fillColor);
      setTextColor(parsed.textColor);

      if (src) {
        setImgUrl(src);
        setWidth(parsed.w ? parsed.w : imgWidth);
        setHeight(parsed.h ? parsed.h : imgHeight);
      }
    } catch (error) {
      console.error('Error parsing elementAttrs:', error);
    }

    // 只在组件挂载时设置为 true，而不是每次依赖项变化时
    if (!boolInjectRef.current) {
      setTimeout(() => {
        boolInjectRef.current = true;
      }, 20);
    }

    (async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (injectElementAttrs && Object.keys(injectElementAttrs).length > 0) {
        let bool = false;
        for (let key in injectElementAttrs) {
          if (injectElementAttrs[key].isEdit === true) {
            bool = true;
            break;
          }
        }
        setIsEdit(bool);
      }
    })();
  }, [injectElement, injectElementAttrs, elementAttrs]);

  const handleValueChange = (type: string, value: number) => {
    // 同步更新状态（如 marginX、marginY 等）
    if (type === 'mx') setMarginX(value);
    if (type === 'my') setMarginY(value);
    if (type === 'py') setPaddingY(value);
    if (type === 'px') setPaddingX(value);
    if (type === 'w') setWidth(value);
    if (type === 'h') setHeight(value);

    // 同步计算新的 class 名
    if (!boolInjectRef.current) return;
    const currentElementClass = elementClassName;
    const currentNewClass = changeNewClassNameRef.current;
    const { oldCls, newCls } = replaceClassName(type, currentElementClass, currentNewClass, value);
    setElementClassName(oldCls);
    changeNewClassNameRef.current = newCls; // 同步更新 ref
  };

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

  const updateCurrentInjectAttrs = () => {
    if (!injectElement || !injectElementAttrs) return;
    if (!boolInjectRef.current) return;

    const current = injectElementAttrs[injectElement] || {};
    const attrs = elementAttrs[injectElement];
    const { tagName = '' } = attrs;

    let styles = buildStyleFromClass(changeNewClassNameRef.current);

    const newAttrs = {
      ...current,
      tagName,
      elementText,
      src: elementType === 'img' ? (uploadUrl ? uploadUrl : current.src) : current.src,
      styles,
      changeClassName: changeNewClassNameRef.current,
      newClassName: elementClassName,
      isEdit: true,
    };

    newEditorElements.set({
      ...injectElementAttrs,
      [injectElement]: newAttrs,
    });
  };

  useEffect(() => {
    updateCurrentInjectAttrs();
  }, [injectElement, elementType, elementClassName, uploadUrl, elementText]);

  return (
    <>
      {auth.window === 'app' ? null : (
        <>
          {boolInject && (
            <div className="sticky bg-kiwi-elements-background-depth-2 border border-kiwi-elements-borderColor p-3 w-full max-w-chat mb-6 rounded-md mx-auto transition-all duration-200">
              <div className="flex flex-col space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    {elementType ? (
                      <div className="p-2 min-h-6 min-w-10 rounded-md bg-kiwi-elements-terminals-buttonBackground text-kiwi-elements-textSecondary text-center">
                        {elementTagName}
                      </div>
                    ) : (
                      <div className="text-sm text-kiwi-elements-pay-textB flex items-center gap-2">
                        <div className="i-ph:crosshair w-4.5 h-4.5"></div>
                        <p>{t('inject.empty')}</p>
                      </div>
                    )}
                  </div>

                  <div
                    className="i-ph:x text-kiwi-elements-item-contentDefault text-xl cursor-pointer"
                    onClick={stopInject}
                  ></div>
                </div>
                <div className="flex-1">
                  {elementType && (
                    <>
                      <div className="grid gap-2 grid-cols-1 space-y-2">
                        {/* 外边距 */}
                        <div className="flex items-center">
                          <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                            {t('inject.margin')}
                          </div>
                          <div className="flex-1 flex justify-between gap-4">
                            <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1">
                              <div className="i-ph:split-horizontal w-4.5 h-4.5"></div>
                              <InjectElementDraggableInput
                                value={marginX}
                                setValue={(val) => handleValueChange('mx', val)}
                              />
                            </div>
                            <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1">
                              <div className="i-ph:split-vertical w-4.5 h-4.5"></div>
                              <InjectElementDraggableInput
                                value={marginY}
                                setValue={(val) => handleValueChange('my', val)}
                              />
                            </div>
                          </div>
                        </div>
                        {/* 内边距 */}
                        <div className="flex items-center">
                          <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                            {t('inject.padding')}
                          </div>
                          <div className="flex-1 flex justify-between gap-4">
                            <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1">
                              <div className="i-ph:square-split-horizontal w-4 h-4"></div>
                              <InjectElementDraggableInput
                                value={paddingX}
                                setValue={(val) => handleValueChange('px', val)}
                              />
                            </div>
                            <div className="flex-1 border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1">
                              <div className="i-ph:square-split-vertical w-4.5 h-4.5"></div>
                              <InjectElementDraggableInput
                                value={paddingY}
                                setValue={(val) => handleValueChange('py', val)}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="h-[1px] bg-kiwi-elements-borderColor my-3"></div>
                    </>
                  )}
                  {elementType === 'text' && (
                    <div className="grid gap-2 grid-cols-1 space-y-2">
                      {/* 文本内容 */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.text')}
                        </div>
                        <div className="border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 flex-1">
                          {/** 情况1: hasChildren不是'false'，或者elementText非空 */}
                          {/** 情况2: isEdit为true（此时elementText可为空） */}
                          {!isMapEllement && (hasChildren === 'false' || !hasChildren) && (elementText || isEdit) ? (
                            <textarea
                              value={elementText}
                              rows={2}
                              onChange={(e) => setElementText(e.target.value)}
                              className="text-sm flex-1 box-border w-full h-full px-1 py-0.5 resize-none bg-transparent bg-kiwi-elements-background-depth-1 outline-none foucus:outline-none text-kiwi-elements-textPrimary rounded w-fit"
                            ></textarea>
                          ) : (
                            <textarea
                              value={t('buttons.notEdit')}
                              rows={1}
                              onChange={(e) => setElementText(e.target.value)}
                              className="text-sm flex-1 w-full h-full px-1 py-0.5 resize-none bg-transparent bg-kiwi-elements-background-depth-1 outline-none foucus:outline-none text-kiwi-elements-pay-textB rounded w-fit cursor-not-allowed"
                              disabled
                            ></textarea>
                          )}
                        </div>
                      </div>
                      {/* font */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.font')}
                        </div>
                        <div className="flex-1 flex justify-between gap-4">
                          <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 relative">
                            <div className="i-ph:text-aa w-4.5 h-4.5 absolute"></div>
                            <InjectElementSelector
                              type={'size'}
                              list={FonstSizeList}
                              value={fontSize}
                              setValue={setFontSize}
                            />
                          </div>
                          <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 relative">
                            <div className="i-ph:text-b w-4.5 h-4.5 absolute"></div>
                            <InjectElementSelector
                              type={'weight'}
                              list={FonstWeightList}
                              value={fontWeight}
                              setValue={setFontWeight}
                            />
                          </div>
                        </div>
                      </div>
                      {/* color */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.color')}
                        </div>
                        <div className="border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 flex-1 relative">
                          <InjectElementPopover type="text" value={textColor} setValue={setTextColor} />
                        </div>
                      </div>
                    </div>
                  )}
                  {elementType === 'element' && (
                    <div className="grid gap-2 grid-cols-1 space-y-2">
                      {/* 填充颜色 */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.fillColor')}
                        </div>
                        <div className="border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 flex-1 relative">
                          <InjectElementPopover type="bg" value={fillColor} setValue={setFillColor} />
                        </div>
                      </div>
                      {/* 圆角 */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.radius')}
                        </div>
                        <div className="flex-1 flex justify-between gap-4">
                          <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 relative">
                            <div className="i-ph:arrow-arc-right w-4.5 h-4.5 absolute"></div>
                            <InjectElementSelector
                              type={'radius'}
                              list={RadiusList}
                              value={borderRadius}
                              setValue={setBorderRadius}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {elementType === 'img' && (
                    <div className="grid gap-2 grid-cols-1 space-y-2">
                      {/* 图片 */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.img')}
                        </div>
                        <div className="flex-1 flex justify-between gap-4">
                          <div
                            className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 relative min-h-[100px] max-h-[120px] cursor-pointer"
                            onMouseEnter={() => setImgHover(true)}
                            onMouseLeave={() => setImgHover(false)}
                          >
                            <div className="w-full h-full">
                              <img src={imgUrl} alt={imgUrl} className="object-cover w-full h-full" />
                            </div>
                            {!isMapEllement ? (
                              <>
                                {imgHover && (
                                  <div
                                    className={classNames(
                                      'absolute left-0 right-0 w-full h-full flex justify-center items-center cursor-pointer',
                                      'bg-kiwi-elements-background-depth-1 opacity-90',
                                      'animation-fade-in transition-all duration-300 ease-in-out',
                                    )}
                                    onClick={() => handleFileUpload()}
                                  >
                                    <div className="i-ph:upload-simple-thin w-10 h-10 text-kiwi-elements-textPrimary"></div>
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <div
                                  className={classNames(
                                    'absolute left-0 right-0 w-full h-full flex justify-center items-center flex-col gap-y-2',
                                    'bg-kiwi-elements-background-depth-1 opacity-30',
                                    'animation-fade-in transition-all duration-300 ease-in-out cursor-not-allowed',
                                  )}
                                >
                                  <div className="i-ph:upload-simple-thin w-10 h-10 text-kiwi-elements-pay-textB"></div>
                                  <div className="text-sm text-kiwi-elements-pay-textB">{t('buttons.notEdit')}</div>
                                </div>
                              </>
                            )}

                            {uploadLoadiing && (
                              <div
                                className={classNames(
                                  'absolute left-0 right-0 w-full h-full flex justify-center items-center cursor-pointer',
                                  'bg-kiwi-elements-background-depth-1 opacity-90',
                                  'animation-fade-in transition-all duration-300 ease-in-out',
                                )}
                              >
                                <div className="text-center w-full text-kiwi-elements-textSecondary i-svg-spinners:3-dots-fade text-4xl"></div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      {/* 宽高 */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.radius')}
                        </div>
                        <div className="flex-1 flex justify-between gap-4">
                          <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 relative">
                            <div className="i-ph:align-center-vertical-simple w-4.5 h-4.5"></div>
                            <InjectElementDraggableInput
                              type={true}
                              value={width}
                              setValue={(val) => handleValueChange('w', val)}
                            />
                            {/* <input
                              type="number"
                              className="outline-none w-full px-1 py-0.5 bg-transparent focus:outline-none text-sm text-kiwi-elements-textSecondary cursor-ew-resize"
                              value={width}
                              min={1}
                              onChange={(e: any) => handleValueChange('w', e.target.value)}
                            /> */}
                          </div>
                          <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 relative">
                            <div className="i-ph:align-center-horizontal-simple w-4.5 h-4.5"></div>
                            <InjectElementDraggableInput
                              type={true}
                              value={height}
                              setValue={(val) => handleValueChange('h', val)}
                            />
                            {/* <input
                              type="number"
                              className="outline-none w-full px-1 py-0.5 bg-transparent focus:outline-none text-sm text-kiwi-elements-textSecondary cursor-ew-resize"
                              value={height}
                              min={1}
                              onChange={(e: any) => handleValueChange('h', e.target.value)}
                            /> */}
                          </div>
                        </div>
                      </div>
                      {/* 圆角 */}
                      <div className="flex items-center">
                        <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                          {t('inject.radius')}
                        </div>
                        <div className="flex-1 flex justify-between gap-4">
                          <div className="flex-1 flex jusitufy-bettwen border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 relative">
                            <div className="i-ph:arrow-arc-right w-4.5 h-4.5 absolute"></div>
                            <InjectElementSelector
                              type={'radius'}
                              list={RadiusList}
                              value={borderRadius}
                              setValue={setBorderRadius}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {elementType && (
                    <>
                      <div className="h-[1px] bg-kiwi-elements-borderColor my-3"></div>
                      <div className="grid gap-2 grid-cols-1">
                        {/* className */}
                        <div className="flex items-center">
                          <div className="flex-shrink-0 w-[100px] text-sm text-kiwi-elements-pay-textB">
                            {t('inject.className')}
                          </div>
                          <div className="border border-kiwi-elements-borderColor rounded-md flex items-center gap-2 p-1 flex-1">
                            <textarea
                              value={elementClassName}
                              rows={3}
                              disabled={true}
                              className="text-sm flex-1 w-full h-full px-1 py-0.5 resize-none bg-transparent bg-kiwi-elements-background-depth-1 outline-none foucus:outline-none text-kiwi-elements-textPrimary rounded w-fit"
                            ></textarea>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {!elementType && (
                    <div className="text-md flex justify-center py-4 text-kiwi-elements-pay-textB">
                      {t('inject.emptyPanel')}
                    </div>
                  )}
                </div>
                {elementType && (
                  <div className="flex justify-end gap-2">
                    <button
                      className="px-3 py-1.5 rounded-md text-sm cursor-pointer text-kiwi-elements-lynx-textDefault bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundDefaultActive transition-all flex items-center gap-2 disabled:opacity-50"
                      onClick={resetInject}
                      disabled={!elementAttrs || saveLoding || !isEdit}
                    >
                      {t('buttons.reset')}
                    </button>
                    <button
                      className="px-3 py-1.5 rounded-md text-sm cursor-pointer bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text hover:bg-kiwi-elements-lynx-backgroundPrimaryActive transition-colors transition-all flex items-center gap-2 disabled:opacity-50"
                      onClick={saveInject}
                      disabled={!elementAttrs || saveLoding || !isEdit}
                    >
                      {t('buttons.save')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
};

export default InjectElement;
