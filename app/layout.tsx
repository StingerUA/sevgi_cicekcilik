import type { Metadata } from 'next';
import { StoreProvider } from '../lib/store';
import './globals.css';
export const metadata:Metadata={title:'Gooby — Ege’nin lezzeti, kapınızda',description:'Gooby ile peynir, zeytin, bal ve yöresel lezzetleri keşfedin. Mağaza ve yönetim paneli özel ön izlemesi.',robots:{index:false,follow:false},icons:{icon:'/assets/gooby-logo.png'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="tr"><body><StoreProvider>{children}</StoreProvider></body></html>;}
