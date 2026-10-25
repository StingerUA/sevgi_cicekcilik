import {Truck} from 'lucide-react';
import {useStore} from '../../lib/store';

export default function DeliveryNotice(){
 const {store,ready}=useStore();
 if(!ready)return null;
 const threshold=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(store.delivery.freeOver/100);
 return <div className="shipping-notice"><Truck size={21} aria-hidden="true"/><div><strong>{threshold} TL ve üzeri siparişlerde ücretsiz teslimat</strong><small>İndirim sonrası ürün toplamı için, teslimat bölgelerimizde geçerlidir.</small></div></div>;
}
