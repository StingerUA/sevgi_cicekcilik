export default function LegalLinks({className=''}:{className?:string}){
 return <nav className={`legal-links ${className}`} aria-label="Yasal bilgiler">
  <span aria-disabled="true">Yasal bilgiler güncelleniyor</span>
 </nav>;
}