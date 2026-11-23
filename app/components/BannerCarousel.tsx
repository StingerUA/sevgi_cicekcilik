'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';

type Banner={id:string;kind:'announcement'|'image'|'video';title:string;body:string;media_url?:string|null;button_text?:string;button_url?:string};
type Gesture={pointerId:number;startX:number;startY:number;lastX:number;lastTime:number;velocity:number;dragging:boolean};

export default function BannerCarousel(){
 const [items,setItems]=useState<Banner[]>([]);
 const [index,setIndex]=useState(0);
 const [dragX,setDragX]=useState(0);
 const [settle,setSettle]=useState<-1|0|1>(0);
 const gesture=useRef<Gesture|null>(null);
 const viewport=useRef<HTMLDivElement|null>(null);
 const finishing=useRef(false);

 useEffect(()=>{let live=true;fetch('/api/banners',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<Banner[]>:Promise.resolve([] as Banner[])).then(v=>{if(live)setItems(Array.isArray(v)?v:[]);}).catch(()=>{});return()=>{live=false};},[]);
 useEffect(()=>{if(items.length<2||gesture.current)return;const timer=window.setInterval(()=>{setIndex(i=>(i+1)%items.length);},15000);return()=>window.clearInterval(timer);},[items.length,index]);
 useEffect(()=>{if(index>=items.length)setIndex(0);},[index,items.length]);

 const finishSlide=(direction:-1|1)=>{if(items.length<2||finishing.current)return;finishing.current=true;setSettle(direction);setDragX(0);};
 const onPointerDown=(e:React.PointerEvent<HTMLDivElement>)=>{
  if(items.length<2||e.pointerType==='mouse'&&e.button!==0)return;
  gesture.current={pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,lastX:e.clientX,lastTime:performance.now(),velocity:0,dragging:false};
  e.currentTarget.setPointerCapture(e.pointerId);
 };
 const onPointerMove=(e:React.PointerEvent<HTMLDivElement>)=>{
  const g=gesture.current;if(!g||g.pointerId!==e.pointerId)return;
  const dx=e.clientX-g.startX,dy=e.clientY-g.startY;
  if(!g.dragging&&Math.abs(dx)>6&&Math.abs(dx)>Math.abs(dy)*1.15)g.dragging=true;
  if(!g.dragging)return;
  const now=performance.now(),dt=Math.max(1,now-g.lastTime);
  g.velocity=(e.clientX-g.lastX)/dt;g.lastX=e.clientX;g.lastTime=now;
  setDragX(dx);
 };
 const onPointerUp=(e:React.PointerEvent<HTMLDivElement>)=>{
  const g=gesture.current;if(!g||g.pointerId!==e.pointerId)return;
  const dx=e.clientX-g.startX, width=viewport.current?.clientWidth||300;
  const moved=g.dragging;gesture.current=null;
  if(!moved){setDragX(0);return;}
  const threshold=Math.min(90,Math.max(42,width*.16));
  if(Math.abs(dx)>threshold||Math.abs(g.velocity)>.45)finishSlide(dx<0?-1:1);
  else setDragX(0);
 };
 const onPointerCancel=()=>{if(!gesture.current)return;gesture.current=null;setDragX(0);setSettle(0);};
 const onTransitionEnd=(e:React.TransitionEvent<HTMLDivElement>)=>{
  if(e.target!==e.currentTarget||settle===0||finishing.current===false)return;
  setIndex(i=>(i+settle+items.length)%items.length);setSettle(0);setDragX(0);finishing.current=false;
 };
 if(!items.length)return <section className="gooby-banner-carousel gooby-banner-loading" aria-label="Gooby duyuruları" aria-busy="true"><div className="gooby-banner-loading-shimmer"/></section>;
 const wrap=(i:number)=>items[(i+items.length)%items.length];
 const visible=[wrap(index-1),items[index],wrap(index+1)];
 const width=viewport.current?.clientWidth||0;
 const trackOffset=settle===-1?-200:settle===1?0:-100;
 const translate=width?trackOffset*width/100+dragX:trackOffset+dragX;
 return <section className="gooby-banner-carousel" aria-label="Gooby duyuruları">
  <div className="gooby-banner-viewport" ref={viewport} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onLostPointerCapture={onPointerCancel}>
   <div className="gooby-banner-track" style={{transform:`translate3d(${translate},0,0)`,transition:gesture.current?.dragging?'none':settle!==0?'transform 420ms cubic-bezier(.22,.72,.18,1)':'none'}} onTransitionEnd={onTransitionEnd}>
    {visible.map((item,slot)=><div className="gooby-banner-slide" key={slot+':'+item.id}>
     {item.kind==='video'&&item.media_url?<video className="gooby-banner-media" src={item.media_url} autoPlay muted loop playsInline controls={false}/>:item.kind==='image'&&item.media_url?<img className="gooby-banner-media" src={item.media_url} alt={item.title||'Gooby duyurusu'} draggable={false}/>:<div className="gooby-banner-announcement"><span>GOOBY’DEN HABERLER</span><h2>{item.title}</h2><p>{item.body}</p></div>}
     {(item.title||item.body)&&item.kind!=='announcement'&&<div className="gooby-banner-copy">{item.title&&<h2>{item.title}</h2>}{item.body&&<p>{item.body}</p>}</div>}
     {item.button_text&&item.button_url&&<a className="gooby-banner-cta" href={item.button_url} onPointerDown={e=>e.stopPropagation()}>{item.button_text}<ArrowUpRight size={17}/></a>}
    </div>)}
   </div>
  </div>
  {items.length>1&&<div className="gooby-banner-dots" role="group" aria-label="Banner seçimi">{items.map((x,i)=><button type="button" key={x.id} className={i===index?'active':''} onClick={()=>{if(!finishing.current){setIndex(i);setDragX(0);}}} aria-label={'Banner '+(i+1)} aria-current={i===index?'true':undefined}/>)}</div>}
 </section>;
}
