'use client';
import {useEffect,type ReactNode} from 'react';
import type {Locale} from '../../lib/i18n';
import {translateText} from '../../lib/localization';
export default function Localized({locale,children}:{locale:Locale;children:ReactNode}){
 useEffect(()=>{
  document.documentElement.lang=locale;
  const titles={tr:'Gooby — Ege’nin lezzeti, kapınızda',en:'Gooby — Aegean flavours, delivered to your door',ru:'Gooby — Вкусы Эгейского побережья у вашей двери'};
  const descriptions={tr:'Gooby ile peynir, zeytin, bal ve yöresel lezzetleri keşfedin.',en:'Discover cheeses, olives, honey and regional specialities with Gooby.',ru:'Откройте для себя сыры, оливки, мёд и местные продукты вместе с Gooby.'};
  document.title=titles[locale];
  const meta=document.querySelector('meta[name="description"]');if(meta)meta.setAttribute('content',descriptions[locale]);
  const element=document.getElementById('root');if(!element)return;
  const translateElement=(target:Node)=>{
   if(target.nodeType===Node.TEXT_NODE){
    const parent=target.parentElement;
    if(parent&&!parent.closest('script,style,textarea,code,pre,[data-no-translate]')){
     const value=target.nodeValue||'',next=translateText(locale,value);if(next!==value)target.nodeValue=next;
    }
    return;
   }
   const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);
   const nodes:Text[]=[];while(walker.nextNode())nodes.push(walker.currentNode as Text);
   for(const node of nodes){
    const parent=node.parentElement;if(!parent||parent.closest('script,style,textarea,code,pre,[data-no-translate]'))continue;
    const value=node.nodeValue||'',next=translateText(locale,value);if(next!==value)node.nodeValue=next;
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
  const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='characterData')translateElement(record.target.parentNode||element);else if(record.type==='attributes')translateElement(record.target);else for(const node of Array.from(record.addedNodes))translateElement(node);}});
  observer.observe(element,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','aria-label','title','alt']});
  return()=>observer.disconnect();
 },[locale]);
 return <>{children}</>;
}
