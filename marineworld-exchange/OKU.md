# MARINE EXCHANGE · Güvenli yönetim paneli

Bu paket mevcut ekosistem/franchise panelinin sunuculu sürümüdür. HTML dosyasını tek başına açmak güvenli oturum başlatmaz. Paket test kullanıcısı, gerçek parola veya hazır admin hesabı içermez.

## Mac üzerinde başlatma

1. ZIP'i tamamen açın. `BASLAT.command` dosyasını çalıştırın. Node.js 24 veya üzeri gerekir; bu Mac'te mevcut ChatGPT Node kurulumu da bulunursa kullanılabilir.
2. Açılan ilk kurulum ekranına Terminal'de gösterilen tek kullanımlık kodu girin. Kod ayrıca `data/ilk-admin-kodu.txt` içindedir.
3. Kendi adınızı, e-postanızı ve en az 12 karakterli şifrenizi belirleyin. Sonraki girişler yalnız e-posta ve şifreyle yapılır.
4. Terminal açık kaldığı sürece panel `http://127.0.0.1:8790` üzerinden çalışır. Terminali kapatmak sunucuyu durdurur. Yeniden başlatınca kayıtlar korunur.

Diğer sistemler: paket dizininde `node server.mjs`. İlk kurulum kodu aynı data klasöründedir.

## Admin kullanıcı yönetimi

Kullanıcılar & Yetkiler: ad, e-posta ve rol girin. Oluşan 48 saatlik aktivasyon bağlantısını kullanıcıya güvenli kanaldan iletin. Kullanıcı şifresini kendisi belirler; admin şifreleri göremez. Otomatik e-posta gönderimi bağlı değildir. Dışarıdan serbest kayıt yoktur.

- **Admin:** tüm iş ve finans kayıtları, yedekleme, kullanıcılar ve güvenlik geçmişi.
- **Operasyon:** ekosistemler, işletmeciler, franchise alanları, kurulum/devir ve OS hesap stoğu; finans yok.
- **Finans:** fiyatlar, satışlar, tahsilatlar; operasyon kayıtlarını okur, OS hesap stoğu ve rezervasyon kodlarını göremez.
- **Görüntüleyici:** operasyon bilgilerini salt okunur görür; finans ve OS gizli bilgileri yoktur.

Roller bu yönetim paneli için kurum içi rollerdir. Franchise müşterisinin yalnız kendi şirketine erişmesi için kapsam bazlı ayrı yetkilendirme gerekir; bu pakette müşteriye özel tenant erişimi açılmamıştır. İşletmeci kaydı otomatik kullanıcı hesabı oluşturmaz.

Hesabı kapatmak veya rol değiştirmek mevcut oturumları iptal eder. Şifre sıfırlama bağlantısı üretildiğinde eski giriş engellenir. Aktif son admin kendini kapatamaz. Tek admin erişimini kaybederse yetkili sunucu sorumlusu aynı dizinde `node recover-admin.mjs admin@example.com` çalıştırarak yeni aktivasyon bağlantısı üretir. Bu komut yalnız sunucu sahibinin erişiminde tutulmalıdır.

## Kayıt ve yedekleme

Veriler artık tarayıcının localStorage alanına yazılmaz. İş verileri sunucudaki SQLite veritabanında AES-256-GCM ile şifrelenir; kullanıcı şifreleri ayrı tuzlu scrypt özetiyle tutulur. Oturum cookie'si HttpOnly/SameSite Strict, internet HTTPS yayınında Secure'dür. Boşta oturum 30 dakikada, tüm oturumlar en geç 8 saatte sona erer. Kaydetmede sürüm kontrolü eşzamanlı kullanıcıların birbirinin verisini sessizce ezmesini önler.

Eski panelde kendi eklediğiniz kayıtlar varsa eski sürümden JSON yedeğini alın; yeni panelde admin olarak Ayarlar & Yedekleme → Yedekten yükle kullanın. Paket yalnız özgün planlama kataloğunu içerir. Eski HTML içindeki kayıtları internete koymayın.

Admin JSON yedeği çözülmüş iş verisi içerir; güvenli saklayın. Tam sistem yedeği için sunucuyu durdurup `data` klasörünün tamamını güvenli, erişimi sınırlı bir yere kopyalayın. `encryption.key` kaybolursa iş verisi çözülemez. Veritabanı, anahtarlar, admin kodları ve yedekler public dizininde veya git deposunda tutulmamalıdır. Şifreleme anahtarına ve veritabanına birlikte erişebilen sunucu yöneticisi veriyi çözebilir.

## İnternette yayınlama

Bu paket henüz bir domain'e kurulmamıştır. Herkese açık yayında HTTPS reverse proxy, kalıcı özel disk, otomatik yedekleme ve servis olarak çalışma yapılandırılmalıdır. Örnek: `APP_ORIGIN=https://panel.sirketiniz.com PORT=8790 BIND_HOST=127.0.0.1 node server.mjs`. Proxy doğru Host başlığını korumalıdır. Yerel olmayan HTTP origin uygulama tarafından reddedilir. Çoklu sunucu/replica için ortak veritabanına geçiş gerekir; bu sürüm tek sunucu içindir. Firebase veya MarineWorld.City OS kimlik doğrulamasıyla bağlı değildir; bu panelin ayrı giriş sistemidir.

## Doğrulama

`node --test tests/*.test.mjs`: yetkisiz erişim, ilk admin, hatalı giriş, CSRF, kullanıcı aktivasyonu, dört rol, veri değişikliği, sürüm çatışması, hesap kapatma ve çıkış kontrolleri. Testler geçicidir; gerçek kayıtları etkilemez.

## OS tahsilatları ve operatör payı

Müşteriden kurulum, abonelik ve ilgili bedelleri MarineWorld.City | OS alır. ARGENTO müşteri tahsilatı yapmaz. OS bedeli kaydında anlaşmadaki ARGENTO operatör payı doğrudan sabit tutar veya vergi hariç iskontolu bedelin yüzdesi olarak girilir. OS müşteri tahsilatı, OS iadesi ve OS → ARGENTO pay aktarımı ayrı takip edilir. Sözleşme payı ARGENTO’ya para geldiği anlamına gelmez; aktarılan tutar ayrı gösterilir. Aktarılmayan sözleşme farkı otomatik hakediş, gelir tahakkuku veya vade hesabı değildir. Bu panel platform ödeme sistemine bağlı değildir; kayıtlar OS raporu veya dekonttan elle girilir. Önceki OS payı esaslı kayıtların tutarları korunur, düzenlenirken eşdeğer operatör payı gösterilir. Eski doğrudan tahsilat kayıtları varsa geriye dönük olarak OS tahsilatına çevrilmez; yeni kayıtlarda ARGENTO tahsilat kanalı seçilemez.

Güncel paylaşım kuralı: Yeni kayıtlarda ARGENTO payı sabit %30'dur ve formda değiştirilemez. OS’nin firmaya uyguladığı iskonto oranı ayrıca girilir; pay, iskonto sonrası vergi hariç net tutardan hesaplanır. Örnek: 1.000 USD liste bedeli, %20 firma iskontosu → 800 USD net OS bedeli; ARGENTO 240 USD, OS 560 USD. %20 yalnız örnek iskontodur. Önceki tarihsel pay kayıtları geriye dönük değiştirilmez.
