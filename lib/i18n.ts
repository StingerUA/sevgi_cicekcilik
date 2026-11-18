export type Locale='tr'|'en'|'ru';
type CategoryCopy={name:string;short:string};
const categories:Record<string,Record<Locale,CategoryCopy>>={
 all:{tr:{name:'Tüm ürünler',short:'Tümü'},en:{name:'All products',short:'All'},ru:{name:'Все товары',short:'Все'}},
 gida:{tr:{name:'Gıda & İçecek',short:'Gıda'},en:{name:'Food & Drinks',short:'Food'},ru:{name:'Продукты и напитки',short:'Продукты'}},
 peynir:{tr:{name:'Peynir & Süt',short:'Peynir & Süt'},en:{name:'Cheese & Dairy',short:'Dairy'},ru:{name:'Сыры и молочные продукты',short:'Молочные'}},
 zeytin:{tr:{name:'Zeytin & Zeytinyağı',short:'Zeytin'},en:{name:'Olives & Olive Oil',short:'Olives'},ru:{name:'Оливки и оливковое масло',short:'Оливки'}},
 bal:{tr:{name:'Bal & Reçel',short:'Bal & Reçel'},en:{name:'Honey & Jam',short:'Honey'},ru:{name:'Мёд и варенье',short:'Мёд'}},
 dogal:{tr:{name:'Doğal Ürünler',short:'Doğal'},en:{name:'Natural Products',short:'Natural'},ru:{name:'Натуральные продукты',short:'Натуральное'}},
 sarkuteri:{tr:{name:'Şarküteri',short:'Şarküteri'},en:{name:'Deli & Charcuterie',short:'Deli'},ru:{name:'Деликатесы',short:'Деликатесы'}},
 kuruyemis:{tr:{name:'Kuruyemiş',short:'Kuruyemiş'},en:{name:'Nuts & Dried Fruit',short:'Nuts'},ru:{name:'Орехи и сухофрукты',short:'Орехи'}},
 firin:{tr:{name:'Fırından',short:'Fırından'},en:{name:'Bakery',short:'Bakery'},ru:{name:'Выпечка',short:'Выпечка'}},
 yoresel:{tr:{name:'Yöresel Lezzetler',short:'Yöresel'},en:{name:'Local Specialties',short:'Local'},ru:{name:'Местные продукты',short:'Местное'}},
 'ev-yasam':{tr:{name:'Ev & Yaşam',short:'Ev & Yaşam'},en:{name:'Home & Living',short:'Home'},ru:{name:'Дом и интерьер',short:'Для дома'}},
 mutfak:{tr:{name:'Mutfak & Sofra',short:'Mutfak'},en:{name:'Kitchen & Tableware',short:'Kitchen'},ru:{name:'Кухня и посуда',short:'Кухня'}},
 elektronik:{tr:{name:'Elektronik',short:'Elektronik'},en:{name:'Electronics',short:'Electronics'},ru:{name:'Электроника',short:'Электроника'}},
 'beyaz-esya':{tr:{name:'Beyaz Eşya & Ev Aletleri',short:'Ev Aletleri'},en:{name:'Home Appliances',short:'Appliances'},ru:{name:'Бытовая техника',short:'Техника'}},
 kozmetik:{tr:{name:'Kozmetik & Kişisel Bakım',short:'Kozmetik'},en:{name:'Beauty & Personal Care',short:'Beauty'},ru:{name:'Косметика и уход',short:'Красота'}},
 giyim:{tr:{name:'Giyim & Aksesuar',short:'Giyim'},en:{name:'Clothing & Accessories',short:'Clothing'},ru:{name:'Одежда и аксессуары',short:'Одежда'}},
 'bebek-cocuk':{tr:{name:'Anne, Bebek & Çocuk',short:'Bebek & Çocuk'},en:{name:'Baby & Kids',short:'Kids'},ru:{name:'Мама, малыш и дети',short:'Детям'}},
 spor:{tr:{name:'Spor & Outdoor',short:'Spor'},en:{name:'Sports & Outdoors',short:'Sports'},ru:{name:'Спорт и отдых',short:'Спорт'}},
 'evcil-hayvan':{tr:{name:'Evcil Hayvan',short:'Evcil Hayvan'},en:{name:'Pets',short:'Pets'},ru:{name:'Товары для животных',short:'Животным'}},
 'kitap-kirtasiye':{tr:{name:'Kitap & Kırtasiye',short:'Kitap'},en:{name:'Books & Stationery',short:'Books'},ru:{name:'Книги и канцелярия',short:'Книги'}},
 'bahce-tamir':{tr:{name:'Bahçe & Hırdavat',short:'Bahçe'},en:{name:'Garden & Hardware',short:'Garden'},ru:{name:'Сад и инструменты',short:'Сад'}},
 oto:{tr:{name:'Otomobil & Motosiklet',short:'Otomotiv'},en:{name:'Cars & Motorcycles',short:'Auto'},ru:{name:'Авто и мото',short:'Авто'}}
};
const common:Record<string,Record<Locale,string>>={
 'settings.language':{tr:'Dil',en:'Language',ru:'Язык'},
 'settings.languageHint':{tr:'Mağazanın ve hesabınızın dili',en:'Language for the shop and your account',ru:'Язык магазина и вашей учётной записи'},
 'settings.saved':{tr:'Dil tercihiniz kaydedildi.',en:'Your language preference has been saved.',ru:'Языковые настройки сохранены.'},
 'settings.turkish':{tr:'Türkçe',en:'Turkish',ru:'Турецкий'},
 'settings.english':{tr:'İngilizce',en:'English',ru:'Английский'},
 'settings.russian':{tr:'Rusça',en:'Russian',ru:'Русский'},
 'seller.title':{tr:'Gooby’de satış yapın',en:'Sell on Gooby',ru:'Продавайте на Gooby'},
 'seller.description':{tr:'Mağazanızı açmak ve ürünlerinizi Gooby’de satmak için bizimle iletişime geçin.',en:'Contact our team to open your seller account and list your products on Gooby.',ru:'Свяжитесь с нашей командой, чтобы открыть магазин и размещать товары на Gooby.'},
 'seller.contact':{tr:'Satıcı başvurusu için iletişime geçin',en:'Contact us to become a seller',ru:'Связаться по поводу регистрации продавца'},
 'seller.whatsapp':{tr:'WhatsApp ile iletişime geç',en:'Contact us on WhatsApp',ru:'Связаться через WhatsApp'},
 'seller.dashboard':{tr:'Satıcı paneli',en:'Seller dashboard',ru:'Кабинет продавца'},
 'seller.pending':{tr:'Satıcı hesabınız inceleme bekliyor.',en:'Your seller account is awaiting review.',ru:'Ваша заявка продавца ожидает рассмотрения.'},
 'seller.notApproved':{tr:'Satıcı hesabınız henüz etkin değil.',en:'Your seller account is not active yet.',ru:'Ваш аккаунт продавца пока не активирован.'},
 'product.seller':{tr:'Satıcı',en:'Seller',ru:'Продавец'},
 'checkout.sellerDemoTitle':{tr:'Demo ödeme',en:'Demo payment',ru:'Демо-платёж'},
 'checkout.sellerDemoNotice':{tr:'Bu, üçüncü taraf satıcı için demo ödemedir. Kart bilgisi istenmez, gerçek para tahsil edilmez ve satıcıya gerçek ödeme yapılmaz.',en:'This is a demo payment for a third-party seller. No card details are requested, no money is collected, and the seller receives no real payout.',ru:'Это демонстрационный платёж стороннему продавцу. Данные карты не запрашиваются, деньги не списываются и продавцу не перечисляются.'},
 'checkout.sellerDeliveryNotice':{tr:'Teslimat, ürünü listeleyen satıcı tarafından ayrıca organize edilir. Gooby teslimat ücreti uygulanmaz.',en:'Delivery is arranged directly by the seller. Gooby delivery fees do not apply.',ru:'Доставку самостоятельно организует продавец. Доставка Gooby к этому заказу не применяется.'},
 'checkout.mixedCartNotice':{tr:'Şimdilik Gooby ürünlerini ve diğer satıcıların ürünlerini ayrı sipariş etmelisiniz.',en:'For now, Gooby products and third-party seller products must be ordered separately.',ru:'Пока товары Gooby и сторонних продавцов нужно заказывать отдельно.'},
 'checkout.sellerCouponNotice':{tr:'Gooby indirim kuponları diğer satıcıların ürünlerinde geçerli değildir.',en:'Gooby discount coupons cannot be used on third-party seller products.',ru:'Купоны Gooby не действуют на товары сторонних продавцов.'},
 'checkout.sellerDemoButton':{tr:'Demo siparişini oluştur',en:'Create demo order',ru:'Создать демо-заказ'},
 'checkout.demoAcknowledgement':{tr:'Bunun demo ödeme olduğunu ve gerçek para tahsil edilmeyeceğini anlıyorum.',en:'I understand this is a demo payment and no real money will be collected.',ru:'Я понимаю, что это демо-платёж и реальные деньги списываться не будут.'},
 'checkout.demoFinished':{tr:'Demo ödeme tamamlandı. Gerçek para tahsil edilmedi.',en:'Demo payment completed. No real money was collected.',ru:'Демо-платёж завершён. Реальные деньги не списывались.'},
 'checkout.demoOrderLabel':{tr:'DEMO · gerçek tahsilat yok',en:'DEMO · no real charge',ru:'ДЕМО · без списания'} ,
 'catalog.all':{tr:'Tüm ürünler',en:'All products',ru:'Все товары'},
 'catalog.food':{tr:'Gıda & İçecek',en:'Food & Drinks',ru:'Продукты и напитки'}
};
export function translate(locale:Locale,key:string){return common[key]?.[locale]??common[key]?.tr??key;}
export function categoryCopy(locale:Locale,id:string,fallback:{name:string;short:string}):CategoryCopy{return categories[id]?.[locale]??fallback;}
export function productCopy<T extends {name:string;description:string;translations?:Partial<Record<Locale,{name:string;description:string}>>}>(locale:Locale,p:T){const t=p.translations?.[locale];return {name:t?.name||p.name,description:t?.description||p.description};}
