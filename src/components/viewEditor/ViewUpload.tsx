import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';
import OSS from 'ali-oss';

import { addOssResource, getOSSSettingV2 } from '~/http/user';
import { authStore } from '~/lib/stores/auth';
import { themeStore } from '~/lib/stores/theme';
import { toastConfigNone } from '~/utils/toast.config';
import { workbenchStore } from '~/lib/stores/workbench';
import { AppKey } from '~/utils/sign';
import { projectId } from '~/lib/persistence';
import { classNames } from '~/utils/classNames';
import { Image as AntdImage } from 'antd';
import InjectElementDraggableInput from '../inject/Inject.Input';

const maxSize = 1024 * 1024 * 10;

interface ViewUploadProps {
  imgUrl: string;
  setImgUrl: (path: string) => void;
  setUploadUrl: (path: string) => void;
  type?: string;
  setPopoverOpen?: (open: boolean) => void;
  width: number | string;
  height: number | string;
  elementType: string;
  svgContent?: string;
  handleValueChange: (type: string, value: string | number) => void;
}

const ViewUpload = ({
  imgUrl,
  setImgUrl,
  setUploadUrl,
  type,
  setPopoverOpen,
  width,
  height,
  elementType,
  svgContent,
  handleValueChange,
}: ViewUploadProps) => {
  const { t } = useTranslation();

  const auth = useStore(authStore);
  const theme = useStore(themeStore);
  const siteUUID = useStore(workbenchStore.site_uuid);

  const [uploaded, setUploaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [displayUrl, setDisplayUrl] = useState<string>(imgUrl);

  useEffect(() => {
  let canceled = false;
  let blobUrl = ''; // 用于记录创建的 Blob URL 以便销毁

  // 1. 优先处理 imgUrl 存在的情况
  if (imgUrl) {
    setDisplayUrl(imgUrl);
    setLoading(true);

    const loader = new Image();
    loader.src = imgUrl;
    loader.onload = () => {
      if (canceled) return;
      setLoading(false);
    };
    loader.onerror = () => {
      if (canceled) return;
      setDisplayUrl('');
      setLoading(false);
    };
  } 
  // 2. 如果没有 imgUrl，且类型是 svg
  else if (elementType === 'svg' && svgContent) {
    try {
      setLoading(true);
      // 解码并创建 Blob
      const decodedSvg = decodeURIComponent(svgContent);
      const blob = new Blob([decodedSvg], { type: 'image/svg+xml' });
      blobUrl = URL.createObjectURL(blob);
      
      setDisplayUrl(blobUrl);
      setLoading(false);
    } catch (error) {
      console.error('SVG 解码失败:', error);
      setDisplayUrl('');
      setLoading(false);
    }
  } 
  // 3. 其他情况重置状态
  else {
    setDisplayUrl('');
    setLoading(false);
  }

  // 清理函数
  return () => {
    canceled = true;
    // 如果创建了 Blob URL，必须释放
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
    }
  };
}, [imgUrl, elementType, svgContent]);

  const getOssStoreAuth = async (data: any) => {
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

  const handleFileUpload = () => {
    // let path =
    //   'https://source.example.com/example/lynx/1912106885873504258/2025/12/25/ceea22feb47f4e7b9f425b0de8dfe11b.png';
    // setImgUrl(path);
    // setUploadUrl(path);
    // return;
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

        try {
          setUploaded(true);
          let suffix = file.name.split('.').pop();
          const ossStore = await getOssStoreAuth({ suffix });
          if (!ossStore) {
            return;
          }

          const { store: OSSStore, resourcePath, resourceHost } = ossStore;
          let result = await OSSStore.put(resourcePath, file);

          if (result.res.status === 200) {
            setUploaded(false);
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

            const ref1 = setTimeout(() => {
              setPopoverOpen && setPopoverOpen(false);
              clearTimeout(ref1);
            }, 500);
          }
        } catch (err) {
          setUploaded(false);
        }
      }
    };
    input.click();
  };

  return (
    <>
      <div className={classNames('viewEditorContainer w-full', `${type ? 'mt-0 h-[220px]' : 'mt-[16px] h-[230px]'}`)}>
        <div className="relative border border-dotted border-[#2663eb] h-full rounded-lg p-4 overflow-hidden">
          <img
            src={displayUrl ? displayUrl : '/images/load_error.png'}
            alt={displayUrl}
            className="object-contain w-full h-full"
          />
          {loading && (
            <div
              className={classNames(
                'absolute left-0 right-0 top-0 bottom-0 w-full h-full flex justify-center items-center',
                'bg-kiwi-elements-background-depth-1/60',
              )}
            >
              <div className="text-center w-full text-kiwi-elements-textSecondary i-svg-spinners:3-dots-fade text-4xl"></div>
            </div>
          )}
        </div>
      </div>
      <div className="mt-[16px]">
        <h6 className="text-sm text-kiwi-elements-pay-textB">{t('inject.widthHeight')}</h6>
        <div className="mt-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="">
              {/* 宽度 */}
              <div className="border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1 flex-1 relative">
                <div className="i-ph:align-center-vertical-simple w-4.5 h-4.5"></div>
                <InjectElementDraggableInput
                  type={true}
                  value={width}
                  setValue={(val) => handleValueChange('w', val)}
                />
              </div>
            </div>
            <div className="">
              {/* 高度 */}
              <div className="border border-kiwi-elements-borderColor rounded-md flex items-center gap-3 p-1 flex-1 relative">
                <div className="i-ph:align-center-horizontal-simple w-4.5 h-4.5"></div>
                <InjectElementDraggableInput
                  type={true}
                  value={height}
                  setValue={(val) => handleValueChange('h', val)}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-[16px]">
        <button
          className={classNames('rounded-lg h-[36px] w-full', {
            'bg-[#2663eb]': !uploaded,
            'bg-[tgba(38,99,235,0.8)]': uploaded,
          })}
          disabled={uploaded}
          onClick={handleFileUpload}
        >
          <div className="flex items-center justify-center gap-2">
            <div className="bg-transparent">
              <div
                className={classNames('text-white w-5 h-5', {
                  'i-ph:arrow-clockwise animate-spin': uploaded,
                  'i-ph:upload-simple': !uploaded,
                })}
              ></div>
            </div>
            <div className="text-white text-[16px]">{t('inject.fieldImage')}</div>
          </div>
        </button>
      </div>
    </>
  );
};

export default ViewUpload;
