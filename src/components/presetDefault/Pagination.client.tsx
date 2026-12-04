import { classNames } from '~/utils/classNames';
import leftAllow from '/images/icon_allow_left.png';
import rightAllow from '/images/icon_allow_right.png';
import { useTranslation } from 'react-i18next';

interface PaginationClientProps {
  total: number;
  totalPage: number;
  pageNum: number;
  setPageNum: (pageNum: number) => void;
}

const PaginationClient = ({ total, totalPage, pageNum, setPageNum }: PaginationClientProps) => {

  const { t } = useTranslation();

  if (total === 0) return null;

  return (
    <div className="flex items-center gap-3 min-h-8 mt-3 border-box justify-between overflow-hidden">
      {totalPage > 0 && (
        <>
          <div className="shrink-0 text-[#666] dark:text-[#aaa]">
            {t('settings.resource.totalNums', { nums: total })}
          </div>
          <div className="flex gap-3 justify-end">
            {totalPage >= 5 && (
              <div
                className="w-8 h-8 rounded-lg bg-transparent border-1 cursor-pointer rounded-md text-kiwi-elements-textPrimary border-kiwi-elements-borderColor flex items-center  cursor-pointer justify-center  bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundPrimary"
                onClick={() => setPageNum(pageNum - 1 <= 1 ? 1 : pageNum - 1)}
              >
                <img src={leftAllow} alt={t('settings.order.prev')} title={t('order.prev')} className="w-6 h-6" />
              </div>
            )}
            {totalPage <= 10 ? (
              <>
                {Array.from({ length: totalPage }, (_, index) => (
                  <div
                    key={index}
                    className={classNames(
                      'w-8 h-8 rounded-lg border-none flex items-center justify-center cursor-pointer rounded-md text-kiwi-elements-textPrimary bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundPrimary hover:text-kiwi-elements-button-solid-text',
                      {
                        'bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text':
                          pageNum === index + 1,
                      },
                    )}
                    onClick={() => setPageNum(index + 1)}
                  >
                    {index + 1}
                  </div>
                ))}
              </>
            ) : (
              <>
                {/* Always show the first page */}
                <div
                  className={classNames(
                    'w-8 h-8 rounded-lg border-none flex items-center justify-center cursor-pointer rounded-md text-kiwi-elements-textPrimary bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundPrimary hover:text-kiwi-elements-button-solid-text',
                    {
                      'bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text': pageNum === 1,
                    },
                  )}
                  onClick={() => setPageNum(1)}
                >
                  1
                </div>

                {/* 前部逻辑 */}
                {pageNum > 4 && <div className="w-8 h-8 rounded-lg flex items-center justify-center">...</div>}

                {/* 中间的页码 */}
                {Array.from({ length: 5 }, (_, i) => {
                  let p =
                    pageNum <= 3
                      ? i + 2 // pageNum小于等于3，显示2、3、4、5、6
                      : pageNum >= totalPage - 2
                        ? totalPage - 5 + i // pageNum接近尾部
                        : pageNum - 2 + i; // pageNum在中间

                  if (p <= 1 || p >= totalPage) return null;

                  return (
                    <div
                      key={p}
                      className={classNames(
                        'w-8 h-8 rounded-lg border-none flex items-center justify-center cursor-pointer rounded-md text-kiwi-elements-textPrimary bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundPrimary hover:text-kiwi-elements-button-solid-text',
                        {
                          'bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text': pageNum === p,
                        },
                      )}
                      onClick={() => setPageNum(p)}
                    >
                      {p}
                    </div>
                  );
                })}

                {/* 后部逻辑 */}
                {pageNum < totalPage - 3 && (
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center">...</div>
                )}

                {/* Always show the last page */}
                <div
                  className={classNames(
                    'w-8 h-8 rounded-lg border-none flex items-center justify-center cursor-pointer rounded-md text-kiwi-elements-textPrimary bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundPrimary hover:text-kiwi-elements-button-solid-text',
                    {
                      'bg-kiwi-elements-lynx-backgroundPrimary text-kiwi-elements-button-solid-text':
                        pageNum === totalPage,
                    },
                  )}
                  onClick={() => setPageNum(totalPage)}
                >
                  {totalPage}
                </div>
              </>
            )}
            {totalPage >= 5 && (
              <div
                className="w-8 h-8 rounded-lg bg-transparent flex border-1 cursor-pointer rounded-md text-kiwi-elements-textPrimary border-kiwi-elements-borderColor items-center justify-center  cursor-pointer bg-kiwi-elements-lynx-backgroundDefault hover:bg-kiwi-elements-lynx-backgroundPrimary"
                onClick={() => setPageNum(pageNum + 1)}
              >
                <img src={rightAllow} alt={t('settings.order.next')} title={t('order.next')} className="w-6 h-6" />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default PaginationClient;
