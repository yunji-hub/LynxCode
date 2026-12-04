import * as RadixDialog from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { IconButton } from '../ui/IconButton';
import { dialogVariants, dialogBackdropVariants } from '~/components/ui/Dialog';
import { classNames } from '~/utils/classNames';

interface ContactDialogProps {
  open: boolean;
  onClose: () => void;
}

export const ContactDialog = ({ open, onClose }: ContactDialogProps) => {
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
        <RadixDialog.Content aria-describedby={undefined} asChild>
          <motion.div
            className={classNames(
              'fixed top-[50%] left-[50%] z-max md:w-[40vw] w-[96vw] max-w-[500px] translate-x-[-50%] translate-y-[-50%] border border-kiwi-elements-lynx-modalBorder rounded-[16px] shadow-lg bg-kiwi-elements-lynx-modalPrentBackground focus:outline-none overflow-y-auto p-[28px] box-border',
            )}
            initial="closed"
            animate="open"
            exit="closed"
            variants={dialogVariants}
          >
            <div className="flex flex-col items-center text-center">
              <div className="w-full flex justify-between items-center mb-[16px]">
                <RadixDialog.Title className="text-[20px] leading-[28px] font-medium text-kiwi-elements-textPrimary text-left">
                  让您的应用或网站正式上线！
                </RadixDialog.Title>
                <RadixDialog.Close asChild onClick={onClose}>
                  <IconButton icon="i-ph:x" className="text-xl focus:outline-none" />
                </RadixDialog.Close>
              </div>

              <div className="text-[15px] leading-[22px] text-[#757575] dark:text-[#fff]  mb-[32px] text-left w-full">
                当前为在线预览版本。如需生成并下载全栈源码并部署至您的服务器，我们将为您提供部署支持。
              </div>

              <div className="bg-white p-[12px] rounded-xl shadow-sm mb-[24px]">
                <img src="/images/pricing/contact_me_qr.png" alt="QR Code" className="w-[240px] h-[240px] block" />
              </div>

              <div className="text-[16px] font-medium text-kiwi-elements-textPrimary pb-[24px]">
                扫码专属顾问协助完成部署对接。
              </div>
            </div>
          </motion.div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};
