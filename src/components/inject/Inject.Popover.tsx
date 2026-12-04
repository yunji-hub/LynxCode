import React, { useEffect, useState, useRef } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@radix-ui/react-tabs';
import { useStore } from '@nanostores/react';
import { useTranslation } from 'react-i18next';
import { Popover, ColorPicker } from 'antd';
import WithTooltip from '~/components/ui/Tooltip';

import { ColorsList, findColors } from '~/utils/attrs';
import { classNames } from '~/utils/classNames';
import ViewUpload from '../viewEditor/ViewUpload';

interface InjectElementPopoverProps {
  type: string;
  value: string | number;
  setValue: (value: string | number) => void;
  bgImgUrl?: string;
  setBgImgUrl?: (path: string) => void;
  setBgUploadUrl?: (path: string) => void;
}

interface PopoverContetnNodeProps {
  value: string | number;
  type: string;
  setValue: (value: string | number) => void;
  panel: any;
  takKey: string;
  setTakKey: (value: string) => void;
  bgImgUrl?: string;
  setBgImgUrl?: (path: string) => void;
  setBgUploadUrl?: (path: string) => void;
  setPopoverOpen:(open: boolean) => void;
}

const PopoverContetnNode = ({
  setValue,
  type,
  value,
  panel,
  takKey,
  setTakKey,
  bgImgUrl,
  setBgImgUrl,
  setBgUploadUrl,
  setPopoverOpen
}: PopoverContetnNodeProps) => {
  const { t } = useTranslation();

  const types = [
    { label: t('inject.preset'), value: 'preset' },
    { label: t('inject.customer'), value: 'customer' },
    { label: t('inject.img'), value: 'upload' },
  ];

  const onValueChange = (value: string) => {
    setTakKey(value);
  };

  return (
    <Tabs
      className="flex min-w-[280px] max-w-[280px] max-h-[320px] flex-col"
      defaultValue={takKey}
      onValueChange={onValueChange}
    >
      <TabsList className="flex justify-center gap-1 mb-4 shrink-0">
        {types.map((item: any) => {
          if (type !== 'bg' && item.value === 'upload') return null;
          return (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className={classNames(
                'bg-transparent rounded-lg px-3 py-1.5 text-sm font-medium',
                'transition-all focus-visible:outline-none',
                'data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm',
                {
                  'border border-[#2663eb] box-border': item.value === takKey,
                },
              )}
            >
              {item.label}
            </TabsTrigger>
          );
        })}
      </TabsList>
      <TabsContent value="preset" className="pr-2 overflow-y-auto">
        {ColorsList.map((item: any, index: number) => {
          return (
            <div className="mb-3" key={index}>
              <h2 className="mb-2 text-md font-semibold text-kiwi-elements-textSecondary">{item.label}</h2>
              <div className="flex flex-wrap gap-2">
                {item.colors.map((color: any, cindex: number) => {
                  let styles: any = { backgroundColor: color.color };
                  if (color.label === 'Transparent') {
                    styles = {
                      ...styles,
                      backgroundImage:
                        'repeating-conic-gradient(rgb(240, 240, 240) 0%, rgb(240, 240, 240) 25%, rgb(255, 255, 255) 0%, rgb(255, 255, 255) 50%)',
                    };
                  } else if (color.label === 'Inherit') {
                    styles = {
                      ...styles,
                      backgroundColor: '#000000',
                    };
                  }

                  return (
                    <WithTooltip tooltip={color.label} key={cindex}>
                      <div
                        className={`w-8 h-8 rounded-md cursor-pointer bg-${color.value}`}
                        onClick={() => {
                          setValue(`${type}-${color.value}`);
                        }}
                        style={styles}
                      />
                    </WithTooltip>
                  );
                })}
              </div>
            </div>
          );
        })}
      </TabsContent>
      <TabsContent value="customer" className="flex justify-center">
        {panel}
      </TabsContent>
      <TabsContent value="upload" className="flex justify-center w-ful h-[320px]">
        <ViewUpload imgUrl={bgImgUrl} setImgUrl={setBgImgUrl} setUploadUrl={setBgUploadUrl} type={type} setPopoverOpen={setPopoverOpen} />
      </TabsContent>
    </Tabs>
  );
};

