import * as Tooltip from '@radix-ui/react-tooltip';
import { useEffect, useState } from 'react';
import { classNames } from '~/utils/classNames';

interface TooltipProps {
  tooltip: React.ReactNode;
  children: React.ReactNode;
  sideOffset?: number;
  className?: string;
  arrowClassName?: string;
  tooltipStyle?: React.CSSProperties;
  position?: 'top' | 'bottom' | 'left' | 'right';
  maxWidth?: number;
  delay?: number;
  open?: boolean; // 控制是否受控
  timeout?: number; // 自动关闭时间，受控时生效
  onRequestClose?: () => void; // 自动关闭时调用
  dataTrackId?: string;
  dataTrackText?: string;
}

const DEFAULT_TIMEOUT = 2500;

const WithTooltip = ({
  tooltip,
  children,
  sideOffset = 5,
  className = '',
  arrowClassName = '',
  tooltipStyle = {},
  position = 'top',
  maxWidth = 120,
  delay = 0,
  open,
  timeout,
  onRequestClose,
  dataTrackId = '',
  dataTrackText = ''
}: TooltipProps) => {
  const isControlled = typeof open === 'boolean';
  const [internalOpen, setInternalOpen] = useState(false);

  // 控制超时关闭逻辑（仅在受控模式）
  useEffect(() => {
    if (isControlled && open) {
      const closeDelay = typeof timeout === 'number' ? timeout : DEFAULT_TIMEOUT;
      const timer = setTimeout(() => {
        onRequestClose?.();
      }, closeDelay);
      return () => clearTimeout(timer);
    }
  }, [open, timeout, onRequestClose, isControlled]);

  return (
    <Tooltip.Root
      delayDuration={delay}
      open={isControlled ? open : internalOpen}
      onOpenChange={(v) => {
        // 非受控时才需要内部更新状态
        if (!isControlled) {
          setInternalOpen(v);
          if (dataTrackId && dataTrackText) {
            // @ts-ignore
            window?.tracker?.trackAction('click', { id: dataTrackId, text: dataTrackText });
          }
        }
        // 如果是受控，且关闭了 tooltip，也通知父组件
        if (isControlled && !v) {
          onRequestClose?.();
        }
      }}
    >
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={position}
          className={`
            z-[2000]
            px-2.5
            py-1.5
            max-h-[300px]
            select-none
            rounded-md
            bg-kiwi-elements-background-depth-6
            text-kiwi-elements-background-depth-7
            text-sm
            leading-tight
            shadow-lg
            animate-in
            fade-in-0
            zoom-in-95
            data-[state=closed]:animate-out
            data-[state=closed]:fade-out-0
            data-[state=closed]:zoom-out-95
            ${className}
          `}
          sideOffset={sideOffset}
          style={{
            maxWidth,
            ...tooltipStyle,
          }}
        >
          <div className={classNames('break-words break-all whitespace-pre-wrap text-sm')} style={{ maxWidth }}>
            {tooltip}
          </div>
          <Tooltip.Arrow
            className={`
              fill-kiwi-elements-background-depth-6
              ${arrowClassName}
            `}
            width={12}
            height={6}
          />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
};

export default WithTooltip;
