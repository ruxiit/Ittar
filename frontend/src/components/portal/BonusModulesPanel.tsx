'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Download,
  GraduationCap,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface Props {
  userRole: string;
}

/* ============================================================================
 * M4 — Wishes & Workload Allocation (B-01 & B-02)
 * ========================================================================== */
export function M4WishesPanel({ userRole }: Props) {
  const { lang } = useLanguage();
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isGovernance = isN1 || userRole === 'N2_DOYEN' || userRole === 'N3_RECTORAT';

  const [campaign, setCampaign] = useState<{
    titre: string;
    semestre: string;
    ouverte: boolean;
    date_limite: string;
  } | null>(null);
  const [stats, setStats] = useState<{
    totalTeachers: number;
    submittedCount: number;
    submissionRatePct: number;
  } | null>(null);
  const [wishes, setWishes] = useState<
    Array<{
      id: string;
      enseignant_nom: string;
      modules_codes: string[];
      types_preferes: string[];
      contraintes: string;
    }>
  >([]);
  const [allocations, setAllocations] = useState<
    Array<{
      enseignant_id: string;
      enseignant_nom: string;
      modules_affectes: string[];
      total_heures_eq_td: number;
      charge_statutaire: number;
      heures_complementaires: number;
    }>
  >([]);
  const [modules, setModules] = useState<Array<{ id: string; code: string; intitule?: string }>>([]);
  const [selectedMods, setSelectedMods] = useState<string[]>([]);
  const [contraintes, setContraintes] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [wData, meta] = await Promise.all([
        apiRequest<{
          campaign: typeof campaign;
          stats: typeof stats;
          wishes: typeof wishes;
          allocations: typeof allocations;
        }>('/wishes'),
        apiRequest<{ modules?: Array<{ id: string; code: string; intitule?: string }> }>('/edt/meta'),
      ]);
      setCampaign(wData.campaign);
      setStats(wData.stats);
      setWishes(wData.wishes ?? []);
      setAllocations(wData.allocations ?? []);
      setModules(meta.modules ?? []);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Erreur chargement');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await loadData();
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  async function handleSubmitWish(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/wishes', {
        method: 'POST',
        body: JSON.stringify({
          module_ids: selectedMods,
          types_preferes: ['CM', 'TD'],
          contraintes,
        }),
      });
      setMsg(
        lang === 'ar' ? 'تم إرسال بطاقة الرغبات بنجاح' : 'Fiche de vœux enregistrée'
      );
      await loadData();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Erreur');
    }
  }

  async function handleAllocate() {
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/wishes/allocate', { method: 'POST' });
      setMsg(
        lang === 'ar'
          ? 'تم حساب توزيع الأعباء والساعات الإضافية'
          : 'Affectation et heures complémentaires calculées'
      );
      await loadData();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Erreur');
    }
  }

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-[#00752E]" />
          <h2 className="text-lg font-bold text-[#1D1D1F]">
            {lang === 'ar'
              ? 'بطاقة الرغبات وتوزيع الأعباء (M4)'
              : lang === 'fr'
                ? 'Vœux Enseignants & Affectation des Charges (M4)'
                : 'Instructor Wishes & Workload (M4)'}
          </h2>
        </div>
        {stats && (
          <StatusBadge variant="green" mono>
            {stats.submittedCount}/{stats.totalTeachers} ({stats.submissionRatePct}%)
          </StatusBadge>
        )}
      </div>

      {campaign && (
        <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-[#1D1D1F]">{campaign.titre}</div>
            <div className="text-[#6E6E73] font-mono">
              {campaign.semestre} · {campaign.date_limite}
            </div>
          </div>
          <StatusBadge variant={campaign.ouverte ? 'green' : 'red'}>
            {campaign.ouverte ? 'OUVERTE' : 'FERMÉE'}
          </StatusBadge>
        </div>
      )}

      {msg && (
        <div className="rounded-xl bg-[#EAF6EE] p-3 text-xs font-medium text-[#00752E]">{msg}</div>
      )}
      {err && (
        <div className="rounded-xl bg-[#FDECEB] p-3 text-xs font-medium text-[#AC1300]">{err}</div>
      )}

      {isTeacher && (
        <form onSubmit={(e) => void handleSubmitWish(e)} className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 space-y-3">
          <div className="text-xs font-bold text-[#1D1D1F]">
            {lang === 'ar' ? 'اختيار المقاييس المفضلة' : 'Sélectionner vos modules souhaités'}
          </div>
          <div className="flex flex-wrap gap-2">
            {modules.map((m) => {
              const active = selectedMods.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setSelectedMods((prev) =>
                      prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                    )
                  }
                  className={`rounded-full border px-3 py-1 font-mono text-xs cursor-pointer ${
                    active
                      ? 'border-[#00752E] bg-[#00752E] text-white'
                      : 'border-[#E5E5EA] bg-white text-[#1D1D1F]'
                  }`}
                >
                  {m.code}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={contraintes}
            onChange={(e) => setContraintes(e.target.value)}
            placeholder={lang === 'ar' ? 'قيود أو أوقات مفضلة...' : 'Contraintes ou créneaux préférés...'}
            className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={selectedMods.length === 0}
            className="rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-50"
          >
            {lang === 'ar' ? 'إرسال بطاقة الرغبات' : 'Soumettre mes vœux'}
          </button>
        </form>
      )}

      {isN1 && (
        <button
          type="button"
          onClick={() => void handleAllocate()}
          className="rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer"
        >
          {lang === 'ar' ? 'حساب توزيع الأعباء والساعات الإضافية' : 'Calculer affectation & heures complémentaires'}
        </button>
      )}

      {isGovernance && wishes.length > 0 && (
        <div className="space-y-2">
          {wishes.map((w) => (
            <div key={w.id} className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] p-3 text-xs flex justify-between">
              <span className="font-bold">{w.enseignant_nom}</span>
              <span className="font-mono text-[#00752E]">{w.modules_codes.join(', ')}</span>
            </div>
          ))}
        </div>
      )}

      {allocations.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
          <table className="w-full text-start text-xs">
            <thead className="bg-[#F5F5F7] text-[#6E6E73]">
              <tr>
                <th className="px-3 py-2 text-start">Enseignant</th>
                <th className="px-3 py-2 text-start">Modules</th>
                <th className="px-3 py-2 text-center">Éq. TD</th>
                <th className="px-3 py-2 text-center">Heures Comp.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5EA]">
              {allocations.map((a) => (
                <tr key={a.enseignant_id}>
                  <td className="px-3 py-2 font-semibold">{a.enseignant_nom}</td>
                  <td className="px-3 py-2 font-mono">{a.modules_affectes.join(', ')}</td>
                  <td className="px-3 py-2 text-center font-mono">{a.total_heures_eq_td}h</td>
                  <td className="px-3 py-2 text-center font-mono font-bold text-[#00752E]">
                    +{a.heures_complementaires}h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ============================================================================
 * M5 — Thesis & Memoire Supervision (B-03)
 * ========================================================================== */
const STAGES = ['SUJET', 'VALIDATION', 'REDACTION', 'PRE_SOUTENANCE', 'DEPOT_FINAL'] as const;

export function M5SupervisionPanel({ userRole }: Props) {
  const { lang } = useLanguage();
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const [items, setItems] = useState<
    Array<{
      id: string;
      etudiant_nom: string;
      niveau: string;
      titre_sujet: string;
      etape: string;
      progression_pct: number;
    }>
  >([]);
  const [etudiantNom, setEtudiantNom] = useState('');
  const [titreSujet, setTitreSujet] = useState('');

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<{ supervisions: typeof items }>('/supervision');
      setItems(res.supervisions ?? []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await loadData();
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!etudiantNom.trim() || !titreSujet.trim()) return;
    await apiRequest('/supervision', {
      method: 'POST',
      body: JSON.stringify({ etudiant_nom: etudiantNom, titre_sujet: titreSujet }),
    });
    setEtudiantNom('');
    setTitreSujet('');
    await loadData();
  }

  async function handleStageChange(id: string, etape: string) {
    await apiRequest(`/supervision/${encodeURIComponent(id)}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ etape }),
    });
    await loadData();
  }

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <GraduationCap className="h-5 w-5 text-[#00752E]" />
        <h2 className="text-lg font-bold text-[#1D1D1F]">
          {lang === 'ar'
            ? 'تأطير المذكرات والأطروحات (M5)'
            : lang === 'fr'
              ? 'Encadrement des Mémoires & Thèses (M5)'
              : 'Thesis & Dissertation Supervision (M5)'}
        </h2>
      </div>

      {isTeacher && (
        <form onSubmit={(e) => void handleCreate(e)} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            required
            value={etudiantNom}
            onChange={(e) => setEtudiantNom(e.target.value)}
            placeholder={lang === 'ar' ? 'اسم الطالب' : 'Nom étudiant'}
            className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={titreSujet}
            onChange={(e) => setTitreSujet(e.target.value)}
            placeholder={lang === 'ar' ? 'عنوان المذكرة' : 'Titre du sujet'}
            className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#00752E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'إضافة' : 'Ajouter'}</span>
          </button>
        </form>
      )}

      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id} className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[#1D1D1F]">{item.titre_sujet}</div>
                <div className="text-xs text-[#6E6E73]">
                  {item.etudiant_nom} · {item.niveau}
                </div>
              </div>
              <StatusBadge variant="green" mono>
                {item.etape} ({item.progression_pct}%)
              </StatusBadge>
            </div>
            {isTeacher && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {STAGES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void handleStageChange(item.id, st)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold cursor-pointer ${
                      item.etape === st
                        ? 'bg-[#00752E] text-white'
                        : 'border border-[#E5E5EA] bg-white text-[#6E6E73]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ============================================================================
 * M6 — Academic CV & ORCID Publications (B-04 & B-05)
 * ========================================================================== */
export function M6CvOrcidPanel({ userRole }: Props) {
  const { lang } = useLanguage();
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const [profile, setProfile] = useState<{
    grade: string;
    formation: string;
    enseignement: string;
    recherche: string;
    encadrements: string;
    orcid_id: string;
    publications: Array<{ id: string; titre: string; apa7: string; ieee: string }>;
  } | null>(null);
  const [citationFmt, setCitationFmt] = useState<'apa7' | 'ieee'>('apa7');
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<{ profile: typeof profile }>('/cv');
      setProfile(res.profile);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await loadData();
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  async function handleOrcidImport() {
    setSyncMsg(null);
    const res = await apiRequest<{ added: number; duplicatesSkipped: number; profile: typeof profile }>(
      '/cv/orcid-import',
      {
        method: 'POST',
        body: JSON.stringify({ orcid_id: profile?.orcid_id }),
      }
    );
    setProfile(res.profile);
    setSyncMsg(`ORCID: +${res.added} (${res.duplicatesSkipped} doublons ignorés)`);
  }

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#00752E]" />
          <h2 className="text-lg font-bold text-[#1D1D1F]">
            {lang === 'ar'
              ? 'السيرة الأكاديمية والمنشورات ORCID (M6)'
              : lang === 'fr'
                ? 'CV Académique & Publications ORCID (M6)'
                : 'Academic CV & ORCID Publications (M6)'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isTeacher && (
            <button
              type="button"
              onClick={() => void handleOrcidImport()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>ORCID Import</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void apiDownloadBlob('/cv/pdf', 'cv-academique-ubma.pdf')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="flex items-center gap-1.5 rounded-xl bg-[#EAF6EE] p-3 text-xs font-medium text-[#00752E]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{syncMsg}</span>
        </div>
      )}

      {profile && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 text-xs sm:grid-cols-2">
            <div><strong>Grade:</strong> {profile.grade}</div>
            <div><strong>ORCID:</strong> <span className="font-mono">{profile.orcid_id}</span></div>
            <div><strong>Formation:</strong> {profile.formation}</div>
            <div><strong>Encadrements:</strong> {profile.encadrements}</div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1D1D1F]">
              Publications ({profile.publications.length})
            </span>
            <div className="flex gap-1">
              {(['apa7', 'ieee'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setCitationFmt(fmt)}
                  className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase cursor-pointer ${
                    citationFmt === fmt
                      ? 'bg-[#00752E] text-white'
                      : 'border border-[#E5E5EA] bg-white text-[#6E6E73]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {profile.publications.map((p) => (
              <div key={p.id} className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs">
                {citationFmt === 'apa7' ? p.apa7 : p.ieee}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
