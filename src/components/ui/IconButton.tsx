import { memo } from 'react';
import { classNames } from '~/utils/classNames';

import WithTooltip from '~/components/ui/Tooltip';

type IconSize = 'sm' | 'md' | 'lg' | 'xl' | 'xxl';

interface BaseIconButtonProps {
  size?: IconSize;
  className?: string;
  id?: string;
  iconClassName?: string;
  disabledClassName?: string;
  title?: string;
  disabled?: boolean;
  position?: 'top' | 'right' | 'bottom' | 'left';
  onClick?: (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
}

type IconButtonWithoutChildrenProps = {
  icon?: string;
  children?: undefined;
} & BaseIconButtonProps;

type IconButtonWithChildrenProps = {
  icon?: undefined;
  children: string | JSX.Element | JSX.Element[];
} & BaseIconButtonProps;

type IconButtonProps = IconButtonWithoutChildrenProps | IconButtonWithChildrenProps;

export const IconButton = memo(
  ({
    icon,
    size = 'xl',
    className,
    iconClassName,
    disabledClassName,
    disabled = false,
    title,
    onClick,
    children,
    position = 'top',
    id,
  }: IconButtonProps) => {
    return (
      <>
        {title ? (
          <WithTooltip tooltip={title} position={position}>
            <button
              className={classNames(
                'flex items-center text-kiwi-elements-item-contentDefault bg-transparent enabled:text-kiwi-elements-item-contentActive rounded-md p-1 gap-1 enabled:hover:bg-kiwi-elements-item-backgroundActive disabled:cursor-not-allowed',
                {
                  [classNames('opacity-70', disabledClassName)]: disabled,
                },
                className,
              )}
              disabled={disabled}
              onClick={(event) => {
                if (disabled) {
                  return;
                }

                onClick?.(event);
              }}
              id={id}
            >
              {children ? children : <div className={classNames(icon, getIconSize(size), iconClassName)}></div>}
            </button>
          </WithTooltip>
        ) : (
          <button
            className={classNames(
              'flex items-center text-kiwi-elements-item-contentDefault bg-transparent enabled:text-kiwi-elements-item-contentActive rounded-md p-1 enabled:hover:bg-kiwi-elements-item-backgroundActive disabled:cursor-not-allowed',
              {
                [classNames('opacity-70', disabledClassName)]: disabled,
              },
              className,
            )}
            title={title}
            disabled={disabled}
            onClick={(event) => {
              if (disabled) {
                return;
              }

              onClick?.(event);
            }}
            id={id}
          >
            {children ? children : <div className={classNames(icon, getIconSize(size), iconClassName)}></div>}
          </button>
        )}
      </>
    );
  },
);

function getIconSize(size: IconSize) {
  if (size === 'sm') {
    return 'text-sm';
  } else if (size === 'md') {
    return 'text-md';
  } else if (size === 'lg') {
    return 'text-lg';
  } else if (size === 'xl') {
    return 'text-xl';
  } else {
    return 'text-2xl';
  }
}
