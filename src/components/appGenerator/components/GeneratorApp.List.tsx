import React, { useEffect, useState } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';

import { getGeneratorList, putGeneratorStatus } from '~/http/api';
import { platformList } from '~/utils/attrs';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import WithTooltip from '~/components/ui/Tooltip';
import PresetDefaultLoading from '~/components/presetDefault/PresetDefault.Loading';
import PaginationClient from '~/components/presetDefault/Pagination.client';

interface GeneratorAppProps {
  open: boolean;
  onClose: () => void;
}

const GeneratorAppListClient = ({ open, onClose }: GeneratorAppProps) => {
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [orderList, setOrderList] = useState<any>([]);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPage, setTotalPage] = useState(0);

  const getList = async () => {
    try {
      setLoading(true);
      const res: any = await getGeneratorList({ pageNum, pageSize, orderBy: 'o.id', isAsc: 'desc' });
      if (res.code === 200) {
        const list = res.data.list;
        setOrderList(list);
        setTotal(res.data.total);
        setTotalPage(res.data.totalPage);
      }
    } catch (error) {
      console.log('appGenerator getList', error);
    } finally {
      setLoading(false);
    }
  };

  const getPlatform = (type: number) => {
    return platformList.find((item: any) => item.key === type)?.label ?? '--';
  };

  useEffect(() => {
    if (!open) return;
    getList();
  }, [open, pageNum]);

  const rebuild = async (item: any) => {
    await putGeneratorStatus(item.appGenerateRecordsId, { status: 0 });
    await getList();
  };

  const handlerDownload = async (item: any) => {
    try {
      let url = `${import.meta.env.VITE_BASE_OSS_PREFFIX}/${item.address}`;
      const link = document.createElement('a');
      const packageJson = JSON.parse(item.packageJson);
      const filename = packageJson.appName + '_' + item.address.split('/').pop();

      link.href = url;
      link.setAttribute('download', filename);
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      toast.error(`handlerDownload${error.message}`, toastConfigNone);
    }
  };

  return (
    <>
      <div className="flex flex-col h-full gap-3">
        <div className="rounded-lg bg-kiwi-elements-usercenter-token-th overflow-hidden">
          <table className="table-auto h-16 w-full table-fixed text-kiwi-elements-textPrimary">
            <colgroup>
              <col className="w-1/12" />
              <col className="w-3/12" />
              <col className="w-1/12" />
              <col className="w-2/12" />
              <col className="w-2.5/12" />
              <col className="w-1.5/12" />
              <col className="w-1/12" />
            </colgroup>
            <thead>
              <tr>
                <th>{t('application.list.columnIndex')}</th>
                <th>{t('application.list.columnProjectName')}</th>
                <th>{t('application.list.columnType')}</th>
                <th>{t('application.list.columnAppName')}</th>
                <th>{t('application.list.columnTime')}</th>
                <th>{t('application.list.columnStatus')}</th>
                <th>{t('application.list.columnOpa')}</th>
              </tr>
            </thead>
          </table>
        </div>
        <div className="flex-1">
          {loading && (
            <div className="flex justify-center items-center text-2xl py-8">
              <div className="i-ph:arrow-clockwise w-8 h-8 rounded-lg text-kiwi-elements-textPrimary animate-spin">
                <div className="i-ph:arrow-counter-clockwise-light"></div>
              </div>
            </div>
          )}
          {!loading && (
            <>
              <table className="table-auto w-full table-fixed text-kiwi-elements-textPrimary">
                <colgroup>
                  <col className="w-1/12" />
                  <col className="w-3/12" />
                  <col className="w-1/12" />
                  <col className="w-2/12" />
                  <col className="w-2.5/12" />
                  <col className="w-1.5/12" />
                  <col className="w-1/12" />
                </colgroup>
                <tbody>
                  {orderList &&
                    orderList.length > 0 &&
                    orderList.map((item: any, index: number) => {
                      const time = dayjs(item.createTime).format(
                        import.meta.env.VITE_BASE_LOCALES === 'locales' ? 'MM/DD/YYYY HH:mm:ss' : 'YYYY-MM-DD HH:mm:ss',
                      );

                      const packageJson = JSON.parse(item.packageJson);
                      return (
                        <tr
                          key={index}
                          className="border-b border-kiwi-elements-usercenter-token-border cursor-pointer"
                        >
                          <td className="text-center py-4">{(pageNum - 1) * pageSize + index + 1}</td>
                          <td className="text-center truncate py-4 cursor-pointer">
                            <div className="truncate">
                              <WithTooltip tooltip={item.title}>
                                <span>{item.title}</span>
                              </WithTooltip>
                            </div>
                          </td>
                          <td className="text-center truncate py-4 cursor-pointer">{getPlatform(item.platform)}</td>
                          <td className="text-center py-4 whitespace-pre-wrap break-all break-words py-2">
                            <div className="truncate">
                              <WithTooltip tooltip={packageJson.appName}>
                                <span>{packageJson.appName}</span>
                              </WithTooltip>
                            </div>
                          </td>
                          <td className="text-center py-4">
                            <div className="truncate">
                              <WithTooltip tooltip={time}>
                                <span>{time}</span>
                              </WithTooltip>
                            </div>
                          </td>
                          <td className="text-center py-4">
                            {item.status === 2 ? (
                              <span className="text-[#00A008]">{t('application.list.success')}</span>
                            ) : item.status === 3 ? (
                              <span className="text-[#FF2929]">{t('application.list.failed')}</span>
                            ) : item.status === 1 ? (
                              <span className="text-[#333] dark:text-[#fff]">{t('application.list.pending')}</span>
                            ) : (
                              <span className="text-[#333] dark:text-[#fff]">{t('application.list.wait')}</span>
                            )}
                          </td>
                          <td className="text-center py-4">
                            <div className=""></div>
                            {item.status === 2 ? (
                              <a
                                href="#"
                                className="text-kiwi-elements-application-listDownload hover:text-kiwi-elements-application-listDownloadHover"
                                onClick={(e) => {
                                  e.preventDefault(); // 阻止页面跳转
                                  handlerDownload(item);
                                }}
                              >
                                {t('application.list.download')}
                              </a>
                            ) : item.status === 3 ? (
                              <a
                                href="#"
                                className="text-kiwi-elements-application-listDownload hover:text-kiwi-elements-application-listDownloadHover"
                                onClick={(e) => {
                                  e.preventDefault(); // 阻止页面跳转;
                                  rebuild(item);
                                }}
                              >
                                {t('application.list.rebuild')}
                              </a>
                            ) : (
                              <span className="text-[#333] dark:text-[#fff]">--</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              {/* 无数据记录 */}
              {orderList.length === 0 && <PresetDefaultLoading type="bundlePackageEmpty" />}
            </>
          )}
        </div>

        {/* 页码组件 */}
        <PaginationClient total={total} totalPage={totalPage} pageNum={pageNum} setPageNum={setPageNum} />
      </div>
    </>
  );
};

export default GeneratorAppListClient;
