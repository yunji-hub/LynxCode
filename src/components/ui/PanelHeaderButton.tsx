import { memo } from 'react';
import { classNames } from '~/utils/classNames';
import WithTooltip from './Tooltip';

interface PanelHeaderButtonProps {
  className?: string;
  title?: string;
  id?: string;
  disabledClassName?: string;
  disabled?: boolean;
  children: string | JSX.Element | Array<JSX.Element | string>;
  onClick?: (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
}

export const PanelHeaderButton = memo(
  ({ className, disabledClassName, disabled = false, children, onClick, title, id }: PanelHeaderButtonProps) => {
    const button = (
      <button
        className={classNames(
          'flex items-center shrink-0 gap-1.5 px-1.5 rounded-md py-0.5 text-kiwi-elements-item-contentDefault bg-transparent enabled:hover:text-kiwi-elements-item-contentActive enabled:hover:bg-kiwi-elements-item-backgroundActive disabled:cursor-not-allowed',
          { [classNames('opacity-30', disabledClassName)]: disabled },
          className,
        )}
        id={id}
        disabled={disabled}
        onClick={(event) => {
          if (!disabled) {
            onClick?.(event);
          }
        }}
      >
        {children}
      </button>
    );

    return title ? <WithTooltip tooltip={title}>{button}</WithTooltip> : button;
  },
);
