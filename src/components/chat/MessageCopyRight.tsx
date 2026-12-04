import React, { useState } from 'react';
import { Modal, Button } from 'antd';
import { useTranslation } from 'react-i18next';

const MessageCopyright: React.FC = () => {
  const { i18n } = useTranslation();
  const [visible, setVisible] = useState(false);

  const showModal = () => {
    setVisible(true);
  };

  const handleCancel = () => {
    setVisible(false);
  };

  if (i18n.language.startsWith('en')) {
    return (
      <>
        <div className="text-base text-[#999] dark:text-[#ccc]">
          This content is AI-generated. By continuing, you acknowledge the{' '}
          <button type="button" className="underline" onClick={showModal}>Copyright notice</button>.
        </div>
        <Modal title="Copyright notice" open={visible} onCancel={handleCancel} footer={null} centered width={550}>
          <p>Review generated content before publishing or using it commercially.</p>
          <dl className="space-y-2 mt-3">
            <dt className="font-semibold">1. Fonts</dt>
            <dd>Generated projects aim to use open-source or system fonts. Check the license of each font, especially custom or commercial fonts. For commercial projects, use fonts with clear permissions or fonts you have licensed.</dd>
            <dt className="font-semibold">2. Images</dt>
            <dd>Check image sources and usage rights. For uploaded or replacement images, confirm that you have permission for your intended use, including commercial display and distribution.</dd>
            <dt className="font-semibold">3. Before publishing</dt>
            <dd>LynxCode helps generate applications and prototypes. Reviewing fonts and images before launch can help avoid licensing problems.</dd>
          </dl>
        </Modal>
      </>
    );
  }

  return (
    <>
      <div className="text-base text-[#999] dark:text-[#ccc]">
        本内容由 AI 生成，继续使用即表示您已阅读并同意
        <span className="cursor-pointer text-[#333] dark:text-[#fff]" onClick={showModal}>
          《版权声明》
        </span>
      </div>

      <Modal
        title="版权声明"
        open={visible}
        onCancel={handleCancel}
        footer={null}
        centered
        width={550}
        classNames={{
          title: 'text-[#000] dark:text-white',
        }}
      >
        <div className="mt-4">
          <p className="text-base text-[#333] dark:text-[#ccc] ">
            为帮助您降低项目中的版权风险，LynxCode
            在生成内容时已经做了一些基础处理。但如果您的项目需要对外发布或用于商业用途，建议在使用前简单检查一下相关内容。
          </p>
          <dl className="space-y-2 mt-3">
            <dt className="font-semibold text-[#333] dark:text-white">1. 字体使用说明</dt>
            <dd className=" text-[#666] dark:text-[#ccc]">
              默认策略：LynxCode
              生成应用时默认使用开源字体或系统字体栈（字体栈会根据用户设备自动匹配可用字体），以减少兼容性和潜在的版权风险。
            </dd>
            <dd className=" text-[#666] dark:text-[#ccc]">
              需要您注意：字体的授权政策可能会发生变化，部分字体（如品牌定制字体或特定商业字体）在商业使用时可能需要单独获得授权。
            </dd>
            <dd className=" text-[#666] dark:text-[#ccc]">
              安全操作建议：如果您的项目用于商业场景，建议您将字体替换为授权清晰、明确支持免费商用的字体（例如 Google
              Fonts 中的字体），或使用您已购买授权的字体，这样使用起来会更安心。
            </dd>
            <dt className="font-semibold text-[#333] dark:text-white">2. 关于图片</dt>
            <dd className=" text-[#666] dark:text-[#ccc]">
              默认策略：LynxCode 生成应用时使用的图片，来自可免费使用的素材来源。
            </dd>
            <dd className=" text-[#666] dark:text-[#ccc]">
              需要您注意：如果您自行上传或替换图片，请确认这些图片是您有权使用的，并且支持您当前的使用方式（例如用于商业展示、发布或分发）。
            </dd>
            <dt className="font-semibold text-[#333] dark:text-white">3. 使用前的小建议</dt>
            <dd className=" text-[#666] dark:text-[#ccc]">
              LynxCode
              是一款帮助您快速生成应用和原型的工具。在正式上线或用于商业项目之前，花一点时间检查字体和图片的使用情况，可以有效避免后续不必要的风险。
            </dd>
          </dl>
        </div>
      </Modal>
    </>
  );
};

export default MessageCopyright;
