import React, { useEffect, useState } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';

import { getAppletGeneratorList } from '~/http/api';
import { classNames } from '~/utils/classNames';
import { toast } from 'react-toastify';
import { toastConfigNone } from '~/utils/toast.config';
import WithTooltip from '~/components/ui/Tooltip';
import { get } from 'lodash';
import { useNavigate } from 'react-router-dom';
import PresetDefaultLoading from '~/components/presetDefault/PresetDefault.Loading';
import PaginationClient from '~/components/presetDefault/Pagination.client';

interface GeneratorAppProps {
  open: boolean;
  onClose: () => void;
}

const GeneratorAppletListClient = ({ open, onClose }: GeneratorAppProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [orderList, setOrderList] = useState<any>([]);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPage, setTotalPage] = useState(0);

  const statusArr = [
    { key: 0, label: t('applet.formal.reviewCode0') },
    { key: 1, label: t('applet.formal.reviewCode1') },
    { key: 2, label: t('applet.formal.reviewCode2') },
    { key: 3, label: t('applet.formal.reviewCode3') },
    { key: 4, label: t('applet.formal.reviewCode4') },
    { key: 5, label: t('applet.formal.reviewCode5') },
    { key: 6, label: t('applet.formal.reviewCode6') },
    { key: 7, label: t('applet.formal.reviewCode7') },
  ];

  const getList = async () => {
    try {
      setLoading(true);
      const res: any = await getAppletGeneratorList({ pageNum, pageSize, orderBy: 'o.id', isAsc: 'desc' });
      const resCode = get(res, 'code', 0);
      const resInCode = get(res, 'data.code', -1);
      if (resCode === 200 && resInCode === 0) {
        const list = get(res, 'data.data', '');
        const listData = JSON.parse(list);
        setOrderList(listData?.list);
      }
    } catch (error) {
      console.log('appGenerator getList', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    getList();
  }, [open, pageNum]);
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
              <col className="w-5/12" />
              <col className="w-3/12" />
              <col className="w-2/12" />
              <col className="w-1/12" />
            </colgroup>
            <thead>
              <tr>
                <th>{t('application.list.columnIndex')}</th>
                <th className="text-left">{t('applet.list.title')}</th>
                <th className="text-left">{t('applet.list.time')}</th>
                <th className="text-left">{t('applet.list.status')}</th>
                <th className="text-left">{t('application.list.columnOpa')}</th>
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
                  <col className="w-5/12" />
                  <col className="w-3/12" />
                  <col className="w-2/12" />
                  <col className="w-1/12" />
                </colgroup>
                <tbody>
                  {orderList &&
                    orderList.length > 0 &&
                    orderList.map((item: any, index: number) => {
                      const time = dayjs(item.update_time).format(
                        import.meta.env.VITE_BASE_LOCALES === 'locales' ? 'MM/DD/YYYY HH:mm:ss' : 'YYYY-MM-DD HH:mm:ss',
                      );

                      let text = '';
                      let textColor = '';
                      switch (item.status) {
                        case 0:
                          text = t('applet.formal.reviewCode0');
                          textColor = 'text-[#00A008]';
                          break;
                        case 1:
                          text = t('applet.formal.reviewCode1');
                          textColor = 'text-[#DF1B1B]';
                          break;
                        case 2:
                          text = t('applet.formal.reviewCode2');
                          textColor = 'text-[#333]';
                          break;
                        case 3:
                          text = t('applet.formal.reviewCode3');
                          textColor = 'text-[#00A008]';
                          break;
                        case 4:
                          text = t('applet.formal.reviewCode4');
                          textColor = 'text-[#00A008]';
                          break;
                        case 5:
                          text = t('applet.formal.reviewCode5');
                          textColor = 'text-[#00A008]';
                          break;
                        case 6:
                          text = t('applet.formal.reviewCode6');
                          textColor = 'text-[#DF1B1B]';
                          break;
                        case 7:
                          text = t('applet.formal.reviewCode7');
                          textColor = 'text-[#00A008]';
                          break;
                        default:
                          text = t('applet.formal.reviewCode2');
                          textColor = 'text-[#333]';
                      }

                      return (
                        <tr
                          key={index}
                          className="border-b border-kiwi-elements-usercenter-token-border cursor-pointer"
                        >
                          <td className="text-center py-4">{(pageNum - 1) * pageSize + index + 1}</td>
                          <td className="text-left truncate py-4 cursor-pointer">
                            <div className="truncate">
                              <WithTooltip tooltip={item.title}>
                                <span>{item.title}</span>
                              </WithTooltip>
                            </div>
                          </td>
                          <td className="text-left py-4">
                            <div className="truncate">
                              <WithTooltip tooltip={time}>
                                <span>{time}</span>
                              </WithTooltip>
                            </div>
                          </td>
                          <td className="text-left py-4">
                            <span className={classNames('text-[14px] leadering-[20px]', textColor)}>{text}</span>
                          </td>
                          <td className="text-left py-4">
                            <button
                              className="text-[#2663EB] leading-[20px] text-[14px] bg-transparent border-none"
                              onClick={() => {
                                onClose();
                                navigate(`/chat/${item.uuid}`, { replace: true });
                              }}
                            >
                              {t('applet.list.see')}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              {/* 无数据记录 */}
              {orderList.length === 0 && <PresetDefaultLoading type="bundleAppletEmpty" />}
            </>
          )}
        </div>

        {/* 页码组件 */}
        <PaginationClient total={total} totalPage={totalPage} pageNum={pageNum} setPageNum={setPageNum} />
      </div>
    </>
  );
};

export default GeneratorAppletListClient;
