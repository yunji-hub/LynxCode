import React, { useEffect, useState } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useStore } from '@nanostores/react';

import { IconButton } from '~/components/ui/IconButton';

import { classNames } from '~/utils/classNames';
import { platformList } from '~/utils/attrs';
import AppForm from './components/App.form';

interface GeneratorAppProps {
  open: boolean;
  onClose: () => void;
}

const GeneratorAppClient = ({ open, onClose }: GeneratorAppProps) => {
  const { t } = useTranslation();

  const [activeKey, setActiveKey] = useState('android');

  useEffect(() => {
    if (!open) return;
    setTimeout(() => {
      document.body.setAttribute('style', '');
    }, 100);
  }, [open]);

  return (
    <RadixDialog.Root open={open}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay asChild onClick={onClose}>
          <motion.div
            className="bg-black/50 fixed inset-0 z-max backdrop-blur-sm"
            initial="closed"
            animate="open"
            exit="closed"
            variants={dialogBackdropVariants}
          />
        </RadixDialog.Overlay>
        <RadixDialog.Content
          asChild
          forceMount
          onInteractOutside={(e) => {
            if ((e.target as HTMLElement)?.closest('[data-radix-popper-content-wrapper]')) {
              e.preventDefault(); // ✅ 阻止 Dialog 关闭
            }
          }}
        >
          <motion.div
            className={classNames(
              'fixed top-[50%] left-[50%] z-max max-h-[88vh] md:w-[60vw] w-[96vw] max-w-[720px] overflow-hidden translate-x-[-50%] translate-y-[-50%] border border-kiwi-elements-lynx-modalBorder rounded-lg shadow-lg bg-kiwi-elements-lynx-modalPrentBackground focus:outline-none overflow-hidden box-border flex flex-col',
            )}
            initial="closed"
            animate="open"
            exit="closed"
            variants={dialogVariants}
          >
            <div className="shrink-0 flex justify-between items-center px-6 border-b border-kiwi-elements-application-border min-h-16">
              <RadixDialog.Title className="flex justify-center h-full min-h-16">
                <div className="flex items-center gap-4">
                  {platformList.map((item, index: number) => {
                    return (
                      <div
                        key={index}
                        className="flex flex-col justify-center h-full cursor-pointer px-2"
                        onClick={() => setActiveKey(item.value)}
                      >
                        <div
                          className={classNames(
                            'flex-1 flex items-center text-base text-kiwi-elements-application-title',
                            {
                              'text-kiwi-elements-application-titleActive font-semibold': item.value === activeKey,
                            },
                          )}
                        >
                          {item.label}
                        </div>
                        <div className="shrink-0 flex justify-center mb-[-2px]">
                          <span
                            className={classNames('h-[3px] w-1/2 transition-all duration-300', {
                              'bg-kiwi-elements-application-tabActive': item.value === activeKey,
                              'bg-transparent': item.value !== activeKey,
                            })}
                          ></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </RadixDialog.Title>
              <RadixDialog.Close asChild onClick={onClose}>
                <IconButton icon="i-ph:x" className="focus:outline-none" />
              </RadixDialog.Close>
            </div>

            <AppForm activeKey={activeKey} onClose={onClose} />
          </motion.div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};

export default GeneratorAppClient;
