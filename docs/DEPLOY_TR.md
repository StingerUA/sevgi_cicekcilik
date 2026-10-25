# Gooby — GitHub, Cloudflare ve Supabase kurulumu

> **25 Ekim 2026 güncellemesi:** güncel sağlayıcı PayTR; tüm kart ödemeleri tek çekim, taksitsizdir. Bağlantı ve açılış için [PAYTR.md](PAYTR.md) dosyasını kullanın. Aşağıdaki iyzico bölümleri eski entegrasyonu ve geçmiş ödemelerini anlatır. Supabase, R2 ve Worker zaten kuruludur; yeniden oluşturmayın. İndirim sonrası 750 TL ve üzeri siparişlerde teslimat ücretsizdir.

Hazırlık tarihi: 19 Ekim 2026. Kaynak depo: `StingerUA/gooby`.

**20 Ekim 2026 durumu:** etkin Supabase projesi `gooby-eu` (`zjbhktwyjkataxgtsvta`), Ireland (`eu-west-1`) oluşturuldu ve SQL göçü uygulandı. Eski Sydney projesi duraklatıldı. `gooby-market` Worker GitHub Actions ile yayımlandı, `gooby-media` R2 bağlandı. Gizli değişkenlerin değerleri uzaktan okunamadığından yeni projeye ait oldukları doğrulanmalıdır. Proje oluşturmayı veya SQL göçünü tekrarlamayın. Auth URL/SMTP, ilk mağaza sahibi ve iyzico sandbox testleri beklemededir. Gerçek satışlar kapalıdır.

## Hazır olan uygulama

Türkçe mağaza ve yönetim paneli; e-posta ile kayıt/giriş/şifre yenileme; ortak ürün, fiyat ve stok verisi; adresler, favoriler ve tercihler; destek ve hesap silme talepleri; siparişler; personel rolleri; sunucuda doğrulanan iyzico Checkout Form akışı hazırdır. Sites ön izlemesi, tarayıcıda tutulan ayrı bir demo olarak korunur.

Eski Gooby mobil uygulamasının hesapları ve siparişleri bu sürüme otomatik bağlanmaz. Bunun için işletmeden resmi API veya veri aktarımı gerekir.

## 1. Gooby için ayrı Supabase projesi

Aynı Supabase kullanıcı hesabında, Free planlı ayrı **Gooby** organizasyonu ve proje oluşturun. City Guide projesini değiştirmeyin. Aktif ücretsiz proje hakkını ve güncel kotaları panelden kontrol edin. Uygunsa Frankfurt bölgesini seçin. Veritabanı şifresini parola yöneticisinde saklayın.

Yeni ve boş Gooby projesinde `supabase/migrations/20261020181928_gooby_commerce.sql` dosyasını çalıştırın. CLI alternatifi:

```sh
pnpm exec supabase login
pnpm exec supabase link --project-ref YOUR_GOOBY_PROJECT_REF
pnpm exec supabase db push --dry-run
pnpm exec supabase db push
```

Hedef project ref'in Gooby olduğundan emin olun. Authentication URL Configuration altında Site URL ve izin verilen yönlendirmeleri Gooby alan adına ayarlayın; ana sayfa ve `/?reset=1` şifre yenileme dönüşünü ekleyin. E-posta doğrulamasını açık tutun. Genel kullanıma açmadan önce özel SMTP bağlayın; Supabase'in varsayılan e-posta gönderimi halka açık mağaza için yeterli değildir. SMS ile giriş bu sürümde yoktur.

## 2. Aynı Cloudflare hesabında ayrı Worker

`gooby-market` adında ayrı Worker kullanın. Bu depo GitHub Pages yerine Cloudflare Workers üzerinde çalışır. GitHub deposuna Actions secret olarak `CLOUDFLARE_ACCOUNT_ID` ve yalnızca gerekli dağıtım yetkilerini içeren `CLOUDFLARE_API_TOKEN` ekleyin. `production` environment oluşturun. Actions → **Deploy Gooby to Cloudflare** → Run workflow ile dağıtın.

Worker Settings → Variables and Secrets:

| Değişken | Açıklama |
|---|---|
| `APP_ORIGIN` | Sonunda `/` olmadan tam HTTPS origin |
| `SUPABASE_URL` | Ayrı Gooby projesinin URL'i |
| `SUPABASE_ANON_KEY` | İstemcide de kullanılan public anon/publishable anahtar |
| `SUPABASE_SERVICE_ROLE_KEY` | Yeni `sb_secret_...` sunucu anahtarı veya Legacy API Keys bölümündeki JWT `service_role`; yalnızca Cloudflare Secret olarak saklanır |
| `PAYMENT_MODE` | `disabled`, ardından `sandbox`, son aşamada `live` |
| `SALES_ENABLED` | Canlı satış açılana kadar `false` |
| `IYZICO_API_KEY`, `IYZICO_SECRET_KEY` | Ortama uygun sağlayıcı anahtarları; Secret olarak |
| `MERCHANT_NAME` | İşletme adı |
| `TERMS_URL` | Satış koşulları ve ön bilgilendirme sayfası |
| `PRIVACY_URL` | Kişisel veri bilgilendirme sayfası |

