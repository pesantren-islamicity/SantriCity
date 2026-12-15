import React, { useEffect, useMemo, useState } from 'react';
import {
  MonthlyJuzPlanStatus,
  MonthlyJuzTargetPlan,
  SantriProfile,
  TahfidzEntry,
  UserRole,
} from '../types/pesantren';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from 'recharts';
import {
  BookOpen,
  Calendar,
  Check,
  Edit3,
  FileSpreadsheet,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { exportToCsv } from '../services/storageService';

interface MonthlyJuzPlannerPanelProps {
  santri: SantriProfile;
  plans: MonthlyJuzTargetPlan[];
  tahfidzList: TahfidzEntry[];
  currentRole: UserRole;
  onAddPlan: (plan: Omit<MonthlyJuzTargetPlan, 'id'>) => void;
  onUpdatePlan: (plan: MonthlyJuzTargetPlan) => void;
  onDeletePlan: (planId: string) => void;
  onReplaceSantriPlans: (santriId: string, newPlans: MonthlyJuzTargetPlan[]) => void;
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatBulanLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (Number.isNaN(year) || monthIdx < 0 || monthIdx > 11) return ym;
  return `${MONTH_NAMES_ID[monthIdx]} ${year}`;
}

export function formatShortBulanLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const yearShort = parts[0].slice(-2);
  const monthIdx = Number(parts[1]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return ym;
  return `${SHORT_MONTH_NAMES_ID[monthIdx]} '${yearShort}`;
}

function addMonthsYM(startYM: string, offset: number): string {
  const [yStr, mStr] = startYM.split('-');
  const y = Number(yStr) || 2026;
  const m = (Number(mStr) || 12) - 1;
  const d = new Date(Date.UTC(y, m + offset, 1));
  const newY = d.getUTCFullYear();
  const newM = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${newY}-${newM}`;
}

const SURAH_HINTS_BY_JUZ: Record<number, string> = {
  1: 'Al-Fatihah – Al-Baqarah 141',
  5: 'An-Nisa 24 – 147',
  10: 'Al-Anfal 41 – At-Taubah 92',
  12: 'Hud 6 – Yusuf 52',
  13: 'Yusuf 53 – Ibrahim 52',
  14: 'Al-Hijr – An-Nahl',
  15: 'Al-Isra – Al-Kahf 74',
  16: 'Al-Kahf 75 – Thaha 135',
  17: 'Al-Anbiya – Al-Hajj',
  18: 'Al-Mu\'minun – Al-Furqan 20',
  19: 'Al-Furqan 21 – An-Naml 55',
  20: 'An-Naml 56 – Al-Ankabut 45',
  21: 'Al-Ankabut 46 – Al-Ahzab 30',
  22: 'Al-Ahzab 31 – Yasin 27',
  23: 'Yasin 28 – Az-Zumar 31',
  24: 'Az-Zumar 32 – Fushshilat 46',
  25: 'Fushshilat 47 – Al-Jatsiyah',
  26: 'Al-Ahqaf – Adz-Dzariyat 30',
  27: 'Adz-Dzariyat 31 – Al-Hadid',
  28: 'Al-Mujadilah – At-Tahrim',
  29: 'Al-Mulk – Al-Mursalat',
  30: 'An-Naba – An-Nas (Juz Amma)',
};

function getSurahFocusForRange(startJuz: number, endJuz: number): string {
  const fromInt = Math.min(30, Math.max(1, Math.floor(startJuz) + 1));
  const toInt = Math.min(30, Math.max(fromInt, Math.ceil(endJuz)));
  const hint = SURAH_HINTS_BY_JUZ[toInt] || SURAH_HINTS_BY_JUZ[fromInt];
  if (fromInt === toInt) {
    return hint ? `Juz ${fromInt} (${hint})` : `Pendalaman Juz ${fromInt}`;
  }
  return `Juz ${fromInt} – ${toInt}${hint ? ` (${hint})` : ''}`;
}

export const MonthlyJuzPlannerPanel: React.FC<MonthlyJuzPlannerPanelProps> = ({
  santri,
  plans,
  tahfidzList,
  currentRole,
  onAddPlan,
  onUpdatePlan,
  onDeletePlan,
  onReplaceSantriPlans,
}) => {
  const canEdit =
    currentRole === 'santri' ||
    currentRole === 'ustaz' ||
    currentRole === 'admin' ||
    currentRole === 'wali';

  const sortedPlans = useMemo(
    () => [...plans].sort((a, b) => a.bulan.localeCompare(b.bulan)),
    [plans]
  );

  // Chart display mode
  const [chartMode, setChartMode] = useState<'bulanan' | 'kumulatif'>('kumulatif');

  // Auto-generator state
  const minTargetEnd = Math.min(30, Math.max(1, Math.ceil(santri.capaianJuz)));
  const [genTargetAkhir, setGenTargetAkhir] = useState<number>(
    Math.min(30, Math.max(minTargetEnd, santri.targetJuz || 30))
  );
  const [genDurasiBulan, setGenDurasiBulan] = useState<number>(6);
  const [genMulaiBulan, setGenMulaiBulan] = useState<string>('2026-12');
  const [genMurajaahJuz, setGenMurajaahJuz] = useState<number>(5);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState<boolean>(false);

  // Inline feedback banner (replaces alert)
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Modal Create/Edit Monthly Plan
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingPlan, setEditingPlan] = useState<MonthlyJuzTargetPlan | null>(null);
  const [formBulan, setFormBulan] = useState<string>('2027-03');
  const [formTargetBulanIni, setFormTargetBulanIni] = useState<string>('1.5');
  const [formRealisasiBulanIni, setFormRealisasiBulanIni] = useState<string>('0');
  const [formTargetKumulatif, setFormTargetKumulatif] = useState<string>('20');
  const [formRealisasiKumulatif, setFormRealisasiKumulatif] = useState<string>(
    String(santri.capaianJuz)
  );
  const [formSurahFokus, setFormSurahFokus] = useState<string>('');
  const [formMurajaah, setFormMurajaah] = useState<string>('5');
  const [formStatus, setFormStatus] = useState<MonthlyJuzPlanStatus>('Direncanakan');
  const [formCatatan, setFormCatatan] = useState<string>('');

  useEffect(() => {
    setGenTargetAkhir(Math.min(30, Math.max(minTargetEnd, santri.targetJuz || 30)));
    setConfirmReplaceOpen(false);
    setPendingDeleteId(null);
  }, [santri.id, santri.targetJuz, minTargetEnd]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isModalOpen) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  // Derived KPI metrics
  const remainingToTarget = Math.max(0, Number((santri.targetJuz - santri.capaianJuz).toFixed(1)));
  const achievedMonths = sortedPlans.filter((p) => p.status === 'Tercapai').length;
  const avgMonthlyTarget =
    sortedPlans.length > 0
      ? Number(
          (
            sortedPlans.reduce((sum, p) => sum + p.targetJuzBulanIni, 0) / sortedPlans.length
          ).toFixed(2)
        )
      : 0;
  const latestTargetCumulative =
    sortedPlans.length > 0
      ? sortedPlans[sortedPlans.length - 1].targetKumulatifJuz
      : santri.capaianJuz;
  const totalZiyadahLogged = tahfidzList.filter((t) => t.tipe === 'Ziyadah').length;

  // Generator preview calculations
  const genRemainingJuz = Math.max(0, Number((genTargetAkhir - santri.capaianJuz).toFixed(1)));
  const genMonthlyPace =
    genDurasiBulan > 0 ? Number((genRemainingJuz / genDurasiBulan).toFixed(2)) : 0;
  const genPagesPerDay = Number(((genMonthlyPace * 20) / 26).toFixed(1)); // ~26 active days/month

  const buildGeneratedSchedule = (): MonthlyJuzTargetPlan[] => {
    const schedule: MonthlyJuzTargetPlan[] = [];
    const totalToCover = Math.max(0.5, Number((genTargetAkhir - santri.capaianJuz).toFixed(2)));
    const stepPerMonth = Number((totalToCover / genDurasiBulan).toFixed(2));
    let runningStart = santri.capaianJuz;

    for (let i = 0; i < genDurasiBulan; i++) {
      const ym = addMonthsYM(genMulaiBulan, i);
      const isLast = i === genDurasiBulan - 1;
      const rawEnd = isLast ? genTargetAkhir : Math.min(genTargetAkhir, runningStart + stepPerMonth);
      const roundedEnd = Number(rawEnd.toFixed(1));
      const increment = Number(Math.max(0.2, roundedEnd - runningStart).toFixed(2));

      schedule.push({
        id: `mjp-${santri.id}-${ym}-${Date.now()}-${i}`,
        santriId: santri.id,
        bulan: ym,
        bulanLabel: formatBulanLabel(ym),
        targetJuzBulanIni: increment,
        targetKumulatifJuz: roundedEnd,
        realisasiJuzBulanIni: 0,
        realisasiKumulatifJuz: santri.capaianJuz,
        targetHalaman: Math.round(increment * 20),
        surahFokus: getSurahFocusForRange(runningStart, roundedEnd),
        targetMurajaahJuz: genMurajaahJuz,
        status: i === 0 ? 'Sedang Berjalan' : 'Direncanakan',
        catatanStrategi: `Target ritme ${Math.max(1, Math.round((increment * 20) / 26))} halaman/hari efektif + murajaah ${genMurajaahJuz} juz/bulan.`,
      });

      runningStart = roundedEnd;
    }

    return schedule;
  };

  const handleApplyGenerator = (mode: 'replace' | 'append') => {
    const generated = buildGeneratedSchedule();
    if (mode === 'replace') {
      onReplaceSantriPlans(santri.id, generated);
      setFeedbackNotice(
        `Roadmap hafalan ${generated.length} bulan menuju Juz ${genTargetAkhir} berhasil disusun untuk ${santri.nama}.`
      );
      setConfirmReplaceOpen(false);
    } else {
      const existingMonths = new Set(sortedPlans.map((p) => p.bulan));
      const nonDuplicates = generated.filter((g) => !existingMonths.has(g.bulan));
      if (nonDuplicates.length === 0) {
        setFeedbackNotice('Semua bulan pada rentang generator sudah ada di daftar rencana.');
        return;
      }
      nonDuplicates.forEach((plan) => {
        const { id: _unused, ...rest } = plan;
        void _unused;
        onAddPlan(rest);
      });
      setFeedbackNotice(
        `${nonDuplicates.length} bulan target baru ditambahkan tanpa menimpa jadwal yang sudah ada.`
      );
    }
  };

  const handleOpenCreateModal = () => {
    const nextMonth =
      sortedPlans.length > 0
        ? addMonthsYM(sortedPlans[sortedPlans.length - 1].bulan, 1)
        : '2027-01';
    const baseKumulatif =
      sortedPlans.length > 0
        ? sortedPlans[sortedPlans.length - 1].targetKumulatifJuz
        : santri.capaianJuz;
    const defaultIncrement = 1.5;
    const nextKumulatif = Math.min(30, Number((baseKumulatif + defaultIncrement).toFixed(1)));

    setEditingPlan(null);
    setFormBulan(nextMonth);
    setFormTargetBulanIni(String(defaultIncrement));
    setFormRealisasiBulanIni('0');
    setFormTargetKumulatif(String(nextKumulatif));
    setFormRealisasiKumulatif(String(santri.capaianJuz));
    setFormSurahFokus(getSurahFocusForRange(baseKumulatif, nextKumulatif));
    setFormMurajaah('5');
    setFormStatus('Direncanakan');
    setFormCatatan('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (plan: MonthlyJuzTargetPlan) => {
    setEditingPlan(plan);
    setFormBulan(plan.bulan);
    setFormTargetBulanIni(String(plan.targetJuzBulanIni));
    setFormRealisasiBulanIni(String(plan.realisasiJuzBulanIni));
    setFormTargetKumulatif(String(plan.targetKumulatifJuz));
    setFormRealisasiKumulatif(String(plan.realisasiKumulatifJuz));
    setFormSurahFokus(plan.surahFokus);
    setFormMurajaah(String(plan.targetMurajaahJuz));
    setFormStatus(plan.status);
    setFormCatatan(plan.catatanStrategi);
    setIsModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetBulanIni = Math.max(0.25, Number(formTargetBulanIni) || 1);
    const realisasiBulanIni = Math.max(0, Number(formRealisasiBulanIni) || 0);
    const targetKumulatif = Math.min(30, Math.max(0, Number(formTargetKumulatif) || 0));
    const realisasiKumulatif = Math.min(30, Math.max(0, Number(formRealisasiKumulatif) || 0));
    const murajaah = Math.max(0, Number(formMurajaah) || 0);

    const autoStatus: MonthlyJuzPlanStatus =
      realisasiBulanIni >= targetBulanIni && formStatus !== 'Tertunda'
        ? 'Tercapai'
        : formStatus;

    const payload: Omit<MonthlyJuzTargetPlan, 'id'> = {
      santriId: santri.id,
      bulan: formBulan,
      bulanLabel: formatBulanLabel(formBulan),
      targetJuzBulanIni: targetBulanIni,
      targetKumulatifJuz: targetKumulatif,
      realisasiJuzBulanIni: realisasiBulanIni,
      realisasiKumulatifJuz: realisasiKumulatif,
      targetHalaman: Math.round(targetBulanIni * 20),
      surahFokus: formSurahFokus.trim() || 'Penguatan Ziyadah & Murajaah',
      targetMurajaahJuz: murajaah,
      status: autoStatus,
      catatanStrategi: formCatatan.trim() || 'Setoran rutin ba\'da Subuh bersama musyrif.',
    };

    if (editingPlan) {
      onUpdatePlan({ ...payload, id: editingPlan.id });
      setFeedbackNotice(`Target bulan ${payload.bulanLabel} berhasil diperbarui.`);
    } else {
      onAddPlan(payload);
      setFeedbackNotice(`Target hafalan bulan ${payload.bulanLabel} ditambahkan.`);
    }
    setIsModalOpen(false);
  };

  const handleAdjustRealization = (plan: MonthlyJuzTargetPlan, delta: number) => {
    const nextRealisasi = Math.max(
      0,
      Number((plan.realisasiJuzBulanIni + delta).toFixed(2))
    );
    const diff = Number((nextRealisasi - plan.realisasiJuzBulanIni).toFixed(2));
    const nextKumulatif = Math.min(
      30,
      Math.max(0, Number((plan.realisasiKumulatifJuz + diff).toFixed(1)))
    );
    const nextStatus: MonthlyJuzPlanStatus =
      nextRealisasi >= plan.targetJuzBulanIni
        ? 'Tercapai'
        : nextRealisasi > 0
          ? 'Sedang Berjalan'
          : 'Direncanakan';

    onUpdatePlan({
      ...plan,
      realisasiJuzBulanIni: nextRealisasi,
      realisasiKumulatifJuz: nextKumulatif,
      status: nextStatus,
    });
  };

  const handleStatusChange = (plan: MonthlyJuzTargetPlan, newStatus: MonthlyJuzPlanStatus) => {
    const nextRealisasi =
      newStatus === 'Tercapai' && plan.realisasiJuzBulanIni < plan.targetJuzBulanIni
        ? plan.targetJuzBulanIni
        : plan.realisasiJuzBulanIni;
    const nextKumulatif =
      newStatus === 'Tercapai' && plan.realisasiKumulatifJuz < plan.targetKumulatifJuz
        ? plan.targetKumulatifJuz
        : plan.realisasiKumulatifJuz;

    onUpdatePlan({
      ...plan,
      realisasiJuzBulanIni: nextRealisasi,
      realisasiKumulatifJuz: nextKumulatif,
      status: newStatus,
    });
  };

  const handleExportMonthlyCsv = () => {
    const rows = sortedPlans.map((p) => ({
      Bulan: p.bulanLabel,
      TargetBulanIniJuz: p.targetJuzBulanIni,
      RealisasiBulanIniJuz: p.realisasiJuzBulanIni,
      TargetKumulatifJuz: p.targetKumulatifJuz,
      RealisasiKumulatifJuz: p.realisasiKumulatifJuz,
      TargetHalaman: p.targetHalaman,
      SurahFokus: p.surahFokus,
      TargetMurajaahJuz: p.targetMurajaahJuz,
      Status: p.status,
      CatatanStrategi: p.catatanStrategi,
    }));
    exportToCsv(`target_hafalan_juz_bulanan_${santri.nis}`, rows);
    setFeedbackNotice(`Berkas CSV target hafalan bulanan untuk ${santri.nama} siap diunduh.`);
  };

  const chartData = useMemo(
    () =>
      sortedPlans.map((p) => ({
        bulan: formatShortBulanLabel(p.bulan),
        bulanFull: p.bulanLabel,
        targetBulanan: p.targetJuzBulanIni,
        realisasiBulanan: p.realisasiJuzBulanIni,
        targetKumulatif: p.targetKumulatifJuz,
        realisasiKumulatif: p.realisasiKumulatifJuz,
      })),
    [sortedPlans]
  );

  const getStatusTextClass = (status: MonthlyJuzPlanStatus): string => {
    switch (status) {
      case 'Tercapai':
        return 'text-emerald-400';
      case 'Sedang Berjalan':
        return 'text-sky-400';
      case 'Tertunda':
        return 'text-amber-400';
      default:
        return 'text-neutral-400';
    }
  };

  return (
    <div className="space-y-6">
      {feedbackNotice && (
        <div className="p-3.5 rounded-xl bg-neutral-900 border border-emerald-500/40 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-emerald-300">
            <Check className="w-4 h-4 shrink-0" />
            <span>{feedbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="text-neutral-400 hover:text-white p-1"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Capaian Hafalan Saat Ini</span>
            <BookOpen className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {santri.capaianJuz} <span className="text-sm text-neutral-400">/ {santri.targetJuz} Juz</span>
          </div>
          <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
            Sisa {remainingToTarget} Juz · {totalZiyadahLogged} setoran ziyadah tercatat
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Proyeksi Akhir Roadmap</span>
            <TrendingUp className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-sky-300">
            {latestTargetCumulative} <span className="text-sm text-neutral-400">Juz</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Kumulatif pada akhir bulan terencana
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Rata-Rata Ritme Bulanan</span>
            <Calendar className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-300">
            {avgMonthlyTarget} <span className="text-sm text-neutral-400">Juz/bln</span>
          </div>
          <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
            ~{Math.round(avgMonthlyTarget * 20)} halaman mushaf / bulan
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Bulan Target Tercapai</span>
            <Check className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-300">
            {achievedMonths} <span className="text-sm text-neutral-400">/ {sortedPlans.length} Bulan</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Evaluasi ketuntasan bulanan santri
          </p>
        </div>
      </div>

      {/* Auto Roadmap Generator + Chart Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Auto Generator Panel */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-800">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>Perencana Otomatis Juz Bulanan</span>
              </h3>
              <p className="text-[11px] text-neutral-400 mt-1">
                Hitung distribusi setoran bulanan secara proporsional dari posisi juz santri saat ini.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Target Juz Akhir</label>
              <input
                type="number"
                min={minTargetEnd}
                max={30}
                step={0.5}
                value={genTargetAkhir}
                onChange={(e) =>
                  setGenTargetAkhir(Math.min(30, Math.max(minTargetEnd, Number(e.target.value) || minTargetEnd)))
                }
                disabled={!canEdit}
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Durasi Rencana</label>
              <select
                value={genDurasiBulan}
                onChange={(e) => setGenDurasiBulan(Number(e.target.value))}
                disabled={!canEdit}
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
              >
                <option value={3}>3 Bulan (Intensif)</option>
                <option value={6}>6 Bulan (1 Semester)</option>
                <option value={9}>9 Bulan</option>
                <option value={12}>12 Bulan (1 Tahun)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Mulai Bulan</label>
              <input
                type="month"
                value={genMulaiBulan}
                onChange={(e) => setGenMulaiBulan(e.target.value)}
                disabled={!canEdit}
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Murajaah (Juz/Bln)</label>
              <input
                type="number"
                min={1}
                max={30}
                value={genMurajaahJuz}
                onChange={(e) => setGenMurajaahJuz(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
                disabled={!canEdit}
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-neutral-400">
              <span>Estimasi Beban Setoran</span>
              <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                {genMonthlyPace} Juz / bulan
              </span>
            </div>
            <div className="flex items-center justify-between text-neutral-400">
              <span>Target Harian (26 Hari Efektif)</span>
              <span className="font-mono tabular-nums text-white">
                ~{genPagesPerDay} halaman / hari
              </span>
            </div>
            <div className="flex items-center justify-between text-neutral-400">
              <span>Rentang Target Juz</span>
              <span className="font-mono tabular-nums text-neutral-200">
                Juz {santri.capaianJuz} → Juz {genTargetAkhir} ({genRemainingJuz} Juz)
              </span>
            </div>
          </div>

          {canEdit && (
            <div className="space-y-2">
              {!confirmReplaceOpen ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortedPlans.length > 0) {
                        setConfirmReplaceOpen(true);
                      } else {
                        handleApplyGenerator('replace');
                      }
                    }}
                    className="flex-1 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-neutral-950 transition-colors"
                  >
                    Susun Jadwal {genDurasiBulan} Bulan
                  </button>
                  {sortedPlans.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleApplyGenerator('append')}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors"
                    >
                      Tambah Bulan Baru
                    </button>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-neutral-950 border border-amber-500/40 space-y-2 text-xs">
                  <p className="text-neutral-200">
                    Ganti {sortedPlans.length} rencana bulanan yang ada dengan jadwal baru {genDurasiBulan} bulan?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyGenerator('replace')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-neutral-950 font-semibold"
                    >
                      Ya, Ganti Jadwal
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReplaceOpen(false)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Chart Panel */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col justify-between space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                Grafik Target vs Realisasi Hafalan Bulanan
              </h3>
              <p className="text-[11px] text-neutral-400">
                Pantau keselarasan antara rencana setoran bulanan dan realisasi mutabaah santri.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl self-start">
              <button
                type="button"
                onClick={() => setChartMode('kumulatif')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  chartMode === 'kumulatif'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Kumulatif Juz
              </button>
              <button
                type="button"
                onClick={() => setChartMode('bulanan')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  chartMode === 'bulanan'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Target Bulanan
              </button>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-xl">
              Belum ada data target bulanan untuk divisualisasikan.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                  <XAxis
                    dataKey="bulan"
                    tick={{ fill: '#a3a3a3', fontSize: 11 }}
                    axisLine={{ stroke: '#404040' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#a3a3a3', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    domain={chartMode === 'kumulatif' ? [0, 30] : [0, 'auto']}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a0a0a',
                      borderColor: '#262626',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#f5f5f5',
                    }}
                    formatter={(value, name) => [
                      `${value ?? 0} Juz`,
                      String(name ?? ''),
                    ]}
                    labelFormatter={(_, payload) =>
                      payload && payload[0] ? payload[0].payload.bulanFull : ''
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  {chartMode === 'kumulatif' ? (
                    <>
                      <Bar
                        dataKey="targetKumulatif"
                        name="Target Kumulatif"
                        fill="#38bdf8"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                      <Bar
                        dataKey="realisasiKumulatif"
                        name="Realisasi Kumulatif"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </>
                  ) : (
                    <>
                      <Bar
                        dataKey="targetBulanan"
                        name="Target Bulan Ini"
                        fill="#38bdf8"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                      <Bar
                        dataKey="realisasiBulanan"
                        name="Realisasi Bulan Ini"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Action Bar for Monthly List */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <div>
          <h3 className="text-sm font-bold text-white">
            Daftar Rencana Target Hafalan Juz Bulanan
          </h3>
          <p className="text-xs text-neutral-400">
            Perbarui realisasi juz secara langsung saat santri menuntaskan setoran ziyadah bulanan.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportMonthlyCsv}
            disabled={sortedPlans.length === 0}
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ekspor CSV Bulanan</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-neutral-950 transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Target Bulan</span>
            </button>
          )}
        </div>
      </div>

      {/* Monthly Plans List */}
      {sortedPlans.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
          <Calendar className="w-9 h-9 text-neutral-600 mx-auto" />
          <h4 className="text-sm font-bold text-neutral-200">
            Belum Ada Rencana Hafalan Juz Bulanan
          </h4>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            Gunakan perencana otomatis di atas atau tambahkan target bulanan secara manual untuk memetakan langkah menuju khatam {santri.targetJuz} juz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedPlans.map((plan) => {
            const pct =
              plan.targetJuzBulanIni > 0
                ? Math.min(100, Math.round((plan.realisasiJuzBulanIni / plan.targetJuzBulanIni) * 100))
                : 0;
            const isConfirmingDelete = pendingDeleteId === plan.id;

            return (
              <div
                key={plan.id}
                className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Top metadata row (unboxed typography, zero static pill clutter) */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-neutral-400 flex-wrap">
                        <span className={`font-semibold ${getStatusTextClass(plan.status)}`}>
                          {plan.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {plan.targetHalaman} halaman mushaf
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Murajaah {plan.targetMurajaahJuz} Juz
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-white mt-1">{plan.bulanLabel}</h4>
                      <p className="text-xs text-emerald-400 mt-0.5">{plan.surahFokus}</p>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(plan)}
                          className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                          title="Edit target bulan"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDeleteId(isConfirmingDelete ? null : plan.id)
                          }
                          className="p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-neutral-800 transition-colors"
                          title="Hapus target bulan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isConfirmingDelete && (
                    <div className="p-2.5 rounded-xl bg-neutral-950 border border-red-500/40 flex items-center justify-between gap-2 text-xs">
                      <span className="text-neutral-300">Hapus rencana bulan ini?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePlan(plan.id);
                            setPendingDeleteId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg bg-neutral-800 text-neutral-300"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Numeric Metrics */}
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs">
                    <div>
                      <span className="text-neutral-400 block text-[11px]">Target vs Realisasi Bulan Ini</span>
                      <span className="font-mono tabular-nums font-bold text-white text-sm">
                        {plan.realisasiJuzBulanIni} / {plan.targetJuzBulanIni} Juz
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-400 block text-[11px]">Akumulasi Sampai Bulan Ini</span>
                      <span className="font-mono tabular-nums font-bold text-sky-300 text-sm">
                        {plan.realisasiKumulatifJuz} / {plan.targetKumulatifJuz} Juz
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Ketercapaian Bulanan</span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-400">
                        {pct}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct >= 100
                            ? 'bg-emerald-500'
                            : pct >= 50
                              ? 'bg-sky-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {plan.catatanStrategi}
                  </p>
                </div>

                {/* Quick interactive adjustment footer */}
                {canEdit && (
                  <div className="pt-3 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-neutral-400">Realisasi:</span>
                      <button
                        type="button"
                        onClick={() => handleAdjustRealization(plan, -0.5)}
                        disabled={plan.realisasiJuzBulanIni <= 0}
                        className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-mono tabular-nums disabled:opacity-40"
                      >
                        -0.5
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjustRealization(plan, 0.5)}
                        className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-300 font-mono tabular-nums"
                      >
                        +0.5 Juz
                      </button>
                    </div>

                    <select
                      value={plan.status}
                      onChange={(e) =>
                        handleStatusChange(plan, e.target.value as MonthlyJuzPlanStatus)
                      }
                      aria-label={`Status bulan ${plan.bulanLabel}`}
                      className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="Direncanakan">Direncanakan</option>
                      <option value="Sedang Berjalan">Sedang Berjalan</option>
                      <option value="Tercapai">Tercapai</option>
                      <option value="Tertunda">Tertunda</option>
                    </select>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Create / Edit Monthly Juz Plan */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-neutral-900 border border-neutral-800 p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="text-sm font-bold text-white">
                {editingPlan ? 'Edit Target Hafalan Bulanan' : 'Tambah Target Hafalan Juz Bulanan'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Bulan Target</label>
                  <input
                    type="month"
                    value={formBulan}
                    onChange={(e) => setFormBulan(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Status Rencana</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as MonthlyJuzPlanStatus)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Direncanakan">Direncanakan</option>
                    <option value="Sedang Berjalan">Sedang Berjalan</option>
                    <option value="Tercapai">Tercapai</option>
                    <option value="Tertunda">Tertunda</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Target Ziyadah Bulan Ini (Juz)</label>
                  <input
                    type="number"
                    min={0.25}
                    max={10}
                    step={0.25}
                    value={formTargetBulanIni}
                    onChange={(e) => setFormTargetBulanIni(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Realisasi Bulan Ini (Juz)</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.25}
                    value={formRealisasiBulanIni}
                    onChange={(e) => setFormRealisasiBulanIni(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Target Kumulatif Akhir Bulan (Juz)</label>
                  <input
                    type="number"
                    min={0.5}
                    max={30}
                    step={0.5}
                    value={formTargetKumulatif}
                    onChange={(e) => setFormTargetKumulatif(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Realisasi Kumulatif (Juz)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={formRealisasiKumulatif}
                    onChange={(e) => setFormRealisasiKumulatif(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-neutral-300 font-medium block">Surah / Juz Fokus</label>
                  <input
                    type="text"
                    placeholder="Contoh: An-Nur – Al-Furqan (Juz 18-19)"
                    value={formSurahFokus}
                    onChange={(e) => setFormSurahFokus(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Murajaah (Juz)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={formMurajaah}
                    onChange={(e) => setFormMurajaah(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-neutral-300 font-medium block">Strategi Halaqah & Catatan Musyrif</label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Setoran 1.5 halaman ba'da Subuh dan tasmi' sepekan sekali."
                  value={formCatatan}
                  onChange={(e) => setFormCatatan(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-neutral-950"
                >
                  Simpan Target Bulanan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
