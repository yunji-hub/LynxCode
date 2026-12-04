import { forwardRef } from 'react';
import WithTooltip from '../ui/Tooltip';

const ChatActionButton = forwardRef(
  (
    {
      toolTipContent,
      icon,
      className,
      onClick,
      id,
      disabled = false,
    }: {
      toolTipContent: string;
      icon: string;
      className?: string;
      onClick: (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
      btnTitle?: string;
      id?: string;
      disabled?: boolean;
    },
    ref: any,
  ) => {
    return (
      <WithTooltip tooltip={toolTipContent}>
        <button
          ref={ref}
          type="button"
          className={`scale-110 mr-2 ${icon} ${className ? className : ''}`}
          onClick={onClick}
          id={id}
          disabled={disabled}
        />
      </WithTooltip>
    );
  },
);

export default ChatActionButton;
