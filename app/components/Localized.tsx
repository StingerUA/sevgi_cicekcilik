'use client';
import {Children,cloneElement,isValidElement,Fragment,type ReactNode,type ReactElement} from 'react';
import type {Locale} from '../../lib/i18n';
import {translateText} from '../../lib/localization';
const textProps=['placeholder','aria-label','title','alt'];
function localizeNode(node:ReactNode,locale:Locale):ReactNode{
 if(typeof node==='string')return translateText(locale,node);
 if(typeof node==='number'||node===null||node===undefined||typeof node==='boolean')return node;
 if(Array.isArray(node))return node.map((child,i)=><Fragment key={i}>{localizeNode(child,locale)}</Fragment>);
 if(isValidElement(node)){
  const element=node as ReactElement<Record<string,unknown>>;
  const props:Record<string,unknown>={};
  for(const key of textProps){const value=element.props[key];if(typeof value==='string')props[key]=translateText(locale,value);}
  if(element.props.children!==undefined)props.children=Children.map(element.props.children,child=>localizeNode(child,locale));
  return cloneElement(element,props);
 }
 return node;
}
export default function Localized({locale,children}:{locale:Locale;children:ReactNode}){return <>{localizeNode(children,locale)}</>;}