Gizli anahtarları GitHub'a, istemci koduna, `VITE_*` / `NEXT_PUBLIC_*` değişkenlerine veya sohbet mesajlarına koymayın. Panel değişkenleri yeni dağıtımlarda korunur. Eksik bağlantılar varsa mağaza hazırlık ekranı gösterir ve sipariş kabul etmez.

Yerel dağıtım için Node 24 ve pnpm 11.25.0 kullanın: `pnpm install --frozen-lockfile`, `pnpm build:standalone`, `pnpm exec wrangler login`, `pnpm deploy:cloudflare`. Secret girişi için `pnpm exec wrangler secret put ANAHTAR_ADI --config wrangler.standalone.jsonc` kullanılabilir.

## 3. Görseller ve yönetici hesabı

Cloudflare R2 içinde `gooby-media` bucket oluşturup Worker'a **GOOBY_MEDIA** olarak bağlayın. Kalıcı binding için `wrangler.standalone.jsonc` dosyasına `r2_buckets: [{binding: "GOOBY_MEDIA", bucket_name: "gooby-media"}]` ekleyin. R2'nin faturalandırma aktivasyonu gerekirse hesap sahibi tamamlar. Binding olmadan yeni görsel yükleme kapalı kalır.

Mağaza sahibinin e-postasıyla sitede kayıt olun ve doğrulama bağlantısını açın. Yeni Gooby projesinin SQL Editor'ünde `scripts/bootstrap-owner.sql` dosyasındaki e-postayı değiştirip çalıştırın. Parola oluşturmaz veya değiştirmez. Daha sonra doğrulanmış çalışanların `auth.users.id` değerlerine `staff_members` tablosunda uygun `manager`, `catalog` veya `fulfilment` rolü atanabilir. Profil alanlarından yetki alınamaz.

`/admin` sayfasında gerçek ürünleri, gramajları, fiyatları ve stokları ekleyin. Teslimat bölgelerini ve ücretlerini işletmeyle doğrulayın. Üretim kataloğu bilerek boş başlar; demo fiyatlar otomatik yayımlanmaz.

## 4. Mağaza sahibiyle ödeme bağlantısı

iyzico üyeliği, sözleşme ve ödemelerin yatırılacağı hesap mağaza adına olmalıdır. İlk denemeler sandbox ortamında yapılır. Sağlayıcı anahtarları doğrudan Worker Secrets'a girilir.

Sunucu callback URL'ini sipariş ID'siyle oluşturur. Webhook adresi `https://ALAN_ADINIZ/api/payments/webhook` şeklindedir. iyzico merchant panelinde HPP bildirimlerini ve **X-IYZ-SIGNATURE-V3** imzasını etkinleştirin; gerekiyorsa sağlayıcı desteğine başvurun.

Akış: müşteri sunucunun hesapladığı tutarı onaylar → stok tek işlemde rezerve edilir → iyzico'nun güvenli ödeme sayfası açılır → Gooby sunucusu imza, token, sipariş, para birimi, tutar ve fraud durumunu doğrular → onaylı ödeme hazırlanabilir siparişe dönüşür. Başarı sayfasına dönmek tek başına ödeme kanıtı değildir.

Kart bilgileri Gooby'ye gelmez. Sağlayıcının istediği alıcı kimlik numarası ona iletilir; Gooby veritabanına yazılmaz. Yabancı müşterilerin kimlik bilgisi seçenekleri ve gerekli veri alanları canlıya geçmeden iyzico ile netleştirilmelidir.

Worker her 5 dakikada en fazla 20 bekleyen ödemeyi tekrar kontrol eder. Süresi dolan rezervler bırakılır. Tekrarlanan bildirimler stokları iki kez değiştirmez. Rezerv bırakıldıktan sonra gelen başarılı ödeme `refund_pending` olur; otomatik teslimata geçmez.

İlk sürümde iadeyi yetkili çalışan iyzico panelinden gerçekleştirir. Gooby'de sipariş iptali otomatik para iadesi yapmaz ve para geri dönmüş gibi göstermez. İşlem referansları mutabakat için saklanır. Otomatik refund API ve kesin iade durumu eşitlemesi sonraki aşamadır; o zamana kadar işletme kontrol eder.

## 5. Canlıya geçiş

`OPERATIONS.md` dosyasındaki senaryoları gerçek sandbox hesabıyla tamamlayın. Ürün içeriği, fiyat, stok, teslimat koşulları, iptal/iade süreçleri, satış metinleri ve kişisel veri bilgilendirmesini mağaza sahibi onaylamalıdır. Yedekleme ve geri yüklemeyi deneyin. Sonra canlı anahtarları, `PAYMENT_MODE=live` ve `SALES_ENABLED=true` ayarlarını girin.

500–1000 kayıtlı kullanıcı tek başına kapasiteyi belirlemez. Veritabanı boyutu, veri çıkışı, Auth kullanımı, Worker istekleri ve CPU ölçülmelidir. Görseller PostgreSQL dışında tutulur; bu uygulama Supabase Edge Functions veya Realtime kullanmaz. iyzico işlem komisyonu ücretsiz barındırmaya dahil değildir. Ücretli siparişler için izleme ve yedekleme sürecini ayrıca planlayın.
