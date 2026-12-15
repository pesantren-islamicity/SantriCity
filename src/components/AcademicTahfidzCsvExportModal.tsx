import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Users,
  X,
} from 'lucide-react';
import {
  NilaiMataPelajaran,
  SantriProfile,
  TahfidzEntry,
  UserRole,
} from '../types/pesantren';
import {
  buildAllSantriAcademicTahfidzCsvRows,
  buildSingleSantriAcademicTahfidzCsvRows,
  computeAcademicTahfidzSummary,
} from '../services/academicCsvExportService';
import { exportToCsv } from '../services/storageService';
import {
  exportAkademikRekapToPdf,
  exportAllSantriAkademikTahfidzToPdf,
  exportMutabaahTahfidzToPdf,
} from '../services/pdfExportService';

interface AcademicTahfidzCsvExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  santri: SantriProfile;
  nilaiList: NilaiMataPelajaran[];
  tahfidzList: TahfidzEntry[];
  allSantriList: SantriProfile[];
  allNilaiList: NilaiMataPelajaran[];
  allTahfidzList: TahfidzEntry[];
  currentRole: UserRole;
  initialFormat?: 'csv' | 'pdf';
  moduleContext?: 'akademik' | 'tahfidz';
  filterLabel?: string;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Pengasuh & Admin',
  ustaz: 'Ustaz / Musyrif',
  keuangan: 'Bendahara SPP',
  medis: 'Medis Poskestren',
  wali: 'Wali Santri',
  santri: 'Santri',
};

