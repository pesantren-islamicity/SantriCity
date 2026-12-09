import {
  NilaiMataPelajaran,
  SantriProfile,
  TahfidzEntry,
} from '../types/pesantren';

export interface AcademicTahfidzSummaryMetrics {
  avgNilai: number;
  avgNilaiFormatted: string;
  predikatUmum: 'A' | 'B+' | 'B' | 'C' | '-';
  totalMapel: number;
  tuntasKkmCount: number;
  kkmPercentage: number;
  highestSubject: string;
  highestScore: number | null;
  capaianJuz: number;
  targetJuz: number;
  tahfidzPercent: number;
  totalSetoran: number;
  ziyadahCount: number;
  murajaahCount: number;
  tasmiCount: number;
  avgTajwid: number | null;
  latestSurahLabel: string;
  latestKelancaran: string;
}

export function getPredikatFromScore(score: number): 'A' | 'B+' | 'B' | 'C' {
  if (score >= 90) return 'A';
  if (score >= 85) return 'B+';
  if (score >= 75) return 'B';
  return 'C';
}

export function computeAcademicTahfidzSummary(
  santri: SantriProfile,
  nilaiList: NilaiMataPelajaran[],
  tahfidzList: TahfidzEntry[]
): AcademicTahfidzSummaryMetrics {
  const totalMapel = nilaiList.length;
  const avgNilai =
    totalMapel > 0
      ? Number(
          (nilaiList.reduce((acc, item) => acc + item.akhir, 0) / totalMapel).toFixed(1)
        )
      : 0;
  const avgNilaiFormatted = totalMapel > 0 ? avgNilai.toFixed(1) : '0.0';
  const predikatUmum = totalMapel > 0 ? getPredikatFromScore(avgNilai) : '-';
  const tuntasKkmCount = nilaiList.filter((item) => item.akhir >= 75).length;
  const kkmPercentage =
    totalMapel > 0 ? Math.round((tuntasKkmCount / totalMapel) * 100) : 0;

  const sortedByScore = [...nilaiList].sort((a, b) => b.akhir - a.akhir);
  const topNilai = sortedByScore[0];
  const highestSubject = topNilai ? `${topNilai.mapel} (${topNilai.akhir})` : '-';
  const highestScore = topNilai ? topNilai.akhir : null;

  const targetJuz = Math.max(1, santri.targetJuz || 30);
  const capaianJuz = Number(santri.capaianJuz || 0);
  const tahfidzPercent = Math.min(100, Math.round((capaianJuz / targetJuz) * 100));

  const totalSetoran = tahfidzList.length;
  const ziyadahCount = tahfidzList.filter((t) => t.tipe === 'Ziyadah').length;
  const murajaahCount = tahfidzList.filter((t) => t.tipe === 'Murajaah').length;
  const tasmiCount = tahfidzList.filter((t) => t.tipe === "Tasmi'").length;

  const scoredTajwid = tahfidzList.filter((t) => typeof t.tajwid === 'number' && t.tajwid > 0);
  const avgTajwid =
    scoredTajwid.length > 0
      ? Math.round(
          scoredTajwid.reduce((acc, item) => acc + item.tajwid, 0) / scoredTajwid.length
        )
      : null;

  const sortedTahfidz = [...tahfidzList].sort((a, b) =>
    b.tanggal.localeCompare(a.tanggal)
  );
  const latest = sortedTahfidz[0];
  const latestSurahLabel = latest
    ? `${latest.surah} (${latest.ayatMulai}-${latest.ayatSelesai}, Juz ${latest.juz})`
    : '-';
  const latestKelancaran = latest ? latest.kelancaran : '-';

  return {
    avgNilai,
    avgNilaiFormatted,
    predikatUmum,
    totalMapel,
    tuntasKkmCount,
    kkmPercentage,
    highestSubject,
    highestScore,
    capaianJuz,
    targetJuz,
    tahfidzPercent,
    totalSetoran,
    ziyadahCount,
    murajaahCount,
    tasmiCount,
    avgTajwid,
    latestSurahLabel,
    latestKelancaran,
  };
}

export interface SingleSantriRecapCsvOptions {
  includeNilai?: boolean;
  includeTahfidz?: boolean;
}

