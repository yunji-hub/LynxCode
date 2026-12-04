import React, { useEffect, useState } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { DialogTitle, dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useStore } from '@nanostores/react';

import { IconButton } from '~/components/ui/IconButton';
import { classNames } from '~/utils/classNames';

import GeneratorAppListClient from './components/GeneratorApp.List';
import GeneratorAppletListClient from './components/GeneratorApplet.List';
import usePermissions from '~/lib/hooks/usePermissions';
import { CODE_PLAN_ENTERPRISE, CODE_PLAN_PRO_MONTH, CODE_PLAN_PRO_YEARLY, CODE_PLAN_QUARTER } from '~/utils/recharge';

interface GeneratorAppProps {
  open: boolean;
  onClose: () => void;
}

const GeneratorAppClient = ({ open, onClose }: GeneratorAppProps) => {
  const { t } = useTranslation();
  const locales = import.meta.env.VITE_BASE_LOCALES;

  let packageApp = { key: 'app', label: t('application.buildingModal') };
  let packageApplet = { key: 'applet', label: t('applet.appletBuildModal') };

  const [activeKey, setActiveKey] = useState(locales ? 'app' : 'applet');
  const [items, setItems] = useState<any>([]);
  const { member } = usePermissions();

  useEffect(() => {
    if (locales) {
      setItems([packageApp]);
    } else {
      if ([CODE_PLAN_ENTERPRISE, CODE_PLAN_PRO_MONTH, CODE_PLAN_PRO_YEARLY, CODE_PLAN_QUARTER].includes(member)) {
        setItems([packageApplet, packageApp]);
      } else {
        setItems([packageApplet]);
      }
    }
  }, [member]);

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
          onInteractOutside={(e) => {
            if ((e.target as HTMLElement)?.closest('[data-radix-popper-content-wrapper]')) {
              e.preventDefault(); // ✅ 阻止 Dialog 关闭
            }
          }}
        >
          <motion.div
            className={classNames(
              'fixed top-[50%] left-[50%] z-max max-h-[636px] h-[636px] md:w-[60vw] w-[96vw] max-w-[900px] translate-x-[-50%] translate-y-[-50%] border border-kiwi-elements-lynx-modalBorder rounded-lg shadow-lg bg-kiwi-elements-lynx-modalPrentBackground focus:outline-none overflowx-x-hidden overflowx-y-auto px-6 py-4 box-border',
            )}
            initial="closed"
            animate="open"
            exit="closed"
            variants={dialogVariants}
          >
            <RadixDialog.Title className="h-0"></RadixDialog.Title>
            <div className="h-full flex flex-col">
              <div className="flex justify-between items-center">
                <div className="flex-1 flex gap-[30px]">
                  {items &&
                    items.map((item: any, index: number) => {
                      return (
                        <div
                          key={index}
                          className={classNames('cursor-pointer', {
                            'text-[#757575] dark:text-[#757575]': item.key !== activeKey,
                            'text-[#000] dark:text-[#fff] font-semibold': item.key === activeKey,
                          })}
                          onClick={() => {
                            setActiveKey(item.key);
                          }}
                        >
                          <div className="leading-[22px] text-[16px]">{item.label}</div>
                          {item.key === activeKey && (
                            <div className="w-full h-[3px] flex justify-center mt-[6px]">
                              <div className="bg-[#2563EB] w-1/3 h-[3px]"></div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>

                <RadixDialog.Close asChild onClick={onClose}>
                  <IconButton icon="i-ph:x" className=" focus:outline-none" />
                </RadixDialog.Close>
              </div>
              <div className="flex-1 py-4 box-border">
                {activeKey === 'applet' && <GeneratorAppletListClient open={open} onClose={onClose} />}
                {activeKey === 'app' && <GeneratorAppListClient open={open} onClose={onClose} />}
              </div>
            </div>
          </motion.div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};

export default GeneratorAppClient;