const InjectElementPopover = ({
  type,
  value,
  setValue,
  bgImgUrl,
  setBgImgUrl,
  setBgUploadUrl,
}: InjectElementPopoverProps) => {
  const { t } = useTranslation();

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [currentColor, setCurrentColor] = useState('');
  const [takKey, setTakKey] = useState<string>('preset');

  useEffect(() => {
    try {
      let tempValue = String(value)?.replace('bg-', '').replace('text-', '').replace('border-', '');
      if (tempValue.startsWith('[#')) {
        tempValue = tempValue.replace(']', '').replace('[', '');
        setCurrentColor(tempValue);
      } else {
        const nowColor = findColors(tempValue);
        setCurrentColor(nowColor);
      }
    } catch (err: any) {}
  }, [value]);

  useEffect(() => {
    if (type === 'bg' && bgImgUrl) {
      setTakKey('upload');
    }
  }, [type, bgImgUrl]);

  const colorChange = (color: any, css: string) => {
    let colorString = color.toHexString();
    setValue(`${type}-[${colorString}]`);
    setCurrentColor(colorString);
  };

  return (
    <div className={classNames('flex flex-1 w-full items-center form-color-picker-wrapper')}>
      <ColorPicker
        value={currentColor}
        onChange={colorChange}
        placement="topLeft"
        open={popoverOpen}
        classNames={{
          popup: {
            root: 'viewEditorContainer',
          },
        }}
        onOpenChange={(open: boolean) => {
          setPopoverOpen(open);
        }}
        panelRender={(panel) => {
          return (
            <PopoverContetnNode
              value={value}
              setValue={setValue}
              panel={panel}
              type={type}
              takKey={takKey}
              setTakKey={setTakKey}
              bgImgUrl={bgImgUrl}
              setBgImgUrl={setBgImgUrl}
              setBgUploadUrl={setBgUploadUrl}
              setPopoverOpen={setPopoverOpen}
            />
          );
        }}
        // showText={(color) => <span className="text-sm text-kiwi-elements-textSecondary">{value}</span>}
      >
        <div className="w-full h-full flex items-center gap-2 cursor-pointer">
          {type === 'bg' ? (
            <>
              {bgImgUrl ? (
                <div
                  className="w-[20px] h-[20px] overflow-hidden rounded-[4px] border border-[#dcdfe6] p-1 box-border"
                  style={{
                    backgroundImage: `url(${bgImgUrl})`,
                    backgroundSize: 'contain',
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'center',
                  }}
                ></div>
              ) : (
                <div
                  className={classNames('relative w-[20px] h-[20px] rounded-[4px] border border-[#dcdfe6]', {
                    'after:content-[""] after:absolute after:left-0 after:top-1/2 after:w-full after:h-[1px] after:bg-[#ff4d4f] after:-translate-y-1/2 after:-rotate-45':
                      !currentColor || String(currentColor).trim() === '',
                  })}
                  style={{ background: currentColor }}
                ></div>
              )}
            </>
          ) : (
            <div
              className={classNames('relative w-[20px] h-[20px] rounded-[4px] border border-[#dcdfe6]', {
                'after:content-[""] after:absolute after:left-0 after:top-1/2 after:w-full after:h-[1px] after:bg-[#ff4d4f] after:-translate-y-1/2 after:-rotate-45':
                  !currentColor || String(currentColor).trim() === '',
              })}
              style={{ background: currentColor }}
            ></div>
          )}
          <div className=" text-sm text-kiwi-elements-textSecondary cursor-pointer">
            {type === 'bg' && bgImgUrl ? t('inject.imgTooltip') : value}
          </div>
        </div>
      </ColorPicker>
    </div>
  );
};

export default InjectElementPopover;
