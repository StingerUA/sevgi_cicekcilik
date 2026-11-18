'use client';
import {useEffect,useRef,type ReactNode} from 'react';
import type {Locale} from '../../lib/i18n';
import {translateText} from '../../lib/localization';
export default function Localized({locale,children}:{locale:Locale;children:ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const element=root.current;if(!element)return;
  const translateElement=(target:Node)=>{
   const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);
   const nodes:Text[]=[];while(walker.nextNode())nodes.push(walker.currentNode as Text);
   for(const node of nodes){
    const parent=node.parentElement;if(!parent||parent.closest('script,style,textarea,code,pre,[data-no-translate]'))continue;
    const next=translateText(locale,node.nodeValue||'');if(next!==(node.nodeValue||''))node.nodeValue=next;
   }
   const elements=target instanceof Element?[target,...Array.from(target.querySelectorAll('*'))]:Array.from((target as ParentNode).querySelectorAll?.('*')||[]);
   for(const item of elements){
    if(item.closest('script,style,textarea,code,pre,[data-no-translate]'))continue;
    for(const attr of ['placeholder','aria-label','title','alt']){
     const value=item.getAttribute(attr);if(value){const next=translateText(locale,value);if(next!==value)item.setAttribute(attr,next);}
    }
   }
  };
  translateElement(element);
  const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='characterData')translateElement(record.target.parentNode||element);else for(const node of Array.from(record.addedNodes))translateElement(node);if(record.type==='attributes')translateElement(record.target);}});
  observer.observe(element,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','aria-label','title','alt']});
  return()=>observer.disconnect();
 },[locale]);
 return <div ref={root} style={{display:'contents'}}>{children}</div>;
}