export function buildSingleSantriAcademicTahfidzCsvRows(
  santri: SantriProfile,
  nilaiList: NilaiMataPelajaran[],
  tahfidzList: TahfidzEntry[],
  options: SingleSantriRecapCsvOptions = {}
): Record<string, unknown>[] {
  const { includeNilai = true, includeTahfidz = true } = options;
  const summary = computeAcademicTahfidzSummary(santri, nilaiList, tahfidzList);
  const rows: Record<string, unknown>[] = [];

  rows.push({
    NIS: santri.nis,
    NamaSantri: santri.nama,
    Kelas: santri.kelas,
    Asrama: santri.asrama,
    BagianRekap: '1. Ringkasan Akademik & Tahfidz',
    KodeAtauTanggal: 'RINGKASAN',
    MataPelajaranAtauSurah: `Rerata IPK: ${summary.avgNilaiFormatted} (${summary.totalMapel} Mapel) | Hafalan: ${summary.capaianJuz}/${summary.targetJuz} Juz (${summary.tahfidzPercent}%)`,
    KategoriAtauTipeSetoran: `Tuntas KKM: ${summary.kkmPercentage}% | Setoran: ${summary.totalSetoran}x`,
    PengampuAtauMusyrif: `Wali: ${santri.waliNama}`,
    NilaiHarian_Atau_AyatMulai: '-',
    NilaiTugas_Atau_AyatSelesai: '-',
    NilaiUTS_Atau_Juz: `${summary.capaianJuz} Juz`,
    NilaiUAS_Atau_SkorTajwid: summary.avgTajwid !== null ? `Tajwid ${summary.avgTajwid}` : '-',
    NilaiAkhir_Atau_PersenTarget: `${summary.avgNilaiFormatted} | Target ${summary.tahfidzPercent}%`,
    Predikat_Atau_Kelancaran: `${summary.predikatUmum} | ${summary.latestKelancaran}`,
    StatusVerifikasi_Atau_StatusSantri: santri.status,
    CatatanEvaluasi: `Mapel Unggulan: ${summary.highestSubject}. Setoran Terbaru: ${summary.latestSurahLabel}`,
  });

  if (includeNilai) {
    nilaiList.forEach((n) => {
      rows.push({
        NIS: santri.nis,
        NamaSantri: santri.nama,
        Kelas: santri.kelas,
        Asrama: santri.asrama,
        BagianRekap: '2. Nilai Akademik',
        KodeAtauTanggal: n.kode,
        MataPelajaranAtauSurah: n.mapel,
        KategoriAtauTipeSetoran: n.kategori,
        PengampuAtauMusyrif: n.guru,
        NilaiHarian_Atau_AyatMulai: n.harian,
        NilaiTugas_Atau_AyatSelesai: n.tugas,
        NilaiUTS_Atau_Juz: n.uts,
        NilaiUAS_Atau_SkorTajwid: n.uas,
        NilaiAkhir_Atau_PersenTarget: n.akhir,
        Predikat_Atau_Kelancaran: n.predikat,
        StatusVerifikasi_Atau_StatusSantri: n.akhir >= 75 ? 'Tuntas KKM' : 'Perlu Remedial',
        CatatanEvaluasi: n.catatan,
      });
    });
  }

  if (includeTahfidz) {
    tahfidzList.forEach((t) => {
      rows.push({
        NIS: santri.nis,
        NamaSantri: santri.nama,
        Kelas: santri.kelas,
        Asrama: santri.asrama,
        BagianRekap: '3. Capaian & Setoran Tahfidz',
        KodeAtauTanggal: t.tanggal,
        MataPelajaranAtauSurah: `Surah ${t.surah}`,
        KategoriAtauTipeSetoran: `${t.tipe} (${t.waktu})`,
        PengampuAtauMusyrif: t.musyrifNama,
        NilaiHarian_Atau_AyatMulai: t.ayatMulai,
        NilaiTugas_Atau_AyatSelesai: t.ayatSelesai,
        NilaiUTS_Atau_Juz: `Juz ${t.juz}`,
        NilaiUAS_Atau_SkorTajwid: t.tajwid > 0 ? t.tajwid : 'Menunggu Nilai',
        NilaiAkhir_Atau_PersenTarget: `${summary.capaianJuz}/${summary.targetJuz} Juz (${summary.tahfidzPercent}%)`,
        Predikat_Atau_Kelancaran: t.kelancaran,
        StatusVerifikasi_Atau_StatusSantri: t.statusVerifikasi || 'Tercatat',
        CatatanEvaluasi: t.catatanMusyrif,
      });
    });
  }

  return rows;
}

export function buildAllSantriAcademicTahfidzCsvRows(
  santriList: SantriProfile[],
  allNilaiList: NilaiMataPelajaran[],
  allTahfidzList: TahfidzEntry[]
): Record<string, unknown>[] {
  return santriList.map((s) => {
    const sNilai = allNilaiList.filter((n) => n.santriId === s.id);
    const sTahfidz = allTahfidzList.filter((t) => t.santriId === s.id);
    const summary = computeAcademicTahfidzSummary(s, sNilai, sTahfidz);
    const rincianMapel =
      sNilai.length > 0
        ? sNilai.map((n) => `${n.kode} ${n.mapel}: ${n.akhir} (${n.predikat})`).join(' | ')
        : 'Belum ada nilai mapel';

    return {
      NIS: s.nis,
      NamaSantri: s.nama,
      Kelas: s.kelas,
      Asrama: s.asrama,
      StatusSantri: s.status,
      JumlahMapel: summary.totalMapel,
      RataRataNilaiAkhir: summary.totalMapel > 0 ? summary.avgNilaiFormatted : '-',
      PredikatAkademik: summary.predikatUmum,
      PersentaseTuntasKKM: summary.totalMapel > 0 ? `${summary.kkmPercentage}%` : '-',
      MapelUnggulan: summary.highestSubject,
      CapaianJuz: summary.capaianJuz,
      TargetJuz: summary.targetJuz,
      PersentaseTargetTahfidz: `${summary.tahfidzPercent}%`,
      TotalSetoranTahfidz: summary.totalSetoran,
      Ziyadah: summary.ziyadahCount,
      Murajaah: summary.murajaahCount,
      Tasmi: summary.tasmiCount,
      RataRataSkorTajwid: summary.avgTajwid ?? '-',
      SetoranTerakhir: summary.latestSurahLabel,
      KelancaranTerakhir: summary.latestKelancaran,
      PoinDisiplin: s.poinDisiplin,
      RincianNilaiMapel: rincianMapel,
    };
  });
}
