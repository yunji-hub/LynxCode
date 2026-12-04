import { atom } from 'nanostores';
import { useStore } from '@nanostores/react';

export const iframeLoaded = atom<boolean>(false); // 页面是否加载成功
export const isClearAll = atom<boolean>(false); // 全部清除的状态
export const isSaveAll = atom<boolean>(false); // 编辑执行保存操作
export const isViewEditor = atom<boolean>(false); // 是否可以显示编辑选择的悬浮框
export const isInjectElement = atom<boolean>(false); // 是否开始可视化编辑
export const currentEditorElementId = atom<string | null>(null); // 当前的元素 id
export const newEditorElements = atom<Record<string, any> | null>(null); // 当前注入的元素属性
export const oldEditorElements = atom<Record<string, any> | null>(null); // 是否注入元素属性 -- 旧的
export const editRunAction = atom<boolean>(false);
export const pluginEditorLanguage = atom<string>('react');

// 注入元素的位置
export const injectElementPosition = atom<Record<string, any> | null>(null);
// iframe 的位置
export const iframePosition = atom<Record<string, any> | null>(null);

// 数据重置
export const clearViewEditorAllData = () => {
  // 数据
  oldEditorElements.set(null);
  newEditorElements.set(null);
  currentEditorElementId.set(null);
  isInjectElement.set(false);
  isViewEditor.set(false);
};

const initInectElement = () => {
  const obj = {
    tagName: 'P',
    id: '',
    className:
      'text-xl text-gray-600 mb-8 leading-relaxed bg-[url(https://source.example.com/example/lynx/1912106885873504258/2025/12/24/3b547ba02f834e7693ca654f8c5d9b25.png)] bg-no-repeat bg-center bg-cover bg-inherit"}',
    attributes: {
      class:
        'text-xl text-gray-600 mb-8 leading-relaxed bg-[url(https://source.example.com/example/lynx/1912106885873504258/2025/12/24/3b547ba02f834e7693ca654f8c5d9b25.png)] bg-no-repeat bg-center bg-cover bg-inherit"}',
      'data-plugin-language': 'react',
      'data-plugin-tag-content':
        '%E7%8B%B8%E8%8A%B1%E7%8C%AB%E6%98%AF%E4%B8%AD%E5%9B%BD%E6%9C%AC%E5%9C%9F%E7%8C%AB%E7%A7%8D%EF%BC%8C%E6%9C%89%E7%9D%80%E6%82%A0%E4%B9%85%E7%9A%84%E5%8E%86%E5%8F%B2%E5%92%8C%E7%8B%AC%E7%89%B9%E7%9A%84%E9%AD%85%E5%8A%9B%E3%80%82%E5%AE%83%E4%BB%AC%E8%81%AA%E6%98%8E%E3%80%81%E7%8B%AC%E7%AB%8B%E3%80%81%E9%80%82%E5%BA%94%E5%8A%9B%E5%BC%BA%EF%BC%8C%0A%20%20%20%20%20%20%20%20%20%20%20%20%20%20%E6%98%AF%E7%90%86%E6%83%B3%E7%9A%84%E5%AE%B6%E5%BA%AD%E4%BC%B4%E4%BE%A3%E7%8C%AB%E3%80%82%E8%AE%A9%E6%88%91%E4%BB%AC%E4%B8%80%E8%B5%B7%E4%BA%86%E8%A7%A3%E8%BF%99%E4%BA%9B%E7%BE%8E%E4%B8%BD%E7%9A%84%E7%8C%AB%E5%92%AA%E5%90%A7%EF%BC%81',
      'data-plugin-component-file-path': 'src%2Fcomponents%2FHero.jsx',
      'data-plugin-component-file-name': 'Hero.jsx',
      'data-plugin-component-unique-id': 'src%2Fcomponents%2FHero.jsx%3A11%3A12%3A14%3A16',
      'data-plugin-start-line-column': '11%3A12',
      'data-plugin-end-line-column': '14%3A16',
      'data-plugin-tag-name': 'p',
      'data-plugin-component-context':
        '%7B%22className%22%3A%22text-xl%20text-gray-700%20mb-8%20bg-%5Burl(https%3A%2F%2Fsource.example.com%2Fexample%2Flynx%2F1912106885873504258%2F2025%2F12%2F24%2F3b547ba02f834e7693ca654f8c5d9b25.png)%5D%20bg-no-repeat%20bg-center%20bg-cover%20bg-inherit%22%7D',
      'data-plugin-has-element-children': 'false',
      'data-example-selected': 'true',
      'data-plugin-element-map': false,
    },
    elementText:
      '狸花猫是中国本土猫种，有着悠久的历史和独特的魅力。它们聪明、独立、适应力强， 是理想的家庭伴侣猫。让我们一起了解这些美丽的猫咪吧！',
  };

  isInjectElement.set(true);
  currentEditorElementId.set('src%2Fpages%2FHomePage.jsx%3A17%3A18%3A19%3A22');
  oldEditorElements.set({
    'src%2Fpages%2FHomePage.jsx%3A17%3A18%3A19%3A22': obj,
  });
  newEditorElements.set({
    'src%2Fpages%2FHomePage.jsx%3A17%3A18%3A19%3A22': {
      newClassName: '',
    },
  });
  isViewEditor.set(true);
};

// initInectElement();
