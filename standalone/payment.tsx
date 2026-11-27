import {ArrowLeft,ShieldCheck} from 'lucide-react';

export default function PaymentPage(){
 return <main className="payment-page">
  <a href="/" className="payment-brand"><img className="brand-logo" src="/assets/176130220_870537403585888_6369520960664342227_n.jpg" alt="" width={54} height={54}/><span className="brand-wordmark"><strong>SEVGİ</strong><small>ÇİÇEKÇİLİK</small></span></a>
  <h1>Kart ile ödeme</h1>
  <p><ShieldCheck size={19}/> Güvenli ödeme altyapısı</p>
  <section className="payment-state">
   <b>Kredi kartı ile ödeme yakında açılacaktır.</b>
   <p>Mağazanın yeni PayTR hesabı bağlanana kadar kart bilgisi alınmaz ve bu sayfada herhangi bir tahsilat yapılmaz.</p>
   <p className="muted">Sipariş formunu doldurup mevcut demo aşamasında mağazaya WhatsApp üzerinden sipariş talebi gönderebilirsiniz.</p>
  </section>
  <a className="primary" href="/"><ArrowLeft size={17}/> Mağazaya dön</a>
 </main>;
}
