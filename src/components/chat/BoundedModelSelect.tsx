import {useCallback,useEffect,useRef,useState} from 'react';
import {ConfigProvider,Select,theme} from 'antd';

export function BoundedModelSelect({value,options,onChange,label}:{value:string;options:{value:string;label:string}[];onChange:(value:string)=>void;label:string}){
 const [dark,setDark]=useState(()=>document.documentElement.getAttribute('data-theme')==='dark');
 useEffect(()=>{const observer=new MutationObserver(()=>setDark(document.documentElement.getAttribute('data-theme')==='dark'));observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});return()=>observer.disconnect();},[]);
 const anchor=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false);
 const [bounds,setBounds]=useState({placement:'bottomLeft' as 'bottomLeft'|'topLeft',height:256,maxHeight:280});
 const measure=useCallback(()=>{
  if(!anchor.current)return false;
  const rect=anchor.current.getBoundingClientRect(),viewport=window.visualViewport;
  const viewportTop=viewport?.offsetTop||0;
  const dialog=anchor.current.closest('[role=dialog]')?.getBoundingClientRect();
  const top=Math.max(viewportTop,dialog?.top??viewportTop);
  const bottom=Math.min(viewportTop+(viewport?.height||window.innerHeight),dialog?.bottom??Infinity);
  const below=bottom-8-rect.bottom-4,above=rect.top-top-8-4;
  const placement:'bottomLeft'|'topLeft'=below>=280||below>=above?'bottomLeft':'topLeft';
  const available=Math.max(0,placement==='bottomLeft'?below:above);
  if(rect.bottom<=top||rect.top>=bottom||available<48){setOpen(false);return false;}
  const next={placement,height:Math.min(256,available-12),maxHeight:Math.min(280,available)};
  setBounds(previous=>previous.placement===next.placement&&previous.height===next.height&&previous.maxHeight===next.maxHeight?previous:next);
  return true;
 },[]);
 useEffect(()=>{
  if(!open)return;
  const initial=anchor.current?.getBoundingClientRect();
  const initialHeight=window.visualViewport?.height||window.innerHeight;
  const initialOffset=window.visualViewport?.offsetTop||0;
  const close=()=>{const rect=anchor.current?.getBoundingClientRect();if(!rect||!initial||Math.abs(rect.top-initial.top)>1||Math.abs(rect.bottom-initial.bottom)>1||Math.abs((window.visualViewport?.height||window.innerHeight)-initialHeight)>1||Math.abs((window.visualViewport?.offsetTop||0)-initialOffset)>1)setOpen(false);};
  const onScroll=(event:Event)=>{if(event.target instanceof Element&&event.target.closest('.ant-select-dropdown'))return;close();};
  window.addEventListener('resize',close);window.addEventListener('scroll',onScroll,true);
  window.visualViewport?.addEventListener('resize',close);window.visualViewport?.addEventListener('scroll',close);
  return()=>{window.removeEventListener('resize',close);window.removeEventListener('scroll',onScroll,true);window.visualViewport?.removeEventListener('resize',close);window.visualViewport?.removeEventListener('scroll',close);};
 },[open,measure]);
 return <ConfigProvider theme={{algorithm:dark?theme.darkAlgorithm:theme.defaultAlgorithm,token:{colorPrimary:'#5b57d6',colorBgElevated:dark?'#24272e':'#ffffff',borderRadius:8,fontSize:14,zIndexPopupBase:10000}}}><div ref={anchor} style={{minWidth:0}}><Select value={value||undefined} placeholder={options.find(option=>!option.value)?.label} options={options.filter(option=>option.value)} onChange={onChange} aria-label={label} showSearch optionFilterProp="label" style={{width:'100%',height:36}} open={open} onOpenChange={next=>setOpen(next?measure():false)}
  getPopupContainer={()=>anchor.current?.closest<HTMLElement>('[role=dialog]')||document.body} placement={bounds.placement} listHeight={bounds.height} virtual={false}
  styles={{popup:{root:{maxHeight:bounds.maxHeight,overflowY:'auto',maxWidth:'calc(100vw - 16px)'}}}}/></div></ConfigProvider>;
}

