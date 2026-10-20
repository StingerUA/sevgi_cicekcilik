/** Live checkout deliberately fails closed until the Gooby backend is integrated. */
export async function POST() {
  return Response.json({code:'LIVE_CHECKOUT_UNAVAILABLE',message:'Bu sürüm yalnızca ön izlemedir. Gerçek sipariş ve ödeme alınmaz.'},{status:503,headers:{'Cache-Control':'no-store'}});
}
