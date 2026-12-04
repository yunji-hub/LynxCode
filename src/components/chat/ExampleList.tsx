import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import il8n from '~/locales/il8n';
import { classNames } from '~/utils/classNames';

const ExampleListWindow = ({ handlerExample }: any) => {
  const { t } = useTranslation();
  const host = window.location.host;

  const exampleListNormal = [
    {
      title: t('example.ex1'),
      label: t('example.ex11'),
      key: 'ex1',
    },
    {
      title: t('example.ex2'),
      label: t('example.ex21'),
      key: 'ex2',
    },
    {
      title: t('example.ex3'),
      label: t('example.ex31'),
      key: 'ex3',
    },
    {
      title: t('example.ex4'),
      label: t('example.ex41'),
      key: 'ex4',
    },
    {
      title: t('example.ex5'),
      label: t('example.ex51'),
      key: 'ex5',
    },
  ];
  const exampleListWeb = [
    {
      title: t('exampleWeb.ex1'),
      label: t('exampleWeb.ex11'),
      key: 'ex1',
    },
    {
      title: t('exampleWeb.ex2'),
      label: t('exampleWeb.ex21'),
      key: 'ex2',
    },
    {
      title: t('exampleWeb.ex3'),
      label: t('exampleWeb.ex31'),
      key: 'ex3',
    },
    {
      title: t('exampleWeb.ex4'),
      label: t('exampleWeb.ex41'),
      key: 'ex4',
    },
    {
      title: t('exampleWeb.ex5'),
      label: t('exampleWeb.ex51'),
      key: 'ex5',
    },
  ];
  const exampleListH5 = [
    {
      title: t('exampleH5.ex1'),
      label: t('exampleH5.ex11'),
      key: 'ex1',
    },
    {
      title: t('exampleH5.ex2'),
      label: t('exampleH5.ex21'),
      key: 'ex2',
    },
    {
      title: t('exampleH5.ex3'),
      label: t('exampleH5.ex31'),
      key: 'ex3',
    },
    {
      title: t('exampleH5.ex4'),
      label: t('exampleH5.ex41'),
      key: 'ex4',
    },
    {
      title: t('exampleH5.ex5'),
      label: t('exampleH5.ex51'),
      key: 'ex5',
    },
  ];
  const exampleListApp = [
    {
      title: t('exampleApp.ex1'),
      label: t('exampleApp.ex11'),
      key: 'ex1',
    },
    {
      title: t('exampleApp.ex2'),
      label: t('exampleApp.ex21'),
      key: 'ex2',
    },
    {
      title: t('exampleApp.ex3'),
      label: t('exampleApp.ex31'),
      key: 'ex3',
    },
    {
      title: t('exampleApp.ex4'),
      label: t('exampleApp.ex41'),
      key: 'ex4',
    },
    {
      title: t('exampleApp.ex5'),
      label: t('exampleApp.ex51'),
      key: 'ex5',
    },
  ];

  const [exampleList, setExampleList] = useState(exampleListNormal);

  useEffect(() => {
    setExampleList(host.startsWith('wangzhan') ? exampleListWeb
      : host.startsWith('h5') ? exampleListH5
      : host.startsWith('app') ? exampleListApp
      : exampleListNormal);
  }, [host, il8n.language]);

  return (
    <div id="examples">
      <div className="flex flex-wrap justify-center items-center mt-[32px] gap-[12px]">
        {exampleList.map((item, index) => (
          <button
            type="button"
            key={item.key}
            className={classNames(
              'cursor-pointer text-[#252627] bg-[#F4F5F7] dark:text-[#BFBFBF] dark:bg-[#1A1A1B] px-[20px] py-[10px] text-[14px] leading-[20px] rounded-[8px] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] shrink-0',
            )}
            id={`example-item-${index}`}
            data-track="true"
            onClick={() => {
              handlerExample && handlerExample(item);
            }}
          >
            {item.title}
          </button>
        ))}
      </div>
    </div>
  );
};

export default ExampleListWindow;
