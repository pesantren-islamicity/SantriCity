import {
  SdgImpactAIReport,
  SdgPillarCode,
  SdgPillarProgram,
} from '../types/pesantren';
import { postGeminiTask } from './geminiService';

export async function evaluateSdgPesantrenStrategy(params: {
  fokusPilar: SdgPillarCode | 'Semua';
  prioritasLapangan: string;
  targetKemitraan: string;
  pillars: SdgPillarProgram[];
}): Promise<SdgImpactAIReport> {
  const safePrioritas =
    typeof params.prioritasLapangan === 'string' && params.prioritasLapangan.trim()
      ? params.prioritasLapangan.trim()
      : 'Memperkuat ekopesantren nol limbah, swasembada pangan dapur santri, dan inkubasi santripreneur digital';
  const safeKemitraan =
    typeof params.targetKemitraan === 'string' && params.targetKemitraan.trim()
      ? params.targetKemitraan.trim()
      : 'Program CSR industri energi hijau, kementerian agama/lingkungan, dan kampus mitra internasional';

  const selectedPillarObj =
    params.fokusPilar !== 'Semua'
      ? params.pillars.find((p) => p.kodePilar === params.fokusPilar)
      : undefined;

  let result: SdgImpactAIReport = {
    fokusPilar: params.fokusPilar,
    assessedAt: new Date().toLocaleString('id-ID'),
    ringkasanStrategis: selectedPillarObj
      ? `Optimalisasi pilar ${selectedPillarObj.judulLengkap} (${selectedPillarObj.labelSdgUtama}) mempercepat transformasi Pesantren SantriCity313 Kaffah untuk menjawab prioritas "${safePrioritas.slice(0, 70)}".`
      : `Sinergi 5 Pilar Kaffah dan SDGs menjadikan Pesantren SantriCity313 pusat pendidikan unggul, ekonomi umat mandiri, sekaligus ekopesantren ramah lingkungan yang berdampak terukur.`,
    keselarasanKaffah: selectedPillarObj
      ? `Prinsip Islam ${selectedPillarObj.prinsipKaffah} diterjemahkan secara operasional ke dalam indikator ${selectedPillarObj.labelSdgUtama} agar pengabdian santri dan tata kelola lembaga terukur secara ilmiah.`
      : `Nilai Thalabul 'Ilmi, Muamalah, Khalifah fil Ardh, Hifdzun Nafs, dan Amanah menyatu langsung dengan target SDGs 1 hingga 17 tanpa memisahkan tradisi turats dari standar tata kelola modern.`,
    rencanaAksi90Hari: [
      {
        program: 'Optimalisasi Greywater Wudhu & Bank Sampah Kompos Asrama',
        sdgGoal: 'SDG 6 & 12',
        langkahKonkret:
          'Pasang meteran debit pada bio-filter air wudhu dan jadwalkan pemilahan sampah organik asrama harian untuk kompos urban farming.',
        indikatorDampak: 'Efisiensi air bersih 35% dan reduksi sampah residu ke TPA hingga 75%.',
      },
      {
        program: 'Akselerasi Santripreneur & Unit BUMP Berbasis Akad Syariah',
        sdgGoal: 'SDG 1 & 8',
        langkahKonkret:
          'Hubungkan produksi hidroponik dan produk kreatif santri ke marketplace koperasi serta terapkan audit keuangan syariah rutin.',
        indikatorDampak: 'Peningkatan kontribusi operasional mandiri +15% dan beasiswa santri dhuafa.',
      },
      {
        program: 'Integrasi Kurikulum Coding Santri, Poskestren & Pelaporan Terbuka',
        sdgGoal: 'SDG 3, 4, 9 & 16',
        langkahKonkret:
          'Libatkan santri kelas XI-XII memantau sensor panel surya, data gizi dapur Poskestren, serta dashboard transparansi wakaf.',
        indikatorDampak: '100% dokumentasi dampak terverifikasi untuk publik dan mitra CSR.',
      },
    ],
    rekomendasiKemitraan: [
      'Ajukan proposal kolaborasi PLTS Atap dan sistem daur ulang air melalui skema CSR BUMN/industri energi bersih (SDG 7 & 17).',
      'Kembangkan riset ketahanan pangan hidroponik & peternakan terpadu bersama fakultas pertanian dan dinas ketahanan pangan daerah (SDG 2).',
      'Publikasikan laporan dampak tahunan Kaffah-SDGs sebagai standar akuntabilitas bagi lembaga filantropi, nazhir wakaf, dan wali santri (SDG 16).',
    ],
    nasihatEkopesantren:
      "Menjadi khalifah di bumi dimulai dari menjaga setiap tetes air wudhu, menunaikan amanah harta umat dengan jujur, dan menebar manfaat ilmu bagi semesta (rahmatan lil 'alamin).",
  };

  try {
    const ringkasanCapaianSaatIni = params.pillars
      .map((p) => {
        const avg = p.inisiatif.length
          ? Math.round(p.inisiatif.reduce((s, i) => s + i.capaianPersen, 0) / p.inisiatif.length)
          : 80;
        return `- Pilar ${p.nomorUrut} (${p.judulLengkap} / ${p.prinsipKaffah}): rata-rata capaian ${avg}% [${p.labelSdgUtama}]`;
      })
      .join('\n');

    const parsed = await postGeminiTask<{
      ringkasanStrategis?: unknown;
      keselarasanKaffah?: unknown;
      rencanaAksi90Hari?: unknown;
      rekomendasiKemitraan?: unknown;
      nasihatEkopesantren?: unknown;
    }>('sdgs-pesantren', {
      pesantrenNama: 'Pesantren SantriCity313 Kaffah',
      fokusPilar: selectedPillarObj ? selectedPillarObj.judulLengkap : 'Seluruh 5 Pilar Kaffah-SDGs',
      prioritasLapangan: safePrioritas,
      targetKemitraan: safeKemitraan,
      ringkasanCapaianSaatIni,
    });

    if (parsed && typeof parsed === 'object') {
      const safeActions = Array.isArray(parsed.rencanaAksi90Hari)
        ? parsed.rencanaAksi90Hari
            .map((item) => {
              if (!item || typeof item !== 'object') return null;
              const obj = item as Record<string, unknown>;
              const program = typeof obj.program === 'string' ? obj.program.trim() : '';
              if (!program) return null;
              return {
                program,
                sdgGoal:
                  typeof obj.sdgGoal === 'string' && obj.sdgGoal.trim()
                    ? obj.sdgGoal.trim()
                    : 'SDG Terpadu',
                langkahKonkret:
                  typeof obj.langkahKonkret === 'string' && obj.langkahKonkret.trim()
                    ? obj.langkahKonkret.trim()
                    : 'Implementasi bertahap bersama musyrif dan tim santri pelaksana.',
                indikatorDampak:
                  typeof obj.indikatorDampak === 'string' && obj.indikatorDampak.trim()
                    ? obj.indikatorDampak.trim()
                    : 'Peningkatan capaian terukur tiap bulan.',
              };
            })
            .filter(
              (
                item
              ): item is {
                program: string;
                sdgGoal: string;
                langkahKonkret: string;
                indikatorDampak: string;
              } => item !== null
            )
            .slice(0, 4)
        : [];

      const safePartners = Array.isArray(parsed.rekomendasiKemitraan)
        ? parsed.rekomendasiKemitraan
            .map((s) => (typeof s === 'string' ? s.trim() : ''))
            .filter(Boolean)
            .slice(0, 4)
        : [];

      result = {
        ...result,
        ringkasanStrategis:
          typeof parsed.ringkasanStrategis === 'string' && parsed.ringkasanStrategis.trim()
            ? parsed.ringkasanStrategis.trim()
            : result.ringkasanStrategis,
        keselarasanKaffah:
          typeof parsed.keselarasanKaffah === 'string' && parsed.keselarasanKaffah.trim()
            ? parsed.keselarasanKaffah.trim()
            : result.keselarasanKaffah,
        rencanaAksi90Hari:
          safeActions.length > 0 ? safeActions : result.rencanaAksi90Hari,
        rekomendasiKemitraan:
          safePartners.length > 0 ? safePartners : result.rekomendasiKemitraan,
        nasihatEkopesantren:
          typeof parsed.nasihatEkopesantren === 'string' && parsed.nasihatEkopesantren.trim()
            ? parsed.nasihatEkopesantren.trim()
            : result.nasihatEkopesantren,
      };
    }
  } catch (err) {
    console.warn('Server AI SDGs strategy fallback used:', err);
  }

  return result;
}
