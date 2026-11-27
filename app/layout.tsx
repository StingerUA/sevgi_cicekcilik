import type { Metadata } from 'next';
import { StoreProvider } from '../lib/store';
import './globals.css';
export const metadata:Metadata={title:'Sevgi Çiçekçilik — Aydın',description:'Aydın’da buketler, güller, orkideler ve özel günler için çiçek tasarımları.',robots:{index:false,follow:false},icons:{icon:'/assets/flower-mark.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="tr"><body><StoreProvider>{children}</StoreProvider></body></html>;}
