import * as Select from '@radix-ui/react-select';

export function BoundedModelSelect({value,options,onChange,label}:{value:string;options:{value:string;label:string}[];onChange:(value:string)=>void;label:string}){
 return <Select.Root value={value||undefined} onValueChange={onChange}>
  <Select.Trigger aria-label={label} className="w-full h-9 px-3 text-sm rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary focus:outline-none focus:ring-2 focus:ring-kiwi-elements-focus flex items-center justify-between gap-2 min-w-0">
   <span className="truncate"><Select.Value placeholder={options.find(option=>!option.value)?.label||''}/></span><Select.Icon aria-hidden>▾</Select.Icon>
  </Select.Trigger>
  <Select.Portal><Select.Content position="popper" sideOffset={4} collisionPadding={8} avoidCollisions sticky="always"
   className="z-[10000] rounded-lg border border-kiwi-elements-borderColor bg-kiwi-elements-prompt-background text-kiwi-elements-textPrimary shadow-lg overflow-hidden"
   style={{width:'var(--radix-select-trigger-width)',maxWidth:'calc(100vw - 16px)',maxHeight:'min(280px, var(--radix-select-content-available-height))'}}>
   <Select.Viewport className="p-1" style={{maxHeight:'inherit',overflowY:'auto'}}>
    {options.filter(option=>option.value).map(option=><Select.Item key={option.value} value={option.value}
     className="px-3 py-2 text-sm rounded outline-none cursor-pointer data-[highlighted]:bg-kiwi-elements-background-depth-2"
     style={{overflowWrap:'anywhere'}}><Select.ItemText>{option.label}</Select.ItemText></Select.Item>)}
   </Select.Viewport>
  </Select.Content></Select.Portal>
 </Select.Root>;
}
