'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,ChevronLeft,ChevronRight} from 'lucide-react';
type Banner={id:string;kind:'announcement'|'image'|'video';title:string;body:string;media_url?:string|null;button_text?:string;button_url?:string};
export default function BannerCarousel(){
 const [items,setItems]=useState<Banner[]>([]),[index,setIndex]=useState(0),[touchStart,setTouchStart]=useState<number|null>(null);
 useEffect(()=>{let live=true;fetch('/api/banners',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<Banner[]>:Promise.resolve([] as Banner[])).then((v)=>{if(live)setItems(Array.isArray(v)?v:[]);}).catch(()=>{});return()=>{live=false};},[]);
 useEffect(()=>{if(items.length<2)return;const timer=window.setInterval(()=>setIndex(i=>(i+1)%items.length),15000);return()=>window.clearInterval(timer);},[items.length]);
 useEffect(()=>{if(index>=items.length)setIndex(0);},[index,items.length]);
 if(!items.length)return null;const item=items[index];const move=(delta:number)=>setIndex(i=>(i+delta+items.length)%items.length);const swipeEnd=(x:number)=>{if(touchStart===null)return;const delta=touchStart-x;if(Math.abs(delta)>45)move(delta>0?1:-1);setTouchStart(null);};
 return <section className="gooby-banner-carousel" aria-label="Gooby duyuruları">
  <div className="gooby-banner-viewport" style={{position:'relative',width:'100%',minWidth:0,overflow:'hidden',touchAction:'pan-y'}} onTouchStart={e=>setTouchStart(e.changedTouches[0]?.clientX??null)} onTouchEnd={e=>swipeEnd(e.changedTouches[0]?.clientX??0)} onTouchCancel={()=>setTouchStart(null)}>
   <div className="gooby-banner-slide" key={item.id}>
    {item.kind==='video'&&item.media_url?<video className="gooby-banner-media" src={item.media_url} autoPlay muted loop playsInline controls={false}/>:item.kind==='image'&&item.media_url?<img className="gooby-banner-media" src={item.media_url} alt={item.title||'Gooby duyurusu'}/>:<div className="gooby-banner-announcement"><span>GOOBY’DEN HABERLER</span><h2>{item.title}</h2><p>{item.body}</p></div>}
    {(item.title||item.body)&&item.kind!=='announcement'&&<div className="gooby-banner-copy">{item.title&&<h2>{item.title}</h2>}{item.body&&<p>{item.body}</p>}</div>}
    {item.button_text&&item.button_url&&<a className="gooby-banner-cta" href={item.button_url}>{item.button_text}<ArrowUpRight size={17}/></a>}
   </div>
  </div>
  {items.length>1&&<div className="gooby-banner-dots" role="group" aria-label="Banner seçimi">{items.map((x,i)=><button type="button" key={x.id} className={i===index?'active':''} onClick={()=>setIndex(i)} aria-label={'Banner '+(i+1)} aria-current={i===index?'true':undefined}/>)}</div>}
 </section>;
}
