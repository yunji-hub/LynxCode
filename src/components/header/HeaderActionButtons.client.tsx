import { useStore } from '@nanostores/react';
import { useEffect } from 'react';
import useViewport from '~/lib/hooks';
import { chatStore } from '~/lib/stores/chat';
import { workbenchStore } from '~/lib/stores/workbench';
import { classNames } from '~/utils/classNames';

interface HeaderActionButtonsProps {}

export function HeaderActionButtons({}: HeaderActionButtonsProps) {
  const showWorkbench = useStore(workbenchStore.showWorkbench);
  const { showChat } = useStore(chatStore);

  const isSmallViewport = useViewport(1024);
  const canHideChat = showWorkbench || !showChat;

  useEffect(() => {
    if (isSmallViewport) {
      if (!showWorkbench) {
        chatStore.setKey('showChat', true);
      } else {
        chatStore.setKey('showChat', false);
      }
    } else {
      chatStore.setKey('showChat', true);
    }
  }, [isSmallViewport]);

  return (
    <div className="flex">
      <div className="flex border border-kiwi-elements-borderColor rounded-md overflow-hidden">
        <Button
          active={showChat}
          disabled={!canHideChat || isSmallViewport} // expand button is disabled on mobile as it's not needed
          onClick={() => {
            if (canHideChat) {
              chatStore.setKey('showChat', !showChat);
            }
          }}
        >
          <div className="i-ph:chat-circle-text-bold text-md" />
        </Button>
        <div className="w-[1px] bg-kiwi-elements-borderColor" />
        <Button
          active={showWorkbench}
          onClick={() => {
            if (showWorkbench && !showChat) {
              chatStore.setKey('showChat', true);
            }
            
            workbenchStore.showWorkbench.set(!showWorkbench);
          }}
        >
          <div className="i-ph:code-bold text-md" />
        </Button>
      </div>
    </div>
  );
}

interface ButtonProps {
  active?: boolean;
  disabled?: boolean;
  children?: any;
  onClick?: VoidFunction;
}

function Button({ active = false, disabled = false, children, onClick }: ButtonProps) {
  return (
    <button
      className={classNames('flex items-center p-1.5', {
        'bg-kiwi-elements-item-backgroundDefault hover:bg-kiwi-elements-item-backgroundActive text-kiwi-elements-textTertiary hover:text-kiwi-elements-textPrimary':
          !active,
        'bg-kiwi-elements-item-backgroundAccent text-kiwi-elements-item-contentAccent dark:text-white':
          active && !disabled,
        'bg-kiwi-elements-item-backgroundAccent text-kiwi-elements-item-contentAccent dark:text-white cursor-not-allowed':
          disabled,
      })}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
