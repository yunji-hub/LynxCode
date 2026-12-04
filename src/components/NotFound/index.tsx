import { useStore } from '@nanostores/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { authStore } from '~/lib/stores/auth';

const NotFound = () => {
  const { t } = useTranslation();
  const locales = import.meta.env.VITE_BASE_LOCALES === 'locales';

  const auth = useStore(authStore);
  return (
    <div className="flex-1 container mx-auto">
      <div className="container mx-auto max-w-4xl text-center pt-26">
        <h1 className="text-5xl font-bold text-black dark:text-gray-100 mb-6">{t('notFound.title')}</h1>
        <p className="text-lg text-gray-400 mb-8">{t('notFound.subTitle')}</p>

        {/* 常见导航 */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-10 text-left">
          <a
            href="https://document.example.com/"
            target="_blank"
            data-wpel-link="external"
            rel="nofollow external noopener noreferrer"
            className="text-gray-400 dark:text-[#787C81] block bg-[#F5F6F8] dark:bg-[#1E1E1E] p-4 rounded-xl hover:bg-gray-700 transition"
          >
            {t('notFound.ask1')}
          </a>
          <a
            href="/chat"
            className="text-gray-400 dark:text-[#787C81] block bg-[#F5F6F8] dark:bg-[#1E1E1E] p-4 rounded-xl hover:bg-gray-700 transition"
          >
            {t('notFound.ask2')}
          </a>
          <a
            href="/chat"
            className="text-gray-400 dark:text-[#787C81] block bg-[#F5F6F8] dark:bg-[#1E1E1E] p-4 rounded-xl hover:bg-gray-700 transition"
          >
            {t('notFound.ask3')}
          </a>
          <a
            target="_blank"
            href="https://lynx.example.com/cases"
            className="text-gray-400 dark:text-[#787C81] block bg-[#F5F6F8] dark:bg-[#1E1E1E] p-4 rounded-xl hover:bg-gray-700 transition"
          >
            {t('notFound.ask4')}
          </a>
          <a
            target="_blank"
            href="https://lynx.example.com/news"
            className="text-gray-400 dark:text-[#787C81] block bg-[#F5F6F8] dark:bg-[#1E1E1E] p-4 rounded-xl hover:bg-gray-700 transition"
          >
            {t('notFound.ask5')}
          </a>
          {auth && auth?.token && (
            <a
              href="/chat/pricing"
              className="text-gray-400 dark:text-[#787C81] block bg-[#F5F6F8] dark:bg-[#1E1E1E] p-4 rounded-xl hover:bg-gray-700 transition"
            >
              {t('notFound.ask6')}
            </a>
          )}
        </div>

        {/* 可能发生的情况 */}
        <div className="bg-[#F5F6F8] dark:bg-[#1E1E1E] rounded-xl p-8 text-left mb-10">
          <h2 className="text-xl font-semibold text-[#000] dark:text-[#fff] mb-4">{t('notFound.maybeHanppend')}</h2>
          <ul className="list-disc list-inside text-gray-400 dark:text-[#787C81] space-y-4">
            <li>{t('notFound.qs1')}</li>
            <li>{t('notFound.qs2')}</li>
            <li>{t('notFound.qs3')}</li>
          </ul>
        </div>

        {/* 返回首页按钮 */}
        <a
          href="/chat"
          className="inline-block px-6 py-3 bg-blue-600 text-white text-lg rounded-xl shadow hover:bg-blue-700 transition-colors duration-300"
        >
          {t('notFound.backHome')}
        </a>
      </div>
    </div>
  );
};

export default NotFound;
