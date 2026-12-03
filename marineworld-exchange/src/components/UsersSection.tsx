import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Check,
  RefreshCw,
  KeyRound,
  ShieldCheck,
  Users,
  Trash2,
  ExternalLink,
  Search,
  CheckCircle2,
  XCircle,
  Plus,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import { ROLE_LABELS } from '../lib/domain';
import {
  fetchExchangeUsersFromFirestore,
  fetchExchangeInviteCodesFromFirestore,
  saveExchangeInviteCodeToFirestore,
  deleteExchangeInviteCodeFromFirestore,
  deleteExchangeUserFromFirestore,
  type ExchangeUser,
} from '../lib/firestoreRepository';
import type { AuditEvent, InviteCodeItem, RoleName, UserInfo } from '../types';
import { cls, StatusBadge } from './ui';

interface UsersSectionProps {
  currentUser: UserInfo;
  csrf: string;
  onNotify: (msg: string, isWarning?: boolean) => void;
}

type SubTab = 'members' | 'codes' | 'audit';

export function UsersSection({
  currentUser,
  csrf,
  onNotify,
}: UsersSectionProps) {
  const [subTab, setSubTab] = useState<SubTab>('members');
  const [loading, setLoading] = useState(true);

  // Users & Members state
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [firestoreUsers, setFirestoreUsers] = useState<ExchangeUser[]>([]);
  const [memberSearch, setMemberSearch] = useState('');

  // Invite codes state
  const [inviteCodes, setInviteCodes] = useState<InviteCodeItem[]>([]);
  const [codeRole, setCodeRole] = useState<RoleName>('operations');
  const [codeNote, setCodeNote] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [generatingCode, setGeneratingCode] = useState(false);
  const [lastGeneratedCode, setLastGeneratedCode] = useState<InviteCodeItem | null>(null);
  const [codeFilter, setCodeFilter] = useState<'all' | 'available' | 'used'>('all');
  const [codeSearch, setCodeSearch] = useState('');

  // Copy feedback state
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  // Audit state
  const [events, setEvents] = useState<AuditEvent[]>([]);

  // Drafts for editing existing user roles/status
  const [draftRoles, setDraftRoles] = useState<Record<string, RoleName>>({});
  const [draftStatuses, setDraftStatuses] = useState<
    Record<string, 'active' | 'pending' | 'disabled'>
  >({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, auditRes, codesRes, fsUsers, fsCodes] = await Promise.all([
        api.getUsers().catch(() => ({ users: [] })),
        api.getAudit().catch(() => ({ events: [] })),
        api.getInviteCodes().catch(() => ({ codes: [] })),
        fetchExchangeUsersFromFirestore().catch(() => []),
        fetchExchangeInviteCodesFromFirestore().catch(() => []),
      ]);

      setUsers(usersRes.users || []);
      setEvents(auditRes.events || []);
      setFirestoreUsers(fsUsers || []);

      // Merge backend invite codes with Firestore invite codes
      const codeMap = new Map<string, InviteCodeItem>();
      for (const c of codesRes.codes || []) {
        codeMap.set(c.code.toUpperCase(), {
          ...c,
          code: c.code.toUpperCase(),
        });
      }
      for (const fc of fsCodes || []) {
        const upper = fc.code.toUpperCase();
        const existing = codeMap.get(upper);
        if (!existing) {
          codeMap.set(upper, {
            code: upper,
            role: (fc.role as RoleName) || 'operations',
            created: fc.createdAt || new Date().toISOString(),
            created_by: fc.createdBy || 'Admin',
            note: fc.note || '',
            used: fc.used ? 1 : 0,
            used_at: fc.usedAt || null,
            used_by: fc.usedBy || null,
          });
        } else if (fc.used && !existing.used) {
          existing.used = 1;
          existing.used_at = fc.usedAt || existing.used_at;
          existing.used_by = fc.usedBy || existing.used_by;
        }
      }

      const mergedCodes = Array.from(codeMap.values()).sort((a, b) =>
        (b.created || '').localeCompare(a.created || '')
      );
      setInviteCodes(mergedCodes);

      // Set drafts
      const nextRoles: Record<string, RoleName> = {};
      const nextStatuses: Record<string, 'active' | 'pending' | 'disabled'> = {};
      for (const u of usersRes.users || []) {
        nextRoles[u.id] = u.role;
        nextStatuses[u.id] = u.status;
      }
      setDraftRoles(nextRoles);
      setDraftStatuses(nextStatuses);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Veriler alınamadı.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Generate single-use authorization code
  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneratingCode(true);
    setCopiedCode(null);
    setCopiedLink(null);

    try {
      const res = await api.createInviteCode(
        {
          role: codeRole,
          note: codeNote.trim(),
          customCode: customCode.trim() ? customCode.trim().toUpperCase() : undefined,
        },
        csrf
      );

      const newCodeItem: InviteCodeItem = {
        code: res.code.code.toUpperCase(),
        role: res.code.role,
        created: res.code.created || new Date().toISOString(),
        created_by: currentUser.email,
        note: codeNote.trim(),
        used: 0,
        used_at: null,
        used_by: null,
      };

      // Also persist to dedicated isolated Firestore invite codes collection
      await saveExchangeInviteCodeToFirestore({
        code: newCodeItem.code,
        role: newCodeItem.role,
        createdAt: newCodeItem.created,
        createdBy: currentUser.email,
        note: newCodeItem.note,
        used: false,
        usedAt: null,
        usedBy: null,
      });

      setLastGeneratedCode(newCodeItem);
      setCodeNote('');
      setCustomCode('');
      onNotify(`Tek kullanımlık ${newCodeItem.code} yetki kodu üretildi!`);
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Yetki kodu üretilemedi.',
        true
      );
    } finally {
      setGeneratingCode(false);
    }
  };

  // Delete / Revoke invite code
  const handleDeleteCode = async (code: string) => {
    if (!window.confirm(`${code} yetki kodunu iptal edip silmek istediğinize emin misiniz?`)) {
      return;
    }
    try {
      await api.deleteInviteCode(code, csrf);
      await deleteExchangeInviteCodeFromFirestore(code);
      onNotify(`${code} yetki kodu başarıyla silindi.`);
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Kod silinemedi.',
        true
      );
    }
  };

  // Copy code string
  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      onNotify(`${code} panoya kopyalandı.`);
      setTimeout(() => setCopiedCode(null), 3000);
    } catch {
      onNotify('Kodu panoya kopyalayamadık.', true);
    }
  };

  // Copy registration link
  const handleCopyLink = async (code: string) => {
    try {
      const url = `${window.location.origin}/?code=${encodeURIComponent(code)}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(code);
      onNotify(`Kayıt bağlantısı kopyalandı: ${url}`);
      setTimeout(() => setCopiedLink(null), 3000);
    } catch {
      onNotify('Bağlantı kopyalanamadı.', true);
    }
  };

  // Save updated user role/status
  const handleSaveUser = async (id: string) => {
    try {
      await api.updateUser(
        id,
        {
          role: draftRoles[id],
          status: draftStatuses[id],
        },
        csrf
      );
      onNotify('Üye yetkisi güncellendi; kullanıcının önceki oturumları yenilendi.');
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Yetki güncellenemedi.',
        true
      );
    }
  };

  // Reset password / activation link for user
  const handleResetUser = async (id: string) => {
    try {
      const res = await api.resetUser(id, csrf);
      await navigator.clipboard.writeText(res.activationUrl);
      onNotify('Şifre sıfırlama bağlantısı üretildi ve panoya kopyalandı.');
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Bağlantı üretilemedi.',
        true
      );
    }
  };

  // Delete user completely from SQLite and Firestore
  const handleDeleteUser = async (m: { id: string; name: string; email: string }) => {
    if (
      !window.confirm(
        `"${m.name}" (${m.email}) kullanıcısını ve tüm erişim yetkilerini sistemden tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`
      )
    ) {
      return;
    }
    try {
      try {
        await api.deleteUser(m.id, csrf);
      } catch (err) {
        console.warn('Backend delete note:', err);
      }
      await deleteExchangeUserFromFirestore(m.email);
      onNotify(`"${m.name}" kullanıcısı başarıyla silindi.`);
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Kullanıcı silinemedi.',
        true
      );
    }
  };

  // Combined list of users (merging SQLite users and Firestore users)
  const combinedMembers = useMemo(() => {
    const map = new Map<string, {
      id: string;
      name: string;
      email: string;
      role: RoleName;
      status: 'active' | 'pending' | 'disabled';
      created: string;
      codeUsed?: string;
    }>();

    // From SQLite
    for (const u of users) {
      const email = (u.email || '').toLowerCase().trim();
      map.set(email, {
        id: u.id,
        name: u.name || email.split('@')[0],
        email,
        role: u.role,
        status: u.status,
        created: u.created || '',
        codeUsed: u.code_used || u.codeUsed,
      });
    }

    // From Firestore
    for (const fu of firestoreUsers) {
      const email = (fu.email || '').toLowerCase().trim();
      if (!email) continue;
      const existing = map.get(email);
      if (existing) {
        if (!existing.codeUsed && fu.codeUsed) {
          existing.codeUsed = fu.codeUsed;
        }
      } else {
        map.set(email, {
          id: fu.id || `fs_${email}`,
          name: fu.name || email.split('@')[0],
          email,
          role: (fu.role as RoleName) || 'operations',
          status: fu.status || 'active',
          created: fu.createdAt || '',
          codeUsed: fu.codeUsed,
        });
      }
    }

    let list = Array.from(map.values());
    if (memberSearch.trim()) {
      const q = memberSearch.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.codeUsed && m.codeUsed.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  }, [users, firestoreUsers, memberSearch]);

  // Filtered invite codes
  const filteredCodes = useMemo(() => {
    return inviteCodes.filter((c) => {
      const isUsed = Boolean(c.used);
      if (codeFilter === 'available' && isUsed) return false;
      if (codeFilter === 'used' && !isUsed) return false;
      if (codeSearch.trim()) {
        const q = codeSearch.toLowerCase().trim();
        const matchesCode = c.code.toLowerCase().includes(q);
        const matchesNote = (c.note || '').toLowerCase().includes(q);
        const matchesUser = (c.used_by || '').toLowerCase().includes(q);
        return matchesCode || matchesNote || matchesUser;
      }
      return true;
    });
  }, [inviteCodes, codeFilter, codeSearch]);

  const availableCount = inviteCodes.filter((c) => !c.used).length;
  const usedCount = inviteCodes.filter((c) => Boolean(c.used)).length;

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white border border-[#e0e5ee] rounded-[14px] p-6 shadow-[0_4px_20px_rgba(16,36,95,0.03)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[6px] bg-[#edf2fe] text-[#10245f] text-[12px] font-semibold mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>MarineWorld Exchange Yönetim Konsolu</span>
            </div>
            <h1 className="text-[22px] font-bold text-[#182033] tracking-tight m-0">
              Exchange Yetki Kodları & Üye Yönetimi
            </h1>
            <p className="text-[13.5px] text-[#657084] mt-1.5 mb-0">
              Operatörler ve adminler için <strong>tek kullanımlık</strong> kayıt kodları oluşturun,
              üyelerin rollerini düzenleyin ve kayıtlı tüm Exchange kullanıcılarını takip edin.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            className={cls.btnSm}
            title="Verileri sunucu ve Firebase'den yenile"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Yenile</span>
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-[#edf1f6]">
          <div className="bg-[#f8fafc] border border-[#e9edf3] rounded-[10px] p-3.5">
            <div className="text-[12px] font-medium text-[#657084]">Toplam Kayıtlı Üye</div>
            <div className="text-[22px] font-bold text-[#182033] mt-0.5">
              {combinedMembers.length}
            </div>
          </div>
          <div className="bg-[#f0fbf4] border border-[#cbeed8] rounded-[10px] p-3.5">
            <div className="text-[12px] font-semibold text-[#14683d]">
              Kullanılabilir Yetki Kodu
            </div>
            <div className="text-[22px] font-bold text-[#14683d] mt-0.5">
              {availableCount}
            </div>
          </div>
          <div className="bg-[#fdf8f0] border border-[#fae5c7] rounded-[10px] p-3.5">
            <div className="text-[12px] font-semibold text-[#865d15]">
              Kullanılmış Kodlar (Kapalı)
            </div>
            <div className="text-[22px] font-bold text-[#865d15] mt-0.5">
              {usedCount}
            </div>
          </div>
          <div className="bg-[#f5f7fc] border border-[#dce3f5] rounded-[10px] p-3.5">
            <div className="text-[12px] font-medium text-[#10245f]">Yetkili Rol Çeşitleri</div>
            <div className="text-[22px] font-bold text-[#10245f] mt-0.5">
              4 Rol
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 mt-6 border-b border-[#edf1f6] -mb-6">
          <button
            type="button"
            onClick={() => setSubTab('codes')}
            className={`flex items-center gap-2 px-4 py-3 text-[13.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
              subTab === 'codes'
                ? 'border-[#10245f] text-[#10245f]'
                : 'border-transparent text-[#657084] hover:text-[#182033]'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Tek Kullanımlık Yetki Kodları</span>
            <span className="px-2 py-0.5 text-[11px] rounded-full bg-[#eef2fa] text-[#10245f]">
              {inviteCodes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`flex items-center gap-2 px-4 py-3 text-[13.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
              subTab === 'members'
                ? 'border-[#10245f] text-[#10245f]'
                : 'border-transparent text-[#657084] hover:text-[#182033]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Kayıtlı Exchange Üyeleri</span>
            <span className="px-2 py-0.5 text-[11px] rounded-full bg-[#eef2fa] text-[#10245f]">
              {combinedMembers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`flex items-center gap-2 px-4 py-3 text-[13.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
              subTab === 'audit'
                ? 'border-[#10245f] text-[#10245f]'
                : 'border-transparent text-[#657084] hover:text-[#182033]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Güvenlik & Audit Günlüğü</span>
          </button>
        </div>
      </div>

      {/* SUBTAB 1: TEK KULLANIMLIK YETKİ KODLARI */}
      {subTab === 'codes' && (
        <div className="space-y-6">
          {/* Info Card: Codes are strictly generated in MarineWorld Admin */}
          <div className="bg-[#f8fafc] border border-[#d8e2ee] rounded-[14px] p-5 shadow-xs flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-[8px] bg-[#edf2fe] text-[#10245f] grid place-items-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#182033] m-0">
                Merkezi Yetkilendirme Konsolu
              </h2>
              <p className="text-[13px] text-[#657084] mt-1 mb-0 leading-relaxed">
                Exchange tek kullanımlık kayıt kodları güvenlik ve denetim gereği yalnızca{' '}
                <a
                  href="https://uphi-marineworld-admin.web.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#10245f] underline hover:text-[#18307d]"
                >
                  MarineWorld Superadmin Terminali
                </a>{' '}
                üzerinden üretilmektedir. Exchange panelinde kod üretimi kapalıdır; burada yalnızca yetkili kodların kullanım durumları takip edilmektedir.
              </p>
            </div>
          </div>

          {/* Generated Codes List Table */}
          <div className="bg-white border border-[#e0e5ee] rounded-[14px] p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-[16px] font-bold text-[#182033] m-0">
                  Üretilen Yetki Kodları Listesi
                </h3>
                <p className="text-[12.5px] text-[#657084] mt-0.5 mb-0">
                  Kullanılan kodlar anında kapatılır ve hangi üye tarafından ne zaman kullanıldığı kaydedilir.
                </p>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8c97aa] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Kod veya not ara…"
                    value={codeSearch}
                    onChange={(e) => setCodeSearch(e.target.value)}
                    className={`${cls.inputSm} pl-8 w-44`}
                  />
                </div>

                <div className="flex items-center bg-[#f0f3f8] p-0.5 rounded-[7px]">
                  <button
                    type="button"
                    onClick={() => setCodeFilter('all')}
                    className={`px-2.5 py-1 text-[12px] font-semibold rounded-[6px] transition-colors ${
                      codeFilter === 'all'
                        ? 'bg-white text-[#10245f] shadow-xs'
                        : 'text-[#657084] hover:text-[#182033]'
                    }`}
                  >
                    Tümü ({inviteCodes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeFilter('available')}
                    className={`px-2.5 py-1 text-[12px] font-semibold rounded-[6px] transition-colors ${
                      codeFilter === 'available'
                        ? 'bg-white text-[#14683d] shadow-xs'
                        : 'text-[#657084] hover:text-[#182033]'
                    }`}
                  >
                    Kullanılabilir ({availableCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeFilter('used')}
                    className={`px-2.5 py-1 text-[12px] font-semibold rounded-[6px] transition-colors ${
                      codeFilter === 'used'
                        ? 'bg-white text-[#865d15] shadow-xs'
                        : 'text-[#657084] hover:text-[#182033]'
                    }`}
                  >
                    Kullanılmış ({usedCount})
                  </button>
                </div>
              </div>
            </div>

            <div className={cls.tableWrap}>
              <table className={cls.table}>
                <thead>
                  <tr>
                    <th className={cls.th}>YETKİ KODU</th>
                    <th className={cls.th}>ATANAN ROL</th>
                    <th className={cls.th}>OLUŞTURAN & NOT</th>
                    <th className={cls.th}>DURUM</th>
                    <th className={`${cls.th} text-right`}>İŞLEMLER</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-[#657084]">
                        Yetki kodları yükleniyor…
                      </td>
                    </tr>
                  ) : filteredCodes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[#657084]">
                        Kriterlere uygun yetki kodu bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    filteredCodes.map((c) => {
                      const isUsed = Boolean(c.used);
                      return (
                        <tr key={c.code} className="hover:bg-[#f8fafc]/70 transition-colors">
                          <td className={cls.td}>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[14px] font-bold text-[#10245f] bg-[#f0f3f8] px-2.5 py-1 rounded-[6px] border border-[#e2e7f0]">
                                {c.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyCode(c.code)}
                                title="Kodu Kopyala"
                                className="p-1 text-[#657084] hover:text-[#10245f] hover:bg-[#edf2fe] rounded transition-colors"
                              >
                                {copiedCode === c.code ? (
                                  <Check className="w-3.5 h-3.5 text-[#14683d]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className={cls.td}>
                            <span className="inline-flex items-center px-2.5 py-1 rounded-[5px] text-[12px] font-semibold bg-[#edf2fe] text-[#10245f]">
                              {ROLE_LABELS[c.role] || c.role}
                            </span>
                          </td>

                          <td className={cls.td}>
                            <div className="text-[13px] font-medium text-[#182033]">
                              {c.note || '—'}
                            </div>
                            <div className="text-[11.5px] text-[#657084] mt-0.5">
                              {c.created_by} · {new Date(c.created).toLocaleString('tr-TR')}
                            </div>
                          </td>

                          <td className={cls.td}>
                            {isUsed ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#f4f5f7] text-[#657084] border border-[#e0e4eb]">
                                  <XCircle className="w-3 h-3 text-[#94a3b8]" />
                                  <span>Kullanıldı (Kapalı)</span>
                                </span>
                                {c.used_by && (
                                  <div className="text-[11px] text-[#657084] mt-0.5 font-medium">
                                    Kullanan: <strong>{c.used_by}</strong>
                                    {c.used_at ? ` (${new Date(c.used_at).toLocaleDateString('tr-TR')})` : ''}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#e8f5ee] text-[#14683d] border border-[#cbeed8]">
                                  <CheckCircle2 className="w-3 h-3 text-[#14683d]" />
                                  <span>Kullanılabilir (Tek Seferlik)</span>
                                </span>
                                <div className="text-[11px] text-[#657084] mt-0.5">
                                  Kayıt bekliyor
                                </div>
                              </div>
                            )}
                          </td>

                          <td className={`${cls.td} text-right`}>
                            <div className="flex items-center justify-end gap-1.5">
                              {!isUsed && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyLink(c.code)}
                                  className={cls.btnSm}
                                  title="Doğrudan bu kodla kayıt olma bağlantısını kopyala"
                                >
                                  {copiedLink === c.code ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-[#14683d]" />
                                      <span>Kopyalandı</span>
                                    </>
                                  ) : (
                                    <>
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      <span>Kayıt Linki</span>
                                    </>
                                  )}
                                </button>
                              )}

                              {!isUsed && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCode(c.code)}
                                  className="p-1.5 text-[#b3261e] hover:bg-[#fdf2f2] rounded-[6px] transition-colors"
                                  title="Yetki kodunu iptal et ve sil"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: KAYITLI EXCHANGE ÜYELERİ */}
      {subTab === 'members' && (
        <div className="bg-white border border-[#e0e5ee] rounded-[14px] p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-bold text-[#182033] m-0">
                Kayıtlı Exchange Üyeleri & Operatörleri
              </h2>
              <p className="text-[13px] text-[#657084] mt-0.5 mb-0">
                MarineWorld Exchange platformuna kayıt olmuş tüm admin, operatör ve finans kullanıcıları.
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#8c97aa] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="İsim, e-posta veya kod ile ara…"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className={`${cls.inputSm} pl-8.5 w-full`}
              />
            </div>
          </div>

          <div className={cls.tableWrap}>
            <table className={cls.table}>
              <thead>
                <tr>
                  <th className={cls.th}>ÜYE / OPERATÖR</th>
                  <th className={cls.th}>KAYIT YETKİ KODU</th>
                  <th className={cls.th}>ROLÜ</th>
                  <th className={cls.th}>DURUM</th>
                  <th className={cls.th}>KAYIT TARİHİ</th>
                  <th className={`${cls.th} text-right`}>İŞLEM</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[#657084]">
                      Üye kayıtları yükleniyor…
                    </td>
                  </tr>
                ) : combinedMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[#657084]">
                      Kayıtlı üye bulunamadı.
                    </td>
                  </tr>
                ) : (
                  combinedMembers.map((m) => {
                    const isCurrentUser = m.id === currentUser.id || m.email === currentUser.email;
                    return (
                      <tr key={m.id} className="hover:bg-[#f8fafc]/70 transition-colors">
                        <td className={cls.td}>
                          <div className="font-semibold text-[#182033] flex items-center gap-1.5">
                            <span>{m.name}</span>
                            {isCurrentUser && (
                              <span className="text-[10.5px] px-1.5 py-0.2 rounded bg-[#edf2fe] text-[#10245f] font-semibold">
                                Siz
                              </span>
                            )}
                          </div>
                          <div className="text-[12.5px] text-[#657084] font-mono mt-0.5">
                            {m.email}
                          </div>
                        </td>

                        <td className={cls.td}>
                          {m.codeUsed ? (
                            <span className="font-mono text-[12px] font-semibold text-[#10245f] bg-[#f0f3f8] px-2 py-0.5 rounded border border-[#dce3f0]">
                              {m.codeUsed}
                            </span>
                          ) : (
                            <span className="text-[12px] text-[#8c97aa]">—</span>
                          )}
                        </td>

                        <td className={cls.td}>
                          <select
                            aria-label={`${m.email} rolü`}
                            value={draftRoles[m.id] || m.role}
                            onChange={(e) =>
                              setDraftRoles((prev) => ({
                                ...prev,
                                [m.id]: e.target.value as RoleName,
                              }))
                            }
                            className="border border-[#d8dfe8] rounded-[7px] px-2.5 py-1.5 bg-white text-[#182033] text-[13px] font-medium"
                          >
                            {(Object.entries(ROLE_LABELS) as Array<[RoleName, string]>).map(
                              ([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              )
                            )}
                          </select>
                        </td>

                        <td className={cls.td}>
                          <div className="flex items-center gap-2">
                            <StatusBadge
                              tone={
                                m.status === 'active'
                                  ? 'green'
                                  : m.status === 'pending'
                                    ? 'amber'
                                    : 'neutral'
                              }
                            >
                              {m.status === 'active'
                                ? 'Aktif'
                                : m.status === 'pending'
                                  ? 'Bekliyor'
                                  : 'Kapalı'}
                            </StatusBadge>

                            <select
                              aria-label={`${m.email} durumu`}
                              value={draftStatuses[m.id] || m.status}
                              onChange={(e) =>
                                setDraftStatuses((prev) => ({
                                  ...prev,
                                  [m.id]: e.target.value as 'active' | 'pending' | 'disabled',
                                }))
                              }
                              className="border border-[#d8dfe8] rounded-[7px] px-2 py-1 bg-white text-[#182033] text-[12px]"
                            >
                              <option value="active">Aktif</option>
                              <option value="pending">Bekliyor</option>
                              <option value="disabled">Kapalı</option>
                            </select>
                          </div>
                        </td>

                        <td className={`${cls.td} whitespace-nowrap text-[12.5px] text-[#657084]`}>
                          {m.created ? new Date(m.created).toLocaleDateString('tr-TR') : '—'}
                        </td>

                        <td className={`${cls.td} text-right`}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSaveUser(m.id)}
                              className={cls.btnSm}
                              title="Rol ve durum değişikliklerini kaydet"
                            >
                              Kaydet
                            </button>

                            {!isCurrentUser && (
                              <button
                                type="button"
                                onClick={() => void handleResetUser(m.id)}
                                className={cls.btnSm}
                                title="Şifre sıfırlama bağlantısı üret"
                              >
                                Şifre Sıfırla
                              </button>
                            )}

                            {!isCurrentUser && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[12px] font-semibold text-[#b3261e] hover:bg-[#fdf2f2] transition-colors cursor-pointer border border-[#f5c6cb]"
                                title="Kullanıcıyı ve tüm erişimini tamamen sil"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Sil</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: GÜVENLİK & AUDIT GÜNLÜĞÜ */}
      {subTab === 'audit' && (
        <div className="bg-white border border-[#e0e5ee] rounded-[14px] p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-[17px] font-bold text-[#182033] m-0">
              Güvenlik İşlem Geçmişi (Audit Log)
            </h2>
            <p className="text-[13px] text-[#657084] mt-0.5 mb-0">
              Kullanıcı kayıtları, giriş denemeleri, yetki kodu üretimleri ve veri güncellemeleri.
            </p>
          </div>

          <div className={cls.tableWrap}>
            <table className={cls.table}>
              <thead>
                <tr>
                  <th className={cls.th}>TARİH</th>
                  <th className={cls.th}>KULLANICI / E-POSTA</th>
                  <th className={cls.th}>EYLEM</th>
                  <th className={cls.th}>DETAY</th>
                </tr>
              </thead>
              <tbody>
                {events.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-[#657084]">
                      Henüz güvenlik kaydı yok.
                    </td>
                  </tr>
                ) : (
                  events.map((ev, idx) => (
                    <tr key={`${ev.at}-${idx}`} className="hover:bg-[#f8fafc]/70">
                      <td className={`${cls.td} tabular-nums whitespace-nowrap text-[12.5px]`}>
                        {new Date(ev.at).toLocaleString('tr-TR')}
                      </td>
                      <td className={`${cls.td} font-medium`}>{ev.email || '—'}</td>
                      <td className={cls.td}>
                        <span className="font-semibold text-[#182033]">{ev.action}</span>
                      </td>
                      <td className={`${cls.td} text-[#657084] text-[12.5px]`}>
                        {ev.detail || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
