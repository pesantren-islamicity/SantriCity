import React, { useEffect, useMemo, useState } from 'react';
import {
  NilaiMataPelajaran,
  SantriProfile,
  SubjectGradeTarget,
  SubjectGradeTargetPredikat,
  UserRole,
} from '../types/pesantren';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BookMarked,
  Check,
  Edit3,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { exportToCsv } from '../services/storageService';

interface SubjectGradeTargetsPanelProps {
  santri: SantriProfile;
  targets: SubjectGradeTarget[];
  nilaiList: NilaiMataPelajaran[];
  currentRole: UserRole;
  onAddTarget: (target: Omit<SubjectGradeTarget, 'id'>) => void;
  onUpdateTarget: (target: SubjectGradeTarget) => void;
  onDeleteTarget: (targetId: string) => void;
  onSyncFromNilai: (santriId: string, syncedTargets: SubjectGradeTarget[]) => void;
}

export function derivePredikatFromScore(score: number): SubjectGradeTargetPredikat {
  if (score >= 90) return 'A';
  if (score >= 83) return 'B+';
  return 'B';
}

export type GradeTargetGapStatus = 'Tercapai' | 'Mendekati Target' | 'Perlu Akselerasi';

export function getGradeTargetStatus(current: number, target: number): GradeTargetGapStatus {
  const gap = target - current;
  if (gap <= 0) return 'Tercapai';
  if (gap <= 3) return 'Mendekati Target';
  return 'Perlu Akselerasi';
}

