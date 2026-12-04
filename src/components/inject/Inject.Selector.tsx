import React, { useEffect, useState, useRef } from 'react';
import {
  Select,
  SelectTrigger,
  SelectPortal,
  SelectIcon,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectViewport,
  SelectItemText,
  SelectItemIndicator,
} from '@radix-ui/react-select';
import { useTranslation } from 'react-i18next';
import { classNames } from '~/utils/classNames';

interface SelectItem {
  label: string;
  value: string;
}

interface InjectElementSelectorProps {
  list: SelectItem[];
  type: string;
  value: string | number;
  setValue: (value: string | number) => void;
}

const InjectElementSelector = ({ type, list, value, setValue }: InjectElementSelectorProps) => {
  const { t } = useTranslation();

  const onValueChange = (value: string | number) => {
    setValue(value);
  };

  const [placeholderText, setPlaceholderText] = useState<string | number>(t(''));
  useEffect(() => {
    if (type === 'size') {
      setPlaceholderText(t('inject.fontSize'));
    } else if (type === 'radius') {
      setPlaceholderText(t('inject.radius'));
    } else if (type === 'weight') {
      setPlaceholderText(t('inject.fontWeight'));
    }
  }, [type]);

  return (
    <Select value={value} onValueChange={onValueChange} className="viewEditorContainer">
      <SelectTrigger
        className="viewEditorContainer bg-transparent w-full hover:border-purple-300 transition-colors text-sm py-1 flex items-center justify-between outline-none focus:outline-none pl-5 text-kiwi-elements-textSecondary flex justify-between [&_:first-child]:flex-1"
        aria-label={type}
      >
        <SelectValue placeholder={placeholderText}>
          {type === 'borderStyle' ? (
            <div className={classNames('w-full flex items-center')}>
              {value === 'border-none' ? (
                <div className="">{t('backupManage.none')}</div>
              ) : (
                <div className={classNames('h-[0px] w-full border-t border-[2px]', `${value}`)}></div>
              )}
            </div>
          ) : (
            value
          )}
        </SelectValue>
        <SelectIcon className="text-violet11">
          <div className="i-ph:caret-down w-4.5 h-4.5"></div>
        </SelectIcon>
      </SelectTrigger>
      <SelectPortal>
        <SelectContent
          position="popper"
          sideOffset={5}
          className={classNames(
            'viewEditorContainer',
            'SelectContent bg-kiwi-elements-background-depth-1 w-full',
            'min-w-[8rem] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
            'data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1 relative z-[2000]',
          )}
        >
          <SelectViewport className="p-1 h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]">
            {list.map((item: SelectItem, index: number) => {
              return (
                <SelectItem
                  className={classNames(
                    'flex justify-between select-none items-center text-sm text-kiwi-elements-textSecondary p-1 hover:outline-none cusror-pointer hover:text-kiwi-elements-lynx-backgroundPrimary rounded-sm',
                    'hover:bg-kiwi-elements-lynx-backgroundDefault',
                    'data-[highlighted]:outline-none data-[highlighted]:text-kiwi-elements-lynx-backgroundPrimary',
                    `${type === 'borderStyle' ? 'flex items-center gap-2 justify-between' : ''}`,
                    '[&_span]:block [&_:first-child]:flex-1',
                  )}
                  key={index}
                  value={item.label}
                >
                  <SelectItemText>
                    {type === 'borderStyle' ? (
                      <div className={classNames('w-full flex items-center h-[30px]')}>
                        {item.label === 'none' ? (
                          <div className="">{t('backupManage.none')}</div>
                        ) : (
                          <div className={classNames('h-[0px] w-full border-t', `border-${item.label}`)}></div>
                        )}
                      </div>
                    ) : (
                      item.label
                    )}
                  </SelectItemText>
                  <SelectItemIndicator>
                    <div className="i-ph:check w-4.5 h-4.5 text-kiwi-elements-lynx-backgroundPrimary"></div>
                  </SelectItemIndicator>
                </SelectItem>
              );
            })}
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </Select>
  );
};

export default InjectElementSelector;
