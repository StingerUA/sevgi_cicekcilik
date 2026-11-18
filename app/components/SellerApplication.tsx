'use client';
import Link from 'next/link';
import {ArrowLeft,MessageCircle,Phone,Store} from 'lucide-react';
import {useStore} from '../../lib/store';
type Locale='tr'|'en'|'ru';
const words:Record<Locale,{title:string;lead:string;detail:string;whatsapp:string;call:string;dashboard:string;back:string}>={
 tr:{title:'Gooby’de satıcı olun',lead:'Ürünlerinizi Gooby Sanal Market’te satmak ister misiniz?',detail:'Satıcı başvurusu ve mağaza açılışı için Gooby ekibimizle WhatsApp üzerinden iletişime geçin veya bizi arayın. Başvurunuz incelendikten sonra size satıcı hesabı açılacaktır.',whatsapp:'WhatsApp ile başvur',call:'Telefonla ara',dashboard:'Satıcı panelime git',back:'Mağazaya dön'},
 en:{title:'Become a Gooby seller',lead:'Would you like to sell your products on Gooby Sanal Market?',detail:'Contact our team on WhatsApp or call us to discuss your seller application and store setup. After review, we can activate your seller account.',whatsapp:'Apply via WhatsApp',call:'Call Gooby',dashboard:'Open seller dashboard',back:'Back to shop'},
 ru:{title:'Станьте продавцом Gooby',lead:'Хотите продавать свои товары на Gooby Sanal Market?',detail:'Напишите команде Gooby в WhatsApp или позвоните нам, чтобы обсудить заявку и открытие магазина. После проверки мы сможем активировать аккаунт продавца.',whatsapp:'Написать в WhatsApp',call:'Позвонить Gooby',dashboard:'Открыть кабинет продавца',back:'Вернуться в магазин'}
};
export default function SellerApplication(){
 const {store}=useStore();const locale=(store.preferences.language||'tr') as Locale;const t=words[locale];
 return <main className="page-section seller-application">
  <Link className="text-button" href="/"><ArrowLeft size={16}/>{t.back}</Link>
  <section className="admin-panel">
   <Store size={36}/>
   <span className="eyebrow">GOOBY SANAL MARKET</span>
   <h1>{t.title}</h1><h2>{t.lead}</h2><p>{t.detail}</p>
   <div className="button-group">
    <a className="primary" href="https://wa.me/905327464373" target="_blank" rel="noreferrer"><MessageCircle size={18}/>{t.whatsapp}</a>
    <a className="outline" href="tel:+905327464373"><Phone size={18}/>{t.call}</a>
   </div>
   <p><a href="/seller/dashboard">{t.dashboard}</a></p>
  </section>
 </main>;
}
