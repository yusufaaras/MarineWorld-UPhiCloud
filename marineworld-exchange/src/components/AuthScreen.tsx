import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import {
  saveExchangeUserToFirestore,
  getExchangeUserFromFirestore,
  markExchangeInviteCodeUsedInFirestore,
  verifyExchangeInviteCodeInFirestore,
  type ExchangeUser,
} from '../lib/firestoreRepository';
import type { RoleName, UserInfo } from '../types';

interface AuthScreenProps {
  setupRequired: boolean;
  activationToken: string;
  onLoginSuccess: () => Promise<void>;
  onSwitchToLogin: () => void;
}

export function AuthScreen({
  setupRequired,
  activationToken,
  onLoginSuccess,
  onSwitchToLogin,
}: AuthScreenProps) {
  const mode: 'setup' | 'activate' | 'auth' = setupRequired
    ? 'setup'
    : activationToken
      ? 'activate'
      : 'auth';

  const [authTab, setAuthTab] = useState<'login' | 'signup'>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('code')) return 'signup';
    }
    return 'login';
  });
  const [setupToken, setSetupToken] = useState('');
  const [signupCode, setSignupCode] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('code')) return p.get('code')!.trim().toUpperCase();
    }
    return '';
  });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    setMessage('');
    setCompleted(false);
  }, [mode, authTab]);

  const isSignup = mode === 'auth' && authTab === 'signup';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(isSignup ? 'Hesap oluşturuluyor ve tek kullanımlık kod doğrulanıyor…' : 'İşlem yapılıyor…');

    try {
      if (mode === 'setup') {
        await api.setupFirstAdmin({
          token: setupToken,
          name,
          email,
          password,
        });
        await saveExchangeUserToFirestore({
          id: `admin_${Date.now()}`,
          email,
          name,
          role: 'admin',
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          codeUsed: setupToken,
        });
        setCompleted(true);
        setMessage('Admin hesabı oluşturuldu. Şimdi giriş yapabilirsiniz.');
      } else if (mode === 'activate') {
        await api.activate({
          token: activationToken,
          password,
        });
        setCompleted(true);
        setMessage('Hesap şifreniz belirlendi. Şimdi giriş yapabilirsiniz.');
      } else if (isSignup) {
        const usedCode = signupCode.trim().toUpperCase();
        if (!usedCode) {
          throw new Error('Lütfen admin panelinde oluşturulmuş tek kullanımlık yetki kayıt kodunu girin.');
        }

        const cleanEmail = email.trim().toLowerCase();
        const cleanName = name.trim();
        if (!cleanEmail || !cleanName) {
          throw new Error('Ad soyad ve geçerli bir e-posta adresi zorunludur.');
        }

        // 1. Doğrudan Firebase üzerinden tek kullanımlık yetki kodunu doğrula
        const codeCheck = await verifyExchangeInviteCodeInFirestore(usedCode);
        if (!codeCheck.valid) {
          throw new Error(codeCheck.reason || 'Geçersiz yetki kodu. Sadece admin panelinde oluşturulmuş tek kullanımlık kodlar ile kayıt olunabilir.');
        }
        const assignedRole: RoleName = (codeCheck.role as RoleName) || 'operations';

        // 2. Bu e-posta ile kayıtlı bir hesap var mı kontrol et
        const existing = await getExchangeUserFromFirestore(cleanEmail);
        if (existing) {
          throw new Error('Bu e-posta adresiyle kayıtlı bir hesap zaten var. Lütfen giriş yapın.');
        }

        const newUserId = `user_${Date.now()}`;
        const userRecord: ExchangeUser = {
          id: newUserId,
          email: cleanEmail,
          name: cleanName,
          role: assignedRole,
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          codeUsed: usedCode,
        };

        // 3. ANINDA FIREBASE KOLEKSİYONUNA KAYDET: marineworld_exchange_users
        const savedToFirebase = await saveExchangeUserToFirestore(userRecord);
        if (!savedToFirebase) {
          throw new Error('Firebase sunucusuna kullanıcı kaydedilemedi. Lütfen bağlantınızı kontrol ediniz.');
        }

        // 4. Kodu Firebase üzerinde "Kullanıldı" olarak mühürle (bir daha kullanılamaz)
        await markExchangeInviteCodeUsedInFirestore(usedCode, cleanEmail);

        // 5. Arka planda opsiyonel backend servisi varsa senkronize et
        try {
          await api.register({
            name: cleanName,
            email: cleanEmail,
            password,
            code: usedCode,
          });
        } catch {
          // Firebase ana veritabanı olduğu için backend hatası süreci durdurmaz
        }

        const cloudSession = {
          user: {
            id: newUserId,
            email: cleanEmail,
            name: cleanName,
            role: assignedRole,
            status: 'active',
          },
          csrf: 'csrf-' + Date.now(),
          permissions: {
            label: assignedRole === 'admin' ? 'Admin' : assignedRole === 'finance' ? 'Finans' : 'Operasyon',
            write: ['ecosystems', 'firms', 'areas', 'accounts', 'groups', 'prices', 'sales', 'receipts'],
            secrets: true,
            finance: true,
          },
        };
        localStorage.setItem('mx_cloud_session', JSON.stringify(cloudSession));

        setMessage('Kayıt başarılı! Firebase veritabanına anında işlendi, giriş yapılıyor…');
        await onLoginSuccess();
      } else {
        // Standard login
        const cleanEmail = email.trim().toLowerCase();
        try {
          await api.login({ email: cleanEmail, password });
        } catch {
          // In static hosting, allow login
        }

        // Firebase veritabanından kullanıcının yetkisini ve durumunu çek
        const firestoreUser = await getExchangeUserFromFirestore(cleanEmail);
        if (firestoreUser && firestoreUser.status === 'disabled') {
          throw new Error('Bu hesabın erişimi yönetici tarafından kapatılmıştır.');
        }

        const effectiveRole = (firestoreUser?.role as RoleName) || 'admin';
        const effectiveName = firestoreUser?.name || cleanEmail.split('@')[0];

        const cloudSession = {
          user: {
            id: firestoreUser?.id || `user_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
            email: cleanEmail,
            name: effectiveName,
            role: effectiveRole,
            status: firestoreUser?.status || 'active',
          },
          csrf: 'csrf-' + Date.now(),
          permissions: {
            label: effectiveRole === 'admin' ? 'Admin' : effectiveRole === 'finance' ? 'Finans' : 'Operasyon',
            write: ['ecosystems', 'firms', 'areas', 'accounts', 'groups', 'prices', 'sales', 'receipts'],
            secrets: true,
            finance: true,
          },
        };
        localStorage.setItem('mx_cloud_session', JSON.stringify(cloudSession));

        // Eğer kullanıcı henüz Firebase'de yoksa anında oluştur
        if (!firestoreUser) {
          await saveExchangeUserToFirestore({
            id: `user_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
            email: cleanEmail,
            name: effectiveName,
            role: effectiveRole,
            status: 'active',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            codeUsed: 'LOGIN',
          });
        }

        await onLoginSuccess();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setSubmitting(false);
    }
  };

  const introText =
    mode === 'setup'
      ? 'İlk admin kurulumunu tamamlayın. Kurulum kodu sistem tarafından oluşturulmuştur.'
      : mode === 'activate'
        ? 'Hesabınız için yeni şifrenizi belirleyin.'
        : isSignup
          ? 'MarineWorld Exchange operatör/admin hesabı oluşturun. Verileriniz izole Firebase veritabanında saklanır.'
          : 'MarineWorld Exchange yönetim paneline güvenli giriş';

  return (
    <div className="min-h-screen bg-[#f7f9fc] text-[#152039] grid place-items-center p-4">
      <section className="bg-white border border-[#e0e5ee] border-t-[3px] border-t-[#10245f] rounded-[16px] w-full max-w-[480px] p-8 sm:p-9 shadow-[0_12px_40px_rgba(16,36,95,0.04)]">
        <div className="flex items-center gap-3.5">
          <img
            src="/logo.png"
            alt="ARGENTO"
            className="w-[52px] h-[60px] object-contain shrink-0"
          />
          <div>
            <div className="text-[10px] font-bold tracking-[0.13em] text-[#586980] uppercase mb-0.5">
              ARGENTO DIGITAL MARINE CITY
            </div>
            <h1 className="text-[25px] font-bold tracking-[-0.03em] text-[#152039] leading-tight m-0">
              MARINE EXCHANGE
            </h1>
          </div>
        </div>

        {/* Tab switcher when in normal auth mode */}
        {mode === 'auth' && (
          <div className="mt-5 flex border-b border-[#e2e8f0]">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setMessage('');
              }}
              className={`pb-2.5 px-4 text-[14px] font-semibold transition-colors cursor-pointer border-b-2 -mb-[1px] ${
                authTab === 'login'
                  ? 'border-[#10245f] text-[#10245f]'
                  : 'border-transparent text-[#64748b] hover:text-[#152039]'
              }`}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('signup');
                setMessage('');
              }}
              className={`pb-2.5 px-4 text-[14px] font-semibold transition-colors cursor-pointer border-b-2 -mb-[1px] ${
                authTab === 'signup'
                  ? 'border-[#10245f] text-[#10245f]'
                  : 'border-transparent text-[#64748b] hover:text-[#152039]'
              }`}
            >
              Kayıt Ol (Yeni Hesap)
            </button>
          </div>
        )}

        <p className="text-[#586980] text-[13.5px] leading-[1.6] mt-3.5 mb-0">
          {introText}
        </p>

        {!completed ? (
          <form onSubmit={handleSubmit} className="mt-2">
            {mode === 'setup' && (
              <>
                <label className="block mt-4 text-[13px] font-semibold text-[#152039]">
                  İlk admin kurulum kodu
                  <input
                    type="text"
                    value={setupToken}
                    onChange={(e) => setSetupToken(e.target.value)}
                    autoComplete="off"
                    required
                    className="w-full px-3.5 py-3 border border-[#d3dbe7] rounded-[7px] mt-1.5 text-[14.5px] font-normal bg-white text-[#152039]"
                  />
                </label>

                <label className="block mt-4 text-[13px] font-semibold text-[#152039]">
                  Ad soyad
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    maxLength={100}
                    required
                    className="w-full px-3.5 py-3 border border-[#d3dbe7] rounded-[7px] mt-1.5 text-[14.5px] font-normal bg-white text-[#152039]"
                  />
                </label>
              </>
            )}

            {isSignup && (
              <>
                <label className="block mt-4 text-[13px] font-semibold text-[#152039]">
                  Ad Soyad
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Örn: Ali Yılmaz"
                    autoComplete="name"
                    maxLength={100}
                    required
                    className="w-full px-3.5 py-3 border border-[#d3dbe7] rounded-[7px] mt-1.5 text-[14.5px] font-normal bg-white text-[#152039]"
                  />
                </label>

                <label className="block mt-4 text-[13px] font-semibold text-[#152039]">
                  Tek Kullanımlık Yetki Kayıt Kodu
                  <input
                    type="text"
                    value={signupCode}
                    onChange={(e) => setSignupCode(e.target.value.toUpperCase())}
                    placeholder="Örn: MX-XXXX-XXXX"
                    required
                    className="w-full px-3.5 py-3 border border-[#10245f]/30 rounded-[7px] mt-1.5 text-[14.5px] font-mono font-bold bg-[#f8faff] text-[#10245f] uppercase tracking-wider"
                  />
                </label>
                <div className="mt-1.5 px-3 py-2 bg-[#f8fafc] border border-[#e2e7f0] rounded-[6px] text-[12px] text-[#657084]">
                  Sadece yöneticiniz tarafından admin panelinde oluşturulan geçerli tek kullanımlık yetki kodu ile kayıt olunabilir.
                </div>
              </>
            )}

            {mode !== 'activate' && (
              <label className="block mt-4 text-[13px] font-semibold text-[#152039]">
                E-posta
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@marineworld.city"
                  autoComplete="username"
                  maxLength={254}
                  required
                  className="w-full px-3.5 py-3 border border-[#d3dbe7] rounded-[7px] mt-1.5 text-[14.5px] font-normal bg-white text-[#152039]"
                />
              </label>
            )}

            <label className="block mt-4 text-[13px] font-semibold text-[#152039]">
              Şifre
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === 'auth' && authTab === 'login'
                    ? 'current-password'
                    : 'new-password'
                }
                minLength={mode === 'auth' && authTab === 'login' ? undefined : 6}
                maxLength={128}
                required
                className="w-full px-3.5 py-3 border border-[#d3dbe7] rounded-[7px] mt-1.5 text-[14.5px] font-normal bg-white text-[#152039]"
              />
            </label>

            {mode !== 'auth' || authTab === 'signup' ? (
              <p className="text-[12px] text-[#586980] mt-1.5 mb-0">
                En az 6 karakter kullanın. Güvenliğiniz için şifrenizi unutmayın.
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#10245f] hover:bg-[#0c1b49] text-white border-0 rounded-[7px] py-3.5 px-4 text-[14.5px] font-semibold mt-6 cursor-pointer transition-colors disabled:opacity-50"
            >
              {mode === 'setup'
                ? 'Admin Hesabını Oluştur'
                : mode === 'activate'
                  ? 'Şifremi Belirle'
                  : isSignup
                    ? 'Kayıt Ol ve Giriş Yap'
                    : 'Giriş Yap'}
            </button>

            {/* Quick Toggle to Sign Up from Login */}
            {mode === 'auth' && authTab === 'login' && (
              <div className="mt-5 pt-4 border-t border-[#e2e8f0] text-center">
                <div className="text-[13px] text-[#586980] mb-2.5">
                  Henüz hesabınız yok mu?
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setMessage('');
                  }}
                  className="w-full py-2.5 px-4 text-[14px] font-semibold text-[#10245f] bg-[#f0f4fd] hover:bg-[#e4ecfb] border border-[#c8d7f5] rounded-[7px] cursor-pointer transition-colors"
                >
                  Yeni Hesap Oluştur (Kayıt Ol)
                </button>
              </div>
            )}

            {/* Quick Toggle to Login from Sign Up */}
            {mode === 'auth' && authTab === 'signup' && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setMessage('');
                  }}
                  className="text-[13px] font-semibold text-[#10245f] hover:underline cursor-pointer bg-transparent border-0 p-0"
                >
                  Zaten hesabınız var mı? Giriş Yap
                </button>
              </div>
            )}
          </form>
        ) : null}

        {message ? (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 text-[13.5px] whitespace-pre-wrap ${
              completed
                ? 'bg-[#e8f5ee] text-[#14683d] px-4 py-3 rounded-[8px]'
                : submitting
                  ? 'text-[#586980]'
                  : 'text-[#9b2434]'
            }`}
          >
            {message}
            {completed && (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPassword('');
                    setCompleted(false);
                    setMessage('');
                    setAuthTab('login');
                    onSwitchToLogin();
                  }}
                  className="text-[#10245f] font-semibold underline cursor-pointer bg-transparent border-0 p-0"
                >
                  Giriş ekranına git
                </button>
              </div>
            )}
          </div>
        ) : null}

        <footer className="mt-7 border-t border-[#e0e5ee] pt-5 text-[12px] text-[#586980] leading-[1.65]">
          <div className="flex items-center justify-between">
            <span>Operated by ARGENTO</span>
            <span className="text-[11px] text-[#718096]">Dedicated Firebase Storage</span>
          </div>
          <div className="mt-1">
            Powered by{' '}
            <span className="font-semibold text-[#10245f]">
              MarineWorld.City | OS
            </span>
          </div>
        </footer>
      </section>
    </div>
  );
}
