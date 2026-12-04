import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';

interface WithPopoverProps {
  tooltip: React.ReactNode;
  children: React.ReactNode;
  sideOffset?: number;
  className?: string;
  arrowClassName?: string;
  tooltipStyle?: React.CSSProperties;
  position?: 'top' | 'bottom' | 'left' | 'right';
  maxWidth?: number;
  windowURL?: string;
  membership?: string;
  container?: any;
}

const WithPopover = ({
  tooltip,
  children,
  sideOffset = 5,
  className = '',
  arrowClassName = '',
  tooltipStyle = {},
  position = 'top',
  maxWidth = 150,
  windowURL = '',
  membership = '',
  container = null,
}: WithPopoverProps) => {
  const [open, setOpen] = useState(false);

  return (
    <Popover.Root>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          onPointerDownOutside={(e) => e.preventDefault()}
          side={position}
          sideOffset={sideOffset}
          className={`
            z-[20000]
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
          style={{
            maxWidth,
            ...tooltipStyle,
          }}
        >
          <div className="break-all whitespace-pre-wrap text-sm" style={{ maxWidth }}>
            {tooltip}
            {windowURL && (
              <>
                ({membership}
                <a href={windowURL} target="_blank" className="text-[#2563eb] underline">
                  {windowURL}
                </a>
                )
              </>
            )}
          </div>
          <Popover.Arrow className={arrowClassName} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

export default WithPopover;
