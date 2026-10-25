# Gooby Toptan / EDT

## İşletme kullanımı

- `/toptan` (ve `/wholesale`) restoran, kafe, otel, catering ve diğer işletmelerin ayrı alışveriş sayfasıdır. Perakende ana sayfasından bu bölüme bağlantı bulunur.
- Müşteri mevcut Gooby hesabı veya Google ile giriş yapar; ticari unvan, işletme türü, vergi bilgileri, yetkili, telefon ve fatura adresini gönderir.
- Mağaza sahibi/yönetici başvuruyu onayladığında fiyat kademeleri ve toptan sepet açılır. Başvuru güncellenirse yeniden onay gerekir. Askıya alınan hesap yeni sipariş veremez; geçmiş siparişleri korunur.
- Toptan sepet perakende sepetten ayrıdır ve kullanıcı hesabına göre bu tarayıcıda saklanır. Perakende kuponları toptan siparişlere uygulanmaz.

## Aynı admin panelinden yönetim

1. **Ürünler → Düzenle:** Perakende fiyatını ve ortak stok adedini belirleyin. `Perakende mağazada sat` kapatılarak bir ürün yalnızca toptan satılabilir. `Mağazada yayınla` her iki kanalın genel yayın anahtarıdır.
2. Her gramaj/birim seçeneğinde **Bu birim için toptan satışı aç** seçeneğini kullanın. Minimum miktarı, miktar artış adımını ve en az miktar/birim fiyatı kademelerini girin.
3. İlk kademe minimum miktardan başlamalı; miktar eşikleri artmalı ve fiyatlar aynı kalmalı veya düşmelidir. Artış adımı minimum miktardan itibaren uygulanır. En çok 20 kademe vardır.
4. **Toptan müşteriler:** İşletme bilgilerini inceleyin; onaylayın, reddedin veya erişimi askıya alın. Bu işlemler yalnızca `owner` ve `manager` rollerine açıktır. `catalog` rolü fiyatları yönetebilir, işletme onaylayamaz.
5. **Siparişler:** Perakende / Toptan filtrelerini kullanın. Toptan sipariş detayında sipariş anındaki işletme/fatura bilgileri görünür.

### Birim ve fiyat örneği

Bir varyantın birimi **1 kg** ve stoğu **100** ise hem perakende hem toptan satış aynı 100 kg stoktan düşer. `10+ → 200 TL`, `50+ → 170 TL` kademelerinde 50 birim siparişin ürün toplamı **8.500 TL** olur. Ulaşılan kademenin fiyatı o satırdaki tüm birimlere uygulanır.

Bu rakamlar sadece test örneğidir; canlı ürünlerin fiyatları değiştirilmez. Gerçek kademeleri mağaza belirler. Ayrı varyantların stokları ayrıdır; 500 g ve 1 kg varyantları arasında otomatik ağırlık dönüşümü yapılmaz.

## Ödeme ve stok

- Bu sürümde toptan siparişler **banka havalesi** ile alınır. Karttan çekim, banka bağlantısı veya otomatik havale tahsilatı yapılmaz. Mağaza havale bilgilerini müşteriyle ayrıca paylaşır.
- Sipariş `Havale bekliyor` durumunda oluşturulur; stok aynı veritabanı işlemi içinde ayrılır. Yönetici bankadan ödemenin geldiğini kontrol eder, işlem/dekont referansını girer ve **Havaleyi aldım — ödemeyi onayla** düğmesini kullanır.
- Ödenmemiş sipariş hazırlığa geçirilemez. Onay, banka hareketini kontrol etmenin yerine geçmez. Ödenen sipariş iptal edilirse iade ayrıca bankadan yapılmalıdır; sistem otomatik para iade etmez.
- Bekleyen havale siparişleri otomatik süresi dolan kart oturumları değildir. Ödeme gelmeyecek siparişleri admin iptal ederek stoğu serbest bırakır. Bir hesap en fazla 3 ödenmemiş aktif siparişle stok ayırabilir.
- Tekrar gönderilen aynı istek aynı siparişi döndürür. İptal stokları yalnızca bir kez geri getirir. Fiyat, stok veya teslimat kuralı değişmişse müşteri yeni toplamı tekrar onaylar.
- Mevcut teslimat bölgeleri, minimum sepet, teslimat ücreti ve ücretsiz teslimat eşiği iki kanalda ortaktır. Bir sipariş en fazla 50 farklı satır ve 1.000.000 TL olabilir.
- Mevcut perakende kart ödeme ayarları değiştirilmez. Toptan havale siparişleri, onaylı işletme ve etkin toptan ürünler bulunması şartıyla kart sağlayıcısı kapalıyken de oluşturulabilir.

## Teknik yayın ve kontroller

- Yeni migration: `supabase/migrations/20261024194006_gooby_wholesale_edt.sql`; hedef yalnızca Gooby projesidir.
- Migration önce uygulanmalı, ardından mevcut Cloudflare Worker yayınlanmalıdır. Yeni uygulamadan sonra migration geri alınmamalıdır; gerektiğinde önceki Worker sürümü eski alanlarla çalışmaya devam eder.
- `private.wholesale_accounts` ve `private.wholesale_prices` tarayıcı rollerine kapalıdır. Toptan fiyatlar herkese açık ürün JSON'una yazılmaz. İstek sahibi, Worker tarafından doğrulanan Supabase kullanıcısıdır.
- `public.gooby_wholesale_reserve` yalnızca servis rolüne açıktır; tutar, kademeler, onay durumu, adres, stok ve tekrar istek kontrolleri veritabanında yapılır.
- `pnpm check`, `pnpm test:backend`, `pnpm build:standalone`, `pnpm exec wrangler deploy --dry-run --config wrangler.standalone.jsonc` kontrollerini kullanın. Testler gerçek müşterilere e-posta göndermez ve canlı veri oluşturmaz.
- Canlıya çıkış için yeni ödeme sağlayıcısı, ücretli hizmet veya ayrı veritabanı gerekmez. Gerçek fiyat kademeleri ve işletme onayları admin panelinde ayrıca girilir.