export const SubjectGradeTargetsPanel: React.FC<SubjectGradeTargetsPanelProps> = ({
  santri,
  targets,
  nilaiList,
  currentRole,
  onAddTarget,
  onUpdateTarget,
  onDeleteTarget,
  onSyncFromNilai,
}) => {
  const canEdit =
    currentRole === 'santri' ||
    currentRole === 'ustaz' ||
    currentRole === 'admin' ||
    currentRole === 'wali';

  const [categoryFilter, setCategoryFilter] = useState<'all' | 'Agama' | 'Umum' | 'Bahasa'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingTarget, setEditingTarget] = useState<SubjectGradeTarget | null>(null);
  const [selectedNilaiId, setSelectedNilaiId] = useState<string>('custom');
  const [formKodeMapel, setFormKodeMapel] = useState<string>('');
  const [formMapel, setFormMapel] = useState<string>('');
  const [formKategori, setFormKategori] = useState<'Agama' | 'Umum' | 'Bahasa'>('Agama');
  const [formNilaiSaatIni, setFormNilaiSaatIni] = useState<string>('85');
  const [formTargetNilai, setFormTargetNilai] = useState<number>(92);
  const [formPredikat, setFormPredikat] = useState<SubjectGradeTargetPredikat>('A');
  const [formTenggat, setFormTenggat] = useState<string>('Semester Genap 2026/2027');
  const [formStrategi, setFormStrategi] = useState<string>('');

  useEffect(() => {
    setPendingDeleteId(null);
  }, [santri.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isModalOpen) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  // Enrich each target with live grade from nilaiList when available
  const enrichedTargets = useMemo(() => {
    return targets.map((target) => {
      const matched = nilaiList.find(
        (n) =>
          n.kode.toLowerCase() === target.kodeMapel.toLowerCase() ||
          n.mapel.toLowerCase() === target.mapel.toLowerCase()
      );
      const liveScore = matched ? matched.akhir : target.nilaiSaatIni;
      const gap = Number((target.targetNilai - liveScore).toFixed(1));
      const status = getGradeTargetStatus(liveScore, target.targetNilai);
      return {
        ...target,
        liveScore,
        livePredikat: matched?.predikat,
        guru: matched?.guru,
        gap,
        status,
      };
    });
  }, [targets, nilaiList]);

  const filteredTargets = useMemo(() => {
    return enrichedTargets.filter((item) => {
      const matchCat = categoryFilter === 'all' || item.kategori === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.mapel.toLowerCase().includes(q) ||
        item.kodeMapel.toLowerCase().includes(q) ||
        item.strategiBelajar.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [enrichedTargets, categoryFilter, searchQuery]);

  // KPIs
  const totalTargeted = enrichedTargets.length;
  const achievedCount = enrichedTargets.filter((t) => t.status === 'Tercapai').length;
  const avgCurrent =
    totalTargeted > 0
      ? Number(
          (
            enrichedTargets.reduce((sum, t) => sum + t.liveScore, 0) / totalTargeted
          ).toFixed(1)
        )
      : 0;
  const avgTarget =
    totalTargeted > 0
      ? Number(
          (
            enrichedTargets.reduce((sum, t) => sum + t.targetNilai, 0) / totalTargeted
          ).toFixed(1)
        )
      : 0;
  const avgGap = Number((avgTarget - avgCurrent).toFixed(1));

  // Subjects in nilaiList that do not yet have a target
  const unmappedSubjectsCount = useMemo(() => {
    return nilaiList.filter(
      (n) =>
        !targets.some(
          (t) =>
            t.kodeMapel.toLowerCase() === n.kode.toLowerCase() ||
            t.mapel.toLowerCase() === n.mapel.toLowerCase()
        )
    ).length;
  }, [nilaiList, targets]);

  const chartData = useMemo(
    () =>
      filteredTargets.map((item) => ({
        kode: item.kodeMapel || item.mapel.slice(0, 8),
        mapel: item.mapel,
        nilaiSaatIni: item.liveScore,
        targetNilai: item.targetNilai,
      })),
    [filteredTargets]
  );

  const handleSyncAllFromNilai = () => {
    const today = new Date().toISOString().slice(0, 10);
    const updatedExisting: SubjectGradeTarget[] = targets.map((t) => {
      const matched = nilaiList.find(
        (n) =>
          n.kode.toLowerCase() === t.kodeMapel.toLowerCase() ||
          n.mapel.toLowerCase() === t.mapel.toLowerCase()
      );
      if (!matched) return t;
      return {
        ...t,
        nilaiSaatIni: matched.akhir,
        diperbaruiPada: today,
      };
    });

    const missingSubjects = nilaiList.filter(
      (n) =>
        !targets.some(
          (t) =>
            t.kodeMapel.toLowerCase() === n.kode.toLowerCase() ||
            t.mapel.toLowerCase() === n.mapel.toLowerCase()
        )
    );

    const addedTargets: SubjectGradeTarget[] = missingSubjects.map((n, idx) => {
      const suggestedTarget = Math.min(98, Math.max(90, Math.ceil(n.akhir + 3)));
      return {
        id: `sgt-${santri.id}-${n.kode}-${Date.now()}-${idx}`,
        santriId: santri.id,
        kodeMapel: n.kode,
        mapel: n.mapel,
        kategori: n.kategori,
        nilaiSaatIni: n.akhir,
        targetNilai: suggestedTarget,
        predikatTarget: derivePredikatFromScore(suggestedTarget),
        tenggatSemester: 'Semester Genap 2026/2027',
        strategiBelajar:
          n.catatan ||
          `Tingkatkan latihan terstruktur dan konsultasi bersama ${n.guru} (${n.waktuBelajarEfektif || 'sesuai jadwal'}).`,
        diperbaruiPada: today,
      };
    });

    onSyncFromNilai(santri.id, [...updatedExisting, ...addedTargets]);
    setFeedbackNotice(
      addedTargets.length > 0
        ? `Nilai rapor disinkronkan dan ${addedTargets.length} mata pelajaran baru ditambahkan ke rencana target.`
        : 'Seluruh baseline nilai saat ini berhasil disinkronkan dengan data rapor terbaru.'
    );
  };

  const handleOpenCreateModal = () => {
    const firstUnmapped = nilaiList.find(
      (n) =>
        !targets.some(
          (t) =>
            t.kodeMapel.toLowerCase() === n.kode.toLowerCase() ||
            t.mapel.toLowerCase() === n.mapel.toLowerCase()
        )
    );

    setEditingTarget(null);
    if (firstUnmapped) {
      const suggested = Math.min(98, Math.max(90, Math.ceil(firstUnmapped.akhir + 3)));
      setSelectedNilaiId(firstUnmapped.id);
      setFormKodeMapel(firstUnmapped.kode);
      setFormMapel(firstUnmapped.mapel);
      setFormKategori(firstUnmapped.kategori);
      setFormNilaiSaatIni(String(firstUnmapped.akhir));
      setFormTargetNilai(suggested);
      setFormPredikat(derivePredikatFromScore(suggested));
      setFormStrategi('');
    } else {
      setSelectedNilaiId('custom');
      setFormKodeMapel('');
      setFormMapel('');
      setFormKategori('Agama');
      setFormNilaiSaatIni('85');
      setFormTargetNilai(92);
      setFormPredikat('A');
      setFormStrategi('');
    }
    setFormTenggat('Semester Genap 2026/2027');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (target: SubjectGradeTarget & { liveScore: number }) => {
    setEditingTarget(target);
    setSelectedNilaiId('custom');
    setFormKodeMapel(target.kodeMapel);
    setFormMapel(target.mapel);
    setFormKategori(target.kategori);
    setFormNilaiSaatIni(String(target.liveScore));
    setFormTargetNilai(target.targetNilai);
    setFormPredikat(target.predikatTarget);
    setFormTenggat(target.tenggatSemester);
    setFormStrategi(target.strategiBelajar);
    setIsModalOpen(true);
  };

  const handleSelectNilaiPreset = (nilaiId: string) => {
    setSelectedNilaiId(nilaiId);
    if (nilaiId === 'custom') return;
    const found = nilaiList.find((n) => n.id === nilaiId);
    if (!found) return;
    const suggested = Math.min(98, Math.max(90, Math.ceil(found.akhir + 3)));
    setFormKodeMapel(found.kode);
    setFormMapel(found.mapel);
    setFormKategori(found.kategori);
    setFormNilaiSaatIni(String(found.akhir));
    setFormTargetNilai(suggested);
    setFormPredikat(derivePredikatFromScore(suggested));
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    const nilaiSaatIni = Math.min(100, Math.max(0, Number(formNilaiSaatIni) || 0));
    const clampedTarget = Math.min(100, Math.max(70, Number(formTargetNilai) || 90));

    const payload: Omit<SubjectGradeTarget, 'id'> = {
      santriId: santri.id,
      kodeMapel: formKodeMapel.trim().toUpperCase() || 'MP-00',
      mapel: formMapel.trim(),
      kategori: formKategori,
      nilaiSaatIni,
      targetNilai: clampedTarget,
      predikatTarget: formPredikat,
      tenggatSemester: formTenggat,
      strategiBelajar:
        formStrategi.trim() ||
        'Belajar mandiri terjadwal, ringkas materi utama, dan evaluasi latihan soal bersama guru.',
      diperbaruiPada: today,
    };

    if (editingTarget) {
      onUpdateTarget({ ...payload, id: editingTarget.id });
      setFeedbackNotice(`Target nilai ${payload.mapel} berhasil diperbarui.`);
    } else {
      onAddTarget(payload);
      setFeedbackNotice(`Target nilai untuk ${payload.mapel} berhasil ditetapkan.`);
    }
    setIsModalOpen(false);
  };

  const handleQuickAdjustTarget = (
    target: SubjectGradeTarget & { liveScore: number },
    nextValue: number
  ) => {
    const clamped = Math.min(100, Math.max(70, Number(nextValue.toFixed(1))));
    onUpdateTarget({
      id: target.id,
      santriId: target.santriId,
      kodeMapel: target.kodeMapel,
      mapel: target.mapel,
      kategori: target.kategori,
      nilaiSaatIni: target.liveScore,
      targetNilai: clamped,
      predikatTarget: derivePredikatFromScore(clamped),
      tenggatSemester: target.tenggatSemester,
      strategiBelajar: target.strategiBelajar,
      diperbaruiPada: new Date().toISOString().slice(0, 10),
    });
  };

  const handleExportGradesCsv = () => {
    const rows = enrichedTargets.map((t) => ({
      KodeMapel: t.kodeMapel,
      MataPelajaran: t.mapel,
      Kategori: t.kategori,
      NilaiSaatIni: t.liveScore,
      TargetNilai: t.targetNilai,
      PredikatTarget: t.predikatTarget,
      SelisihPoin: t.gap > 0 ? `+${t.gap}` : String(t.gap),
      Status: t.status,
      TenggatSemester: t.tenggatSemester,
      StrategiBelajar: t.strategiBelajar,
    }));
    exportToCsv(`target_nilai_mapel_${santri.nis}`, rows);
    setFeedbackNotice(`Berkas CSV target nilai mata pelajaran untuk ${santri.nama} siap diunduh.`);
  };

  const getStatusTextClass = (status: GradeTargetGapStatus): string => {
    if (status === 'Tercapai') return 'text-emerald-400';
    if (status === 'Mendekati Target') return 'text-sky-400';
    return 'text-amber-400';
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Mapel Ditargetkan</span>
            <BookMarked className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {totalTargeted} <span className="text-sm text-neutral-400">Mapel</span>
          </div>
          <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
            {unmappedSubjectsCount > 0
              ? `${unmappedSubjectsCount} mapel rapor belum ditargetkan`
              : 'Seluruh mapel rapor terpetakan'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Target Terpenuhi</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-300">
            {achievedCount} <span className="text-sm text-neutral-400">/ {totalTargeted}</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Nilai akhir ≥ ambang target santri
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Rerata Saat Ini → Target</span>
            <TrendingUp className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-sky-300">
            {avgCurrent} <span className="text-neutral-500 text-base">→</span> {avgTarget}
          </div>
          <p className="text-[11px] text-neutral-400">
            Predikat sasaran rata-rata: {derivePredikatFromScore(avgTarget)}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Celah Kenaikan Rata-Rata</span>
            <TrendingUp className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-300">
            {avgGap > 0 ? `+${avgGap}` : avgGap === 0 ? '0.0' : `+${Math.abs(avgGap)} Surplus`}
          </div>
          <p className="text-[11px] text-neutral-400">
            {avgGap > 0 ? 'Poin kenaikan rata-rata yang dibutuhkan' : 'Melampaui rata-rata target'}
          </p>
        </div>
      </div>

      {/* Comparison Bar Chart */}
      <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              Perbandingan Nilai Aktual vs Target Mata Pelajaran
            </h3>
            <p className="text-[11px] text-neutral-400">
              Memvisualisasikan selisih nilai rapor saat ini dengan sasaran yang direncanakan per mata pelajaran.
            </p>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-xl">
            Tidak ada mata pelajaran pada filter saat ini.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                <XAxis
                  dataKey="kode"
                  tick={{ fill: '#a3a3a3', fontSize: 11 }}
                  axisLine={{ stroke: '#404040' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[60, 100]}
                  tick={{ fill: '#a3a3a3', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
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
                    `${value ?? 0}`,
                    String(name ?? ''),
                  ]}
                  labelFormatter={(_, payload) =>
                    payload && payload[0] ? payload[0].payload.mapel : ''
                  }
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Bar
                  dataKey="nilaiSaatIni"
                  name="Nilai Saat Ini"
                  fill="#38bdf8"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={30}
                />
                <Bar
                  dataKey="targetNilai"
                  name="Target Nilai"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={30}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-xl overflow-x-auto self-start">
          {(['all', 'Agama', 'Umum', 'Bahasa'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                categoryFilter === cat
                  ? 'bg-neutral-800 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {cat === 'all' ? 'Semua Rumpun' : cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-52">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari mata pelajaran..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="button"
            onClick={handleExportGradesCsv}
            disabled={enrichedTargets.length === 0}
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ekspor CSV Nilai</span>
          </button>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={handleSyncAllFromNilai}
                disabled={nilaiList.length === 0}
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-sky-300 border border-neutral-700 transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sinkronkan Rapor</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-neutral-950 transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Target Mapel</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Subject Grade Target Cards */}
      {filteredTargets.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
          <BookMarked className="w-9 h-9 text-neutral-600 mx-auto" />
          <h4 className="text-sm font-bold text-neutral-200">
            Belum Ada Target Nilai Mata Pelajaran
          </h4>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            Tetapkan target angka dan predikat untuk mata pelajaran agama, sains, maupun bahasa agar strategi belajar santri lebih terarah.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTargets.map((item) => {
            const isConfirmingDelete = pendingDeleteId === item.id;
            const progressRatio = Math.min(
              100,
              Math.max(0, Math.round((item.liveScore / item.targetNilai) * 100))
            );

            return (
              <div
                key={item.id}
                className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Top metadata (unboxed text separators) */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-neutral-400 flex-wrap">
                        <span className="font-mono text-neutral-300">{item.kodeMapel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.kategori}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${getStatusTextClass(item.status)}`}>
                          {item.status}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-white mt-1">{item.mapel}</h4>
                      <p className="text-[11px] text-neutral-400 mt-0.5">
                        {item.tenggatSemester}
                        {item.guru ? ` · Pengampu: ${item.guru}` : ''}
                      </p>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                          title="Edit target nilai"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDeleteId(isConfirmingDelete ? null : item.id)
                          }
                          className="p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-neutral-800 transition-colors"
                          title="Hapus target nilai"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isConfirmingDelete && (
                    <div className="p-2.5 rounded-xl bg-neutral-950 border border-red-500/40 flex items-center justify-between gap-2 text-xs">
                      <span className="text-neutral-300">Hapus target mapel ini?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTarget(item.id);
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

                  {/* Score Comparison Grid */}
                  <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs">
                    <div>
                      <span className="text-neutral-400 block text-[11px]">Nilai Saat Ini</span>
                      <span className="font-mono tabular-nums font-bold text-sky-300 text-base">
                        {item.liveScore.toFixed(1)}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-400 block text-[11px]">Target Nilai</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-400 text-base">
                        {item.targetNilai} ({item.predikatTarget})
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-400 block text-[11px]">Selisih</span>
                      <span
                        className={`font-mono tabular-nums font-bold text-base ${
                          item.gap <= 0 ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {item.gap <= 0 ? `+${Math.abs(item.gap).toFixed(1)}` : `-${item.gap.toFixed(1)}`}
                      </span>
                    </div>
                  </div>

                  {/* Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span>Kesiapan Menuju Target</span>
                      <span className="font-mono tabular-nums text-neutral-200">{progressRatio}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.status === 'Tercapai'
                            ? 'bg-emerald-500'
                            : item.status === 'Mendekati Target'
                              ? 'bg-sky-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${progressRatio}%` }}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {item.strategiBelajar}
                  </p>
                </div>

                {/* Inline Target Tuner */}
                {canEdit && (
                  <div className="pt-3 border-t border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Sesuaikan Target Nilai</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickAdjustTarget(item, item.targetNilai - 1)}
                          disabled={item.targetNilai <= 70}
                          className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-mono tabular-nums disabled:opacity-40"
                        >
                          -1
                        </button>
                        <span className="font-mono tabular-nums text-white font-semibold w-10 text-center">
                          {item.targetNilai}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickAdjustTarget(item, item.targetNilai + 1)}
                          disabled={item.targetNilai >= 100}
                          className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-300 font-mono tabular-nums disabled:opacity-40"
                        >
                          +1
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={70}
                      max={100}
                      step={0.5}
                      value={item.targetNilai}
                      onChange={(e) => handleQuickAdjustTarget(item, Number(e.target.value))}
                      aria-label={`Target nilai untuk ${item.mapel}`}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Target Nilai Mapel */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-neutral-900 border border-neutral-800 p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="text-sm font-bold text-white">
                {editingTarget ? 'Edit Target Nilai Mata Pelajaran' : 'Tambah Target Nilai Mata Pelajaran'}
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
              {!editingTarget && nilaiList.length > 0 && (
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">
                    Ambil dari Data Rapor Santri (Opsional)
                  </label>
                  <select
                    value={selectedNilaiId}
                    onChange={(e) => handleSelectNilaiPreset(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="custom">Input Mata Pelajaran Manual</option>
                    {nilaiList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.kode} — {n.mapel} (Saat ini: {n.akhir})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Kode Mapel</label>
                  <input
                    type="text"
                    placeholder="AR-01"
                    value={formKodeMapel}
                    onChange={(e) => setFormKodeMapel(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-neutral-300 font-medium block">Nama Mata Pelajaran</label>
                  <input
                    type="text"
                    placeholder="Contoh: Nahwu & Sharaf"
                    value={formMapel}
                    onChange={(e) => setFormMapel(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Rumpun / Kategori</label>
                  <select
                    value={formKategori}
                    onChange={(e) =>
                      setFormKategori(e.target.value as 'Agama' | 'Umum' | 'Bahasa')
                    }
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Agama">Agama</option>
                    <option value="Umum">Umum</option>
                    <option value="Bahasa">Bahasa</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Nilai Saat Ini</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={formNilaiSaatIni}
                    onChange={(e) => setFormNilaiSaatIni(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Predikat Sasaran</label>
                  <select
                    value={formPredikat}
                    onChange={(e) =>
                      setFormPredikat(e.target.value as SubjectGradeTargetPredikat)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="A">A (Mumtaz ≥ 90)</option>
                    <option value="B+">B+ (Jayyid Jiddan ≥ 83)</option>
                    <option value="B">B (Jayyid ≥ 75)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                <div className="flex items-center justify-between">
                  <label className="text-neutral-300 font-medium">Target Angka Rapor (70 - 100)</label>
                  <span className="font-mono tabular-nums text-emerald-400 font-bold text-sm">
                    {formTargetNilai}
                  </span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={100}
                  step={0.5}
                  value={formTargetNilai}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setFormTargetNilai(nextVal);
                    setFormPredikat(derivePredikatFromScore(nextVal));
                  }}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-neutral-300 font-medium block">Tenggat Evaluasi</label>
                <select
                  value={formTenggat}
                  onChange={(e) => setFormTenggat(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="Semester Ganjil 2026/2027">Semester Ganjil 2026/2027</option>
                  <option value="Semester Genap 2026/2027">Semester Genap 2026/2027</option>
                  <option value="Ujian Akhir Tahun 2027">Ujian Akhir Tahun 2027</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-neutral-300 font-medium block">Strategi Belajar & Langkah Konkret</label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Tambah latihan soal olimpiade dan murojaah kaidah 20 menit setiap malam."
                  value={formStrategi}
                  onChange={(e) => setFormStrategi(e.target.value)}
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
                  Simpan Target Nilai
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
