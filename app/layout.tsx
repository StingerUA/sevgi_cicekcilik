import type { Metadata } from 'next';
import { StoreProvider } from '../lib/store';
import './globals.css';
export const metadata:Metadata={title:'Sevgi Çiçekçilik — Aydın',description:'Aydın’da buketler, güller, orkideler ve özel günler için çiçek tasarımları.',robots:{index:false,follow:false},icons:{icon:'/assets/176130220_870537403585888_6369520960664342227_n.jpg',shortcut:'/assets/176130220_870537403585888_6369520960664342227_n.jpg',apple:'/assets/176130220_870537403585888_6369520960664342227_n.jpg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="tr"><body><StoreProvider>{children}</StoreProvider></body></html>;}
