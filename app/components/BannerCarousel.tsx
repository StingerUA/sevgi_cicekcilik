'use client';
import {useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight,ArrowUpRight} from 'lucide-react';
type Banner={id:string;kind:'announcement'|'image'|'video';title:string;body:string;media_url?:string|null;button_text?:string;button_url?:string};
export default function BannerCarousel(){
 const [items,setItems]=useState<Banner[]>([]),[index,setIndex]=useState(0);
 useEffect(()=>{let live=true;fetch('/api/banners',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<Banner[]>:Promise.resolve([] as Banner[])).then((v)=>{if(live)setItems(Array.isArray(v)?v:[]);}).catch(()=>{});return()=>{live=false};},[]);
 useEffect(()=>{if(items.length<2)return;const timer=window.setInterval(()=>setIndex(i=>(i+1)%items.length),15000);return()=>window.clearInterval(timer);},[items.length]);
 useEffect(()=>{if(index>=items.length)setIndex(0);},[index,items.length]);
 if(!items.length)return null;const item=items[index];const move=(step:number)=>setIndex(i=>(i+step+items.length)%items.length);
 return <section className="gooby-banner-carousel" aria-label="Gooby duyuruları">
  {item.kind==='video'&&item.media_url?<video className="gooby-banner-media" src={item.media_url} autoPlay muted loop playsInline controls={false}/>:item.kind==='image'&&item.media_url?<img className="gooby-banner-media" src={item.media_url} alt={item.title||'Gooby duyurusu'}/>:<div className="gooby-banner-announcement"><span>GOOBY’DEN HABERLER</span><h2>{item.title}</h2><p>{item.body}</p></div>}
  {(item.title||item.body)&&item.kind!=='announcement'&&<div className="gooby-banner-copy">{item.title&&<h2>{item.title}</h2>}{item.body&&<p>{item.body}</p>}</div>}
  {item.button_text&&item.button_url&&<a className="gooby-banner-cta" href={item.button_url}>{item.button_text}<ArrowUpRight size={17}/></a>}
  {items.length>1&&<><button className="gooby-banner-arrow prev" onClick={()=>move(-1)} aria-label="Önceki duyuru"><ChevronLeft/></button><button className="gooby-banner-arrow next" onClick={()=>move(1)} aria-label="Sonraki duyuru"><ChevronRight/></button><div className="gooby-banner-dots">{items.map((x,i)=><button key={x.id} className={i===index?'active':''} onClick={()=>setIndex(i)} aria-label={'Duyuru '+(i+1)}/>)}</div></>}
 </section>;
}
