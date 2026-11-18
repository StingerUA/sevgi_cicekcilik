import type {Env,PaymentRecord} from './contracts';
import {HttpError} from './db';
import {initialize,reconcile,requirePayments as requireIyzico} from './iyzico';
import {initializePaytr,isPaytr,requirePaytr} from './paytr';

export const paymentProvider=(env:Env)=>env.PAYMENT_PROVIDER==='paytr'?'paytr':'iyzico';
export function requirePayments(env:Env){if(paymentProvider(env)==='paytr')requirePaytr(env);else requireIyzico(env);}
export function paymentsReady(env:Env){try{requirePayments(env);return true;}catch{return false;}}
export function validateIdentity(env:Env,identity?:string){if(paymentProvider(env)==='iyzico'&&!identity)throw new HttpError(400,'T.C. kimlik numarası gerekiyor.');}
export async function initializePayment(env:Env,order:PaymentRecord['order'],buyer:{id:string;email:string},identity:string|undefined,ip:string){
 validateIdentity(env,identity);
 if(paymentProvider(env)==='paytr'){await initializePaytr(env,order,buyer,ip);return `/odeme?order=${order.id}`;}
 return initialize(env,order,buyer,identity!,ip);
}
export async function reconcilePayment(env:Env,record:PaymentRecord){if(record.order.paymentMethod==='marketplace_demo'||record.payment.details?.provider==='marketplace_demo')return false;if(isPaytr(record))return false;return reconcile(env,record);}
export function resumePaymentUrl(url:string,orderId:string){return url.startsWith('https://www.paytr.com/odeme/guvenli/')?`/odeme?order=${orderId}`:url;}