export const AcademicTahfidzCsvExportModal: React.FC<AcademicTahfidzCsvExportModalProps> = ({
  isOpen,
  onClose,
  santri,
  nilaiList,
  tahfidzList,
  allSantriList,
  allNilaiList,
  allTahfidzList,
  currentRole,
  initialFormat = 'csv',
  moduleContext = 'akademik',
  filterLabel,
}) => {
  const canExportAllSantri =
    (currentRole === 'admin' || currentRole === 'ustaz') && allSantriList.length > 0;

  const [exportFormat, setExportFormat] = useState<'csv' | 'pdf'>(initialFormat);
  const [scope, setScope] = useState<'single' | 'all'>('single');
  const [includeNilai, setIncludeNilai] = useState<boolean>(moduleContext !== 'tahfidz');
  const [includeTahfidz, setIncludeTahfidz] = useState<boolean>(true);
  const [exportStatusMsg, setExportStatusMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setExportFormat(initialFormat);
      setIncludeNilai(moduleContext !== 'tahfidz');
      setIncludeTahfidz(true);
      setExportStatusMsg('');
    }
  }, [isOpen, initialFormat, moduleContext]);

  useEffect(() => {
    if (!isOpen) {
      setExportStatusMsg('');
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!canExportAllSantri && scope === 'all') {
      setScope('single');
    }
  }, [canExportAllSantri, scope]);

  const effectiveScope: 'single' | 'all' = canExportAllSantri ? scope : 'single';

  const singleSummary = useMemo(
    () => computeAcademicTahfidzSummary(santri, nilaiList, tahfidzList),
    [santri, nilaiList, tahfidzList]
  );

  const singleRows = useMemo(
    () =>
      buildSingleSantriAcademicTahfidzCsvRows(santri, nilaiList, tahfidzList, {
        includeNilai,
        includeTahfidz,
      }),
    [santri, nilaiList, tahfidzList, includeNilai, includeTahfidz]
  );

  const allSantriRows = useMemo(
    () =>
      buildAllSantriAcademicTahfidzCsvRows(
        allSantriList.length > 0 ? allSantriList : [santri],
        allNilaiList,
        allTahfidzList
      ),
    [allSantriList, allNilaiList, allTahfidzList, santri]
  );

  const allSantriCohortStats = useMemo(() => {
    const list = allSantriList.length > 0 ? allSantriList : [santri];
    const summaries = list.map((s) =>
      computeAcademicTahfidzSummary(
        s,
        allNilaiList.filter((n) => n.santriId === s.id),
        allTahfidzList.filter((t) => t.santriId === s.id)
      )
    );
    const activeAcademic = summaries.filter((item) => item.totalMapel > 0);
    const avgCohortNilai = activeAcademic.length
      ? (
          activeAcademic.reduce((acc, item) => acc + item.avgNilai, 0) /
          activeAcademic.length
        ).toFixed(1)
      : '0.0';
    const avgCohortJuz = summaries.length
      ? (
          summaries.reduce((acc, item) => acc + item.capaianJuz, 0) / summaries.length
        ).toFixed(1)
      : '0.0';
    return {
      totalSantri: list.length,
      avgCohortNilai,
      avgCohortJuz,
    };
  }, [allSantriList, allNilaiList, allTahfidzList, santri]);

  if (!isOpen) return null;

  const activeRows = effectiveScope === 'single' ? singleRows : allSantriRows;
  const roleLabel = ROLE_LABELS[currentRole] || currentRole;

  const handleToggleNilai = (checked: boolean) => {
    if (!checked && !includeTahfidz) return;
    setIncludeNilai(checked);
    setExportStatusMsg('');
  };

  const handleToggleTahfidz = (checked: boolean) => {
    if (!checked && !includeNilai) return;
    setIncludeTahfidz(checked);
    setExportStatusMsg('');
  };

  const handleDownload = () => {
    if (exportFormat === 'pdf') {
      if (effectiveScope === 'all') {
        const list = allSantriList.length > 0 ? allSantriList : [santri];
        const filename = exportAllSantriAkademikTahfidzToPdf({
          santriList: list,
          allNilaiList,
          allTahfidzList,
          exportedByRole: roleLabel,
        });
        setExportStatusMsg(`Dokumen PDF rekapitulasi ${list.length} santri berhasil diunduh (${filename}).`);
        return;
      }

      if (includeTahfidz && !includeNilai) {
        const filename = exportMutabaahTahfidzToPdf({
          santri,
          tahfidzList,
          filterLabel: filterLabel || 'Semua Riwayat Setoran Mutabaah',
          exportedByRole: roleLabel,
        });
        setExportStatusMsg(`Laporan Mutabaah Tahfidz PDF berhasil diunduh (${filename}).`);
        return;
      }

      const filename = exportAkademikRekapToPdf({
        santri,
        nilaiList,
        tahfidzList,
        includeNilai,
        includeTahfidz,
        exportedByRole: roleLabel,
      });
      setExportStatusMsg(`Dokumen PDF rekapitulasi akademik & tahfidz berhasil diunduh (${filename}).`);
      return;
    }

    if (effectiveScope === 'single') {
      const filename =
        includeTahfidz && !includeNilai
          ? `mutabaah_tahfidz_${santri.nis}`
          : `rekap_nilai_tahfidz_${santri.nis}`;
      exportToCsv(filename, singleRows);
      setExportStatusMsg(
        `Berhasil mengunduh ${singleRows.length} baris rekapitulasi ke CSV untuk ${santri.nama}.`
      );
    } else {
      exportToCsv('rekap_nilai_tahfidz_semua_santri', allSantriRows);
      setExportStatusMsg(
        `Berhasil mengunduh rekapitulasi ${allSantriRows.length} santri (nilai akademik & capaian tahfidz) ke CSV.`
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-academic-tahfidz-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-neutral-900 border border-neutral-800 p-5 sm:p-6 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-neutral-800">
          <div className="space-y-1">
            <h3
              id="export-academic-tahfidz-title"
              className="text-base font-bold text-white flex items-center gap-2"
            >
              {exportFormat === 'pdf' ? (
                <FileText className="w-4 h-4 text-emerald-400" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              )}
              <span>
                {moduleContext === 'tahfidz'
                  ? 'Ekspor Laporan Mutabaah Tahfidz & Nilai'
                  : 'Ekspor Rekapitulasi Nilai & Capaian Tahfidz'}
              </span>
            </h3>
            <p className="text-xs text-neutral-400">
              {exportFormat === 'pdf'
                ? "Cetak dokumen resmi A4 ber-kop Pondok Pesantren SantriCity lengkap dengan tabel nilai, riwayat setoran Al-Qur'an, dan kolom pengesahan."
                : "Gabungkan rekapitulasi nilai akademik mata pelajaran dan progres setoran tahfidz Al-Qur'an dalam berkas CSV siap olah untuk Excel & Google Sheets."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal ekspor"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Selector */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-neutral-950 border border-neutral-800 text-xs">
          <button
            type="button"
            onClick={() => {
              setExportFormat('pdf');
              setExportStatusMsg('');
            }}
            className={`py-2 px-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              exportFormat === 'pdf'
                ? 'bg-emerald-500 text-neutral-950'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Dokumen Resmi PDF (.PDF)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExportFormat('csv');
              setExportStatusMsg('');
            }}
            className={`py-2 px-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              exportFormat === 'csv'
                ? 'bg-emerald-500 text-neutral-950'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Spreadsheet Data (.CSV)</span>
          </button>
        </div>

        {/* Scope Selector (Staff only) */}
        {canExportAllSantri && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setScope('single');
                setExportStatusMsg('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                effectiveScope === 'single'
                  ? 'bg-emerald-950/40 border-emerald-500/60 text-white'
                  : 'bg-neutral-950/60 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <GraduationCap className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  Santri Aktif: {santri.nama}
                </div>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Rincian nilai mapel, ringkasan IPK, capaian juz, dan mutabaah setoran tahfidz.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setScope('all');
                setExportStatusMsg('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                effectiveScope === 'all'
                  ? 'bg-emerald-950/40 border-emerald-500/60 text-white'
                  : 'bg-neutral-950/60 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Users className="w-4 h-4 text-teal-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  Semua Santri ({allSantriCohortStats.totalSantri} Santri)
                </div>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Rekapitulasi lintas santri: rerata IPK, ketuntasan KKM, capaian juz, Ziyadah, Murajaah, &amp; tajwid.
                </p>
              </div>
            </button>
          </div>
        )}

        {/* Summary KPI Strip */}
        {effectiveScope === 'single' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-neutral-950/80 border border-neutral-800 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span>Ringkasan Nilai Akademik</span>
                <GraduationCap className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono-numbers text-white">
                  {singleSummary.avgNilaiFormatted}
                </span>
                <span className="text-xs text-emerald-400 font-semibold">
                  Predikat {singleSummary.predikatUmum}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                {singleSummary.totalMapel} mata pelajaran · Tuntas KKM: {singleSummary.kkmPercentage}%
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-neutral-950/80 border border-neutral-800 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span>Ringkasan Capaian Tahfidz</span>
                <BookOpen className="w-3.5 h-3.5 text-teal-400" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono-numbers text-teal-300">
                  {singleSummary.capaianJuz} / {singleSummary.targetJuz} Juz
                </span>
                <span className="text-xs text-neutral-300 font-mono-numbers">
                  ({singleSummary.tahfidzPercent}%)
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                {singleSummary.totalSetoran}x setoran · Rerata Tajwid: {singleSummary.avgTajwid ?? '-'}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800">
              <div className="text-[11px] text-neutral-400">Total Santri Terevaluasi</div>
              <div className="text-lg font-bold font-mono-numbers text-white mt-0.5">
                {allSantriCohortStats.totalSantri} Santri
              </div>
            </div>
            <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800">
              <div className="text-[11px] text-neutral-400">Rerata IPK Akademik</div>
              <div className="text-lg font-bold font-mono-numbers text-emerald-400 mt-0.5">
                {allSantriCohortStats.avgCohortNilai}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800">
              <div className="text-[11px] text-neutral-400">Rerata Capaian Hafalan</div>
              <div className="text-lg font-bold font-mono-numbers text-teal-300 mt-0.5">
                {allSantriCohortStats.avgCohortJuz} Juz
              </div>
            </div>
          </div>
        )}

        {/* Section Checkboxes for Single Santri */}
        {effectiveScope === 'single' && (
          <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-neutral-950/60 border border-neutral-800 text-xs">
            <span className="text-neutral-400 font-medium">Bagian Dokumen:</span>
            <label className="inline-flex items-center gap-2 text-neutral-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeNilai}
                onChange={(e) => handleToggleNilai(e.target.checked)}
                className="rounded border-neutral-700 bg-neutral-900 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Rekapitulasi Nilai Mapel ({nilaiList.length})</span>
            </label>
            <label className="inline-flex items-center gap-2 text-neutral-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTahfidz}
                onChange={(e) => handleToggleTahfidz(e.target.checked)}
                className="rounded border-neutral-700 bg-neutral-900 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Laporan Mutabaah Tahfidz ({tahfidzList.length})</span>
            </label>
          </div>
        )}

        {/* Preview Table */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 overflow-hidden">
          <div className="px-4 py-2.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-neutral-300">
              Pratinjau Isi Laporan ({activeRows.length} baris data)
            </span>
            <span className="text-neutral-500 font-mono">
              {exportFormat === 'pdf'
                ? effectiveScope === 'all'
                  ? 'A4 Landscape PDF'
                  : 'A4 Portrait PDF · Kop Resmi'
                : 'UTF-8 CSV'}
            </span>
          </div>

          <div className="overflow-x-auto max-h-56 overflow-y-auto">
            {effectiveScope === 'single' ? (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-900/90 text-neutral-400 border-b border-neutral-800 sticky top-0 text-[11px]">
                  <tr>
                    <th className="py-2 px-3 font-medium">Bagian Rekap</th>
                    <th className="py-2 px-3 font-medium">Kode / Tgl</th>
                    <th className="py-2 px-3 font-medium">Mapel / Surah</th>
                    <th className="py-2 px-3 font-medium">Akhir / Target</th>
                    <th className="py-2 px-3 font-medium">Predikat / Kelancaran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/70">
                  {singleRows.slice(0, 8).map((row, idx) => (
                    <tr key={idx} className="hover:bg-neutral-900/40">
                      <td className="py-2 px-3 text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                        {String(row.BagianRekap)}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-neutral-400 whitespace-nowrap">
                        {String(row.KodeAtauTanggal)}
                      </td>
                      <td className="py-2 px-3 text-neutral-200 max-w-xs truncate">
                        {String(row.MataPelajaranAtauSurah)}
                      </td>
                      <td className="py-2 px-3 font-mono-numbers text-neutral-200 whitespace-nowrap">
                        {String(row.NilaiAkhir_Atau_PersenTarget)}
                      </td>
                      <td className="py-2 px-3 text-neutral-300 whitespace-nowrap">
                        {String(row.Predikat_Atau_Kelancaran)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-900/90 text-neutral-400 border-b border-neutral-800 sticky top-0 text-[11px]">
                  <tr>
                    <th className="py-2 px-3 font-medium">NIS &amp; Santri</th>
                    <th className="py-2 px-3 font-medium">Kelas</th>
                    <th className="py-2 px-3 font-medium text-right">Rerata Nilai</th>
                    <th className="py-2 px-3 font-medium text-right">Capaian Juz</th>
                    <th className="py-2 px-3 font-medium text-right">Setoran</th>
                    <th className="py-2 px-3 font-medium text-right">Tajwid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/70">
                  {allSantriRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-neutral-900/40">
                      <td className="py-2 px-3">
                        <div className="font-semibold text-white">{String(row.NamaSantri)}</div>
                        <div className="text-[10px] font-mono text-neutral-400">{String(row.NIS)}</div>
                      </td>
                      <td className="py-2 px-3 text-neutral-300">{String(row.Kelas)}</td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-emerald-400 font-semibold">
                        {String(row.RataRataNilaiAkhir)} ({String(row.PredikatAkademik)})
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-teal-300">
                        {String(row.CapaianJuz)} / {String(row.TargetJuz)} ({String(row.PersentaseTargetTahfidz)})
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-neutral-200">
                        {String(row.TotalSetoranTahfidz)}x
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-neutral-300">
                        {String(row.RataRataSkorTajwid)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {exportStatusMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-700/60 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{exportStatusMsg}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-neutral-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={activeRows.length === 0}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-neutral-950 shadow-md shadow-emerald-950/40 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {exportFormat === 'pdf'
                ? 'Unduh Dokumen Resmi (.PDF)'
                : 'Unduh Rekap Nilai & Tahfidz (.CSV)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
