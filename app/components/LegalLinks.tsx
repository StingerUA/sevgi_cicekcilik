export default function LegalLinks({className=''}:{className?:string}){
 return <nav className={`legal-links ${className}`} aria-label="Yasal bilgiler">
  <a href="/kullanim-kosullari/" target="_blank" rel="noopener noreferrer">Kullanım Koşulları</a>
  <a href="/kvkk-aydinlatma-metni/" target="_blank" rel="noopener noreferrer">KVKK Aydınlatma Metni</a>
 </nav>;
}
