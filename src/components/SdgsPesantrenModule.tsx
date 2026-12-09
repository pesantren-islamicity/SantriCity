import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Language,
  SdgGoalNumber,
  SdgImpactAIReport,
  SdgInitiativeItem,
  SdgInitiativeLog,
  SdgPillarCode,
  SdgPillarProgram,
  UserRole,
} from '../types/pesantren';
import { evaluateSdgPesantrenStrategy } from '../services/sdgService';
import { exportToCsv } from '../services/storageService';
import { SdgsYearlyTrendChart } from './SdgsYearlyTrendChart';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  Droplets,
  FileSpreadsheet,
  Globe,
  HeartPulse,
  Leaf,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sprout,
  Table2,
  X,
} from 'lucide-react';

interface SdgsPesantrenModuleProps {
  pillars: SdgPillarProgram[];
  logs: SdgInitiativeLog[];
  onUpdateInitiativeProgress: (
    pillarId: string,
    initiativeId: string,
    nextPercent: number,
    nextStatus: SdgInitiativeItem['status']
  ) => void;
  onAddLog: (log: Omit<SdgInitiativeLog, 'id'>) => void;
  onVerifyLog: (logId: string) => void;
  currentRole: UserRole;
  lang: Language;
}

type SdgSubTab = 'pilar' | 'peta-integrasi' | 'log-aksi' | 'strategi-ai';

const ALL_SDG_GOALS: { goal: SdgGoalNumber; label: string }[] = [
  { goal: 1, label: 'SDG 1 · Tanpa Kemiskinan' },
  { goal: 2, label: 'SDG 2 · Ketahanan Pangan' },
  { goal: 3, label: 'SDG 3 · Kesehatan & Kesejahteraan' },
  { goal: 4, label: 'SDG 4 · Pendidikan Berkualitas' },
  { goal: 5, label: 'SDG 5 · Kesetaraan Akses' },
  { goal: 6, label: 'SDG 6 · Air Bersih & Sanitasi' },
  { goal: 7, label: 'SDG 7 · Energi Terbarukan' },
  { goal: 8, label: 'SDG 8 · Pertumbuhan Ekonomi' },
  { goal: 9, label: 'SDG 9 · Inovasi & Infrastruktur' },
  { goal: 12, label: 'SDG 12 · Konsumsi & Limbah' },
  { goal: 13, label: 'SDG 13 · Penanganan Iklim' },
  { goal: 16, label: 'SDG 16 · Kelembagaan Akuntabel' },
  { goal: 17, label: 'SDG 17 · Kemitraan Global' },
];

const STRATEGY_PRESETS: {
  label: string;
  pilar: SdgPillarCode | 'Semua';
  prioritas: string;
  kemitraan: string;
}[] = [
  {
    label: 'Ekopesantren Nol Limbah & Greywater',
    pilar: 'ekologi-pangan',
    prioritas:
      'Meningkatkan kapasitas daur ulang air wudhu, bank sampah organik, dan produksi sayur hidroponik dapur asrama.',
    kemitraan:
      'Kementerian Lingkungan Hidup, CSR energi surya, dan fakultas pertanian kampus mitra.',
  },
  {
    label: 'Kemandirian BUMP & Santripreneur',
    pilar: 'ekonomi-umat',
    prioritas:
      'Memperluas unit usaha halal dan pelatihan pemasaran digital agar 40% biaya operasional ditopang kemandirian BUMP.',
    kemitraan:
      'Bank syariah, inkubator UMKM halal, dan jaringan pengusaha alumni SantriCity.',
  },
  {
    label: 'Tata Kelola Transparan & Akselerasi 5 Pilar',
    pilar: 'Semua',
    prioritas:
      'Menyatukan pelaporan tahfidz-coding, Poskestren, ekopesantren, dan audit wakaf terbuka untuk kepercayaan donatur.',
    kemitraan:
      'BAZNAS/BWI, CSR sektor teknologi, pemerintah daerah, dan universitas internasional.',
  },
];

function getPillarIcon(kode: SdgPillarCode) {
  switch (kode) {
    case 'intelektual-teknologi':
      return Cpu;
    case 'ekonomi-umat':
      return Building2;
    case 'ekologi-pangan':
      return Sprout;
    case 'kesehatan-sosial':
      return HeartPulse;
    case 'tata-kelola':
      return ShieldCheck;
  }
}

export const SdgsPesantrenModule: React.FC<SdgsPesantrenModuleProps> = ({
  pillars,
  logs,
  onUpdateInitiativeProgress,
  onAddLog,
  onVerifyLog,
  currentRole,
  lang,
}) => {
  void lang;

  const safePillars = useMemo(() => (Array.isArray(pillars) ? pillars : []), [pillars]);
  const safeLogs = useMemo(() => (Array.isArray(logs) ? logs : []), [logs]);

  const [subTab, setSubTab] = useState<SdgSubTab>('pilar');
  const [selectedPillarCode, setSelectedPillarCode] = useState<SdgPillarCode>(
    safePillars[0]?.kodePilar || 'intelektual-teknologi'
  );

  // Integration map search & filter
  const [mapQuery, setMapQuery] = useState<string>('');
  const [selectedGoalFilter, setSelectedGoalFilter] = useState<SdgGoalNumber | 'Semua'>('Semua');

  // Log filtering & modal
  const [logPillarFilter, setLogPillarFilter] = useState<SdgPillarCode | 'Semua'>('Semua');
  const [isAddLogModalOpen, setIsAddLogModalOpen] = useState<boolean>(false);
  const [newLogPilar, setNewLogPilar] = useState<SdgPillarCode>('ekologi-pangan');
  const [newLogSdgTarget, setNewLogSdgTarget] = useState<string>('SDG 6 & 12');
  const [newLogJudul, setNewLogJudul] = useState<string>('');
  const [newLogDampak, setNewLogDampak] = useState<string>('');
  const [newLogPetugas, setNewLogPetugas] = useState<string>('Tim Ekopesantren SantriCity313');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // AI Strategy Evaluator
  const [aiPillarFocus, setAiPillarFocus] = useState<SdgPillarCode | 'Semua'>('Semua');
  const [aiPrioritas, setAiPrioritas] = useState<string>(
    'Menyelaraskan nilai Islam kaffah dengan target SDGs 1–17 melalui ekopesantren, kemandirian BUMP, dan tata kelola transparan.'
  );
  const [aiKemitraan, setAiKemitraan] = useState<string>(
    'Pemerintah daerah, program CSR perusahaan energi bersih, akademisi, dan lembaga filantropi wakaf.'
  );
  const [aiReport, setAiReport] = useState<SdgImpactAIReport | null>(null);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);

  const chartWrapperRef = useRef<HTMLDivElement | null>(null);
  const chartSvgRef = useRef<SVGSVGElement | null>(null);

  const canManage = currentRole === 'admin' || currentRole === 'ustaz' || currentRole === 'keuangan';

  // Sync active pillar when safePillars changes
  const activePillar = useMemo(
    () =>
      safePillars.find((p) => p.kodePilar === selectedPillarCode) ||
      safePillars[0] ||
      null,
    [safePillars, selectedPillarCode]
  );

  // Aggregate metrics
  const metrics = useMemo(() => {
    const uniqueGoals = new Set<SdgGoalNumber>();
    let initiativeCount = 0;
    let totalPercent = 0;

    for (const p of safePillars) {
      p.sdgTerkait.forEach((g) => uniqueGoals.add(g));
      for (const ini of p.inisiatif) {
        initiativeCount += 1;
        totalPercent += Number(ini.capaianPersen) || 0;
      }
    }

    const avgCapaian = initiativeCount > 0 ? Math.round(totalPercent / initiativeCount) : 0;
    const verifiedLogs = safeLogs.filter((l) => l.statusVerifikasi === 'Terverifikasi').length;

    return {
      totalPillars: safePillars.length,
      totalGoals: uniqueGoals.size,
      initiativeCount,
      avgCapaian,
      verifiedLogs,
    };
  }, [safePillars, safeLogs]);

  // Chart dataset per pillar
  const pillarChartData = useMemo(() => {
    return safePillars.map((p) => {
      const avg = p.inisiatif.length
        ? Math.round(p.inisiatif.reduce((s, i) => s + (Number(i.capaianPersen) || 0), 0) / p.inisiatif.length)
        : 0;
      return {
        kodePilar: p.kodePilar,
        label: p.namaPilarTabel,
        prinsip: p.prinsipKaffah,
        capaian: avg,
      };
    });
  }, [safePillars]);

  // Filtered Peta Integrasi rows
  const filteredIntegrationPillars = useMemo(() => {
    const q = mapQuery.trim().toLowerCase();
    return safePillars.filter((p) => {
      if (selectedGoalFilter !== 'Semua' && !p.sdgTerkait.includes(selectedGoalFilter)) {
        return false;
      }
      if (!q) return true;
      const haystack = `${p.namaPilarTabel} ${p.judulLengkap} ${p.prinsipKaffah} ${p.labelSdgUtama} ${p.implementasiKonkret.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [safePillars, mapQuery, selectedGoalFilter]);

  const filteredLogs = useMemo(() => {
    if (logPillarFilter === 'Semua') return safeLogs;
    return safeLogs.filter((l) => l.kodePilar === logPillarFilter);
  }, [safeLogs, logPillarFilter]);

  // Close modal on Escape
  useEffect(() => {
    if (!isAddLogModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAddLogModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAddLogModalOpen]);

  // Render D3 horizontal chart for 5 Pillars
  useEffect(() => {
    if (!chartWrapperRef.current || !chartSvgRef.current || pillarChartData.length === 0) return;

    const renderChart = () => {
      try {
        const container = chartWrapperRef.current;
        const svgEl = chartSvgRef.current;
        if (!container || !svgEl) return;

        const width = Math.max(280, container.clientWidth || 560);
        const height = 200;
        const margin = { top: 10, right: 44, bottom: 20, left: 132 };
        const innerW = Math.max(110, width - margin.left - margin.right);
        const innerH = height - margin.top - margin.bottom;

        const svg = d3.select(svgEl);
        svg.selectAll('*').remove();
        svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

        const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

        const x = d3.scaleLinear().domain([0, 100]).range([0, innerW]);
        const y = d3
          .scaleBand<string>()
          .domain(pillarChartData.map((d) => d.label))
          .range([0, innerH])
          .padding(0.32);

        g.append('g')
          .attr('transform', `translate(0,${innerH})`)
          .call(d3.axisBottom(x).ticks(4).tickFormat((d) => `${d}%`).tickSize(-innerH))
          .call((axis) => axis.select('.domain').remove())
          .call((axis) =>
            axis.selectAll('.tick line').attr('stroke', '#262626').attr('stroke-dasharray', '2,2')
          )
          .call((axis) => axis.selectAll('.tick text').attr('fill', '#737373').attr('font-size', '10px'));

        g.append('g')
          .call(d3.axisLeft(y).tickSize(0))
          .call((axis) => axis.select('.domain').remove())
          .call((axis) =>
            axis
              .selectAll('.tick text')
              .attr('fill', '#e5e5e5')
              .attr('font-size', '11px')
              .attr('dx', '-6')
          );

        const reducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        const bars = g
          .selectAll('.sdg-bar')
          .data(pillarChartData)
          .enter()
          .append('rect')
          .attr('class', 'sdg-bar')
          .attr('y', (d) => y(d.label) ?? 0)
          .attr('height', y.bandwidth())
          .attr('x', 0)
          .attr('rx', 4)
          .attr('fill', (d) => (d.capaian >= 85 ? '#10b981' : '#f59e0b'))
          .attr('fill-opacity', 0.88);

        if (reducedMotion) {
          bars.attr('width', (d) => Math.max(4, x(d.capaian)));
        } else {
          bars
            .attr('width', 0)
            .transition()
            .duration(450)
            .attr('width', (d) => Math.max(4, x(d.capaian)));
        }

        g.selectAll('.sdg-val')
          .data(pillarChartData)
          .enter()
          .append('text')
          .attr('x', (d) => x(d.capaian) + 6)
          .attr('y', (d) => (y(d.label) ?? 0) + y.bandwidth() / 2 + 4)
          .attr('fill', '#d4d4d4')
          .attr('font-size', '10px')
          .attr('font-family', 'ui-monospace, SFMono-Regular, monospace')
          .text((d) => `${d.capaian}%`);
      } catch (err) {
        console.error('D3 SDGs chart error:', err);
      }
    };

    renderChart();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => renderChart());
      ro.observe(chartWrapperRef.current);
      return () => ro.disconnect();
    }
  }, [pillarChartData]);

  const handleExportCsv = () => {
    const rows = safePillars.map((p) => {
      const avg = p.inisiatif.length
        ? Math.round(p.inisiatif.reduce((s, i) => s + i.capaianPersen, 0) / p.inisiatif.length)
        : 0;
      return {
        Nomor: p.nomorUrut,
        PilarPengembangan: p.namaPilarTabel,
        JudulStrategis: p.judulLengkap,
        PrinsipIslamKaffah: p.prinsipKaffah,
        IndikatorSDGs: p.labelSdgUtama,
        ImplementasiKonkret: p.implementasiKonkret.join(' | '),
        CapaianRataRataPersen: avg,
      };
    });
    exportToCsv('Peta_Integrasi_SDGs_SantriCity313_Kaffah', rows);
  };

  const handleSubmitNewLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogJudul.trim() || !newLogDampak.trim()) return;
    onAddLog({
      tanggal: new Date().toISOString().slice(0, 10),
      kodePilar: newLogPilar,
      sdgTarget: newLogSdgTarget.trim() || 'SDG Terpadu',
      judulAktivitas: newLogJudul.trim(),
      dampakTerukur: newLogDampak.trim(),
      petugasNama: newLogPetugas.trim() || 'Tim SantriCity313',
      statusVerifikasi: canManage ? 'Terverifikasi' : 'Menunggu Verifikasi',
    });
    setNewLogJudul('');
    setNewLogDampak('');
    setIsAddLogModalOpen(false);
    setSubTab('log-aksi');
    setFeedbackNotice('Catatan aksi SDGs & Ekopesantren berhasil disimpan.');
    window.setTimeout(() => setFeedbackNotice(null), 4500);
  };

  const handleRunAIStrategy = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsAiLoading(true);
    try {
      const report = await evaluateSdgPesantrenStrategy({
        fokusPilar: aiPillarFocus,
        prioritasLapangan: aiPrioritas,
        targetKemitraan: aiKemitraan,
        pillars: safePillars,
      });
      setAiReport(report);
    } catch (err) {
      console.error('Error evaluating SDGs strategy:', err);
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-800">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
            <Globe className="w-4 h-4" />
            <span>Kerangka Operasional Keberlanjutan · Pesantren SantriCity313 Kaffah</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Peranan SDGs & Ekopesantren Kaffah
          </h2>
          <p className="text-xs text-neutral-400 max-w-3xl leading-relaxed">
            Menyelaraskan nilai-nilai Islam yang menyeluruh (<em>kaffah</em>) ke dalam standar tata kelola modern, literasi digital, kemandirian ekonomi umat, dan konservasi lingkungan yang terukur di tingkat lokal maupun global.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-xl text-xs font-medium bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ekspor Peta CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddLogModalOpen(true)}
            className="px-3 py-2 rounded-xl text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Catat Aksi SDGs</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('strategi-ai');
              void handleRunAIStrategy();
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-neutral-950 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Evaluasi Strategi AI</span>
          </button>
        </div>
      </div>

      {feedbackNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-xs text-emerald-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Pilar Kaffah–SDGs</span>
            <Globe className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {metrics.totalPillars} <span className="text-xs font-normal text-neutral-400">Pilar Utama</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Pendidikan, Ekonomi, Ekologi, Kesehatan & Tata Kelola
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Cakupan Tujuan SDGs</span>
            <Leaf className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {metrics.totalGoals} <span className="text-xs font-normal text-neutral-400">SDG Terpetakan</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            SDG 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 16 & 17
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Rata-Rata Ketercapaian</span>
            <BarChart3 className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {metrics.avgCapaian}% <span className="text-xs font-normal text-neutral-400">({metrics.initiativeCount} Program)</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Akumulasi target kinerja lapangan seluruh pilar
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Aksi Dampak Terverifikasi</span>
            <CheckCircle2 className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {metrics.verifiedLogs} <span className="text-xs font-normal text-neutral-400">/ {safeLogs.length} Log</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Greywater wudhu, PLTS surya, hidroponik & zakat BUMP
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 border-b border-neutral-800">
        <button
          type="button"
          onClick={() => setSubTab('pilar')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
            subTab === 'pilar'
              ? 'bg-emerald-500 text-neutral-950 font-semibold'
              : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800'
          }`}
        >
          <Sprout className="w-3.5 h-3.5" />
          <span>5 Pilar SDGs Kaffah</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('peta-integrasi')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
            subTab === 'peta-integrasi'
              ? 'bg-emerald-500 text-neutral-950 font-semibold'
              : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>Peta Integrasi Kaffah–SDGs</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('log-aksi')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
            subTab === 'log-aksi'
              ? 'bg-emerald-500 text-neutral-950 font-semibold'
              : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800'
          }`}
        >
          <Droplets className="w-3.5 h-3.5" />
          <span>Log Aksi Ekopesantren ({safeLogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('strategi-ai')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
            subTab === 'strategi-ai'
              ? 'bg-emerald-500 text-neutral-950 font-semibold'
              : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Konsultan Strategis SDGs AI</span>
        </button>
      </div>

      {/* TAB 1: 5 PILAR SDGs KAFFAH */}
      {subTab === 'pilar' && (
        <div className="space-y-5">
          {/* Top Overview Chart + Pillar Quick Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-400" />
                  <span>Capaian 5 Pilar SDGs SantriCity313</span>
                </span>
                <span className="font-mono text-[11px] text-neutral-400">Persentase</span>
              </div>
              <div ref={chartWrapperRef} className="w-full overflow-hidden">
                <svg ref={chartSvgRef} className="w-full h-[200px]" />
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {safePillars.map((pilar) => {
                const Icon = getPillarIcon(pilar.kodePilar);
                const isSelected = activePillar?.id === pilar.id;
                const avgPct = pilar.inisiatif.length
                  ? Math.round(
                      pilar.inisiatif.reduce((s, i) => s + i.capaianPersen, 0) /
                        pilar.inisiatif.length
                    )
                  : 0;

                return (
                  <button
                    key={pilar.id}
                    type="button"
                    onClick={() => setSelectedPillarCode(pilar.kodePilar)}
                    className={`p-4 rounded-xl text-left border transition-colors flex flex-col justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-950/40 border-emerald-500/70'
                        : 'bg-neutral-900 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-mono text-emerald-400">
                          0{pilar.nomorUrut}. {pilar.prinsipKaffah}
                        </div>
                        <h3 className="text-sm font-bold text-white leading-snug">
                          {pilar.judulLengkap}
                        </h3>
                      </div>
                      <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-emerald-400' : 'text-neutral-500'}`} />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/80 text-[11px]">
                      <span className="text-neutral-400 truncate">{pilar.labelSdgUtama}</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-400 shrink-0">
                        {avgPct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Recharts Year-over-Year SDGs Achievement Trend */}
          <SdgsYearlyTrendChart
            pillars={safePillars}
            selectedPillarCode={selectedPillarCode}
            onSelectPillar={setSelectedPillarCode}
          />

          {/* Active Pillar Deep Inspection */}
          {activePillar && (
            <div className="p-5 sm:p-6 rounded-xl bg-neutral-900 border border-neutral-800 space-y-5">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-neutral-800">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    <span className="font-mono font-semibold text-emerald-400">
                      Pilar 0{activePillar.nomorUrut}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-neutral-200 font-medium">
                      Prinsip Kaffah: {activePillar.prinsipKaffah}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activePillar.labelSdgUtama}</span>
                  </div>
                  <h3 className="text-lg font-bold text-white">
                    {activePillar.judulLengkap}
                  </h3>
                  <p className="text-xs text-neutral-300 leading-relaxed max-w-3xl">
                    {activePillar.ringkasanPeran}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAiPillarFocus(activePillar.kodePilar);
                    setSubTab('strategi-ai');
                    void handleRunAIStrategy();
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-neutral-950 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Rancang Akselerasi AI</span>
                </button>
              </div>

              {/* Core Conceptual Pillars */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activePillar.poinStrategis.map((poin) => (
                  <div
                    key={poin.judul}
                    className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5"
                  >
                    <h4 className="text-xs font-bold text-emerald-400">{poin.judul}</h4>
                    <p className="text-xs text-neutral-300 leading-relaxed">{poin.uraian}</p>
                  </div>
                ))}
              </div>

              {/* Concrete Field Initiatives */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Program Lapangan & Indikator Terukur
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activePillar.inisiatif.map((ini) => (
                    <div
                      key={ini.id}
                      className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-cyan-300 font-medium">{ini.sdgTag}</span>
                          <span
                            className={`font-mono font-semibold ${
                              ini.status === 'Berjalan Optimal'
                                ? 'text-emerald-400'
                                : ini.status === 'Dalam Pengembangan'
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {ini.status}
                          </span>
                        </div>

                        <h5 className="text-sm font-bold text-white leading-snug">
                          {ini.namaProgram}
                        </h5>

                        <p className="text-xs text-neutral-400 leading-relaxed">
                          Target: {ini.targetKinerja}
                        </p>

                        <div className="text-[11px] text-neutral-300 font-mono tabular-nums">
                          Realisasi: {ini.metrikLapangan}
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-neutral-800">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-neutral-400 truncate">PJ: {ini.penanggungJawab}</span>
                          <span className="font-mono tabular-nums font-bold text-emerald-400">
                            {ini.capaianPersen}%
                          </span>
                        </div>

                        <div className="w-full h-2 rounded-full bg-neutral-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, ini.capaianPersen))}%` }}
                          />
                        </div>

                        {canManage && (
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                const next = Math.max(0, ini.capaianPersen - 5);
                                onUpdateInitiativeProgress(
                                  activePillar.id,
                                  ini.id,
                                  next,
                                  next >= 82
                                    ? 'Berjalan Optimal'
                                    : next >= 60
                                    ? 'Dalam Pengembangan'
                                    : 'Perlu Akselerasi'
                                );
                              }}
                              className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 cursor-pointer"
                            >
                              -5%
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = Math.min(100, ini.capaianPersen + 5);
                                onUpdateInitiativeProgress(
                                  activePillar.id,
                                  ini.id,
                                  next,
                                  next >= 82
                                    ? 'Berjalan Optimal'
                                    : next >= 60
                                    ? 'Dalam Pengembangan'
                                    : 'Perlu Akselerasi'
                                );
                              }}
                              className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-700/50 cursor-pointer"
                            >
                              +5% Progres
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PETA INTEGRASI KAFFAH - SDGs */}
      {subTab === 'peta-integrasi' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={mapQuery}
                onChange={(e) => setMapQuery(e.target.value)}
                placeholder="Cari pilar, prinsip Islam kaffah, indikator SDG, atau implementasi..."
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg pl-9 pr-3 py-2 text-xs text-neutral-100 placeholder:text-neutral-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedGoalFilter === 'Semua' ? 'Semua' : String(selectedGoalFilter)}
                onChange={(e) =>
                  setSelectedGoalFilter(
                    e.target.value === 'Semua' ? 'Semua' : (Number(e.target.value) as SdgGoalNumber)
                  )
                }
                className="bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-neutral-200 focus:outline-none cursor-pointer"
              >
                <option value="Semua">Semua Tujuan SDGs (13 SDG)</option>
                {ALL_SDG_GOALS.map((g) => (
                  <option key={g.goal} value={String(g.goal)}>
                    {g.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Unduh Tabel CSV</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-neutral-900 border border-neutral-800 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="bg-neutral-950 text-neutral-400 border-b border-neutral-800">
                  <th className="py-3 px-4 font-semibold">Pilar Pengembangan SantriCity313</th>
                  <th className="py-3 px-4 font-semibold">Prinsip Islam Kaffah</th>
                  <th className="py-3 px-4 font-semibold">Indikator SDGs Terkait</th>
                  <th className="py-3 px-4 font-semibold">Implementasi Konkret</th>
                  <th className="py-3 px-4 font-semibold text-right">Capaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {filteredIntegrationPillars.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-neutral-400">
                      Tidak ada pilar yang cocok dengan filter SDG atau kata kunci Anda.
                    </td>
                  </tr>
                ) : (
                  filteredIntegrationPillars.map((row) => {
                    const avg = row.inisiatif.length
                      ? Math.round(
                          row.inisiatif.reduce((s, i) => s + i.capaianPersen, 0) /
                            row.inisiatif.length
                        )
                      : 0;
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-neutral-950/60 transition-colors align-top"
                      >
                        <td className="py-3.5 px-4 font-bold text-white">
                          <div>0{row.nomorUrut}. {row.namaPilarTabel}</div>
                          <div className="text-[11px] font-normal text-neutral-400 mt-0.5">
                            {row.judulLengkap}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-emerald-300 font-medium">
                          {row.prinsipKaffah}
                        </td>
                        <td className="py-3.5 px-4 text-neutral-200">
                          {row.labelSdgUtama}
                        </td>
                        <td className="py-3.5 px-4 text-neutral-300 leading-relaxed">
                          <ul className="space-y-1">
                            {row.implementasiKonkret.map((imp, idx) => (
                              <li key={idx}>· {imp}</li>
                            ))}
                          </ul>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-400">
                          {avg}%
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

      {/* TAB 3: LOG AKSI EKOPESANTREN */}
      {subTab === 'log-aksi' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setLogPillarFilter('Semua')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                  logPillarFilter === 'Semua'
                    ? 'bg-emerald-500 text-neutral-950 font-semibold'
                    : 'bg-neutral-950 text-neutral-300 border border-neutral-800'
                }`}
              >
                Semua Pilar ({safeLogs.length})
              </button>
              {safePillars.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLogPillarFilter(p.kodePilar)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                    logPillarFilter === p.kodePilar
                      ? 'bg-emerald-500 text-neutral-950 font-semibold'
                      : 'bg-neutral-950 text-neutral-300 border border-neutral-800'
                  }`}
                >
                  {p.namaPilarTabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsAddLogModalOpen(true)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-neutral-950 flex items-center gap-1.5 shrink-0 self-start cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Catatan Dampak</span>
            </button>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-8 rounded-xl bg-neutral-900 border border-neutral-800 text-center space-y-2">
              <p className="text-sm font-semibold text-white">Belum ada catatan aksi pada pilar ini.</p>
              <p className="text-xs text-neutral-400">Klik tombol Tambah Catatan Dampak untuk mendokumentasikan kegiatan ekopesantren atau pemberdayaan santri.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLogs.map((log) => {
                const pilarInfo = safePillars.find((p) => p.kodePilar === log.kodePilar);
                return (
                  <div
                    key={log.id}
                    className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono tabular-nums text-neutral-400">{log.tanggal}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-semibold">{log.sdgTarget}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-neutral-300">
                          {pilarInfo ? pilarInfo.namaPilarTabel : log.kodePilar}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono font-semibold ${
                            log.statusVerifikasi === 'Terverifikasi'
                              ? 'text-emerald-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {log.statusVerifikasi}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-white">{log.judulAktivitas}</h4>
                      <p className="text-xs text-neutral-300 leading-relaxed">{log.dampakTerukur}</p>
                      <p className="text-[11px] text-neutral-400">Pelaksana: {log.petugasNama}</p>
                    </div>

                    {canManage && log.statusVerifikasi !== 'Terverifikasi' && (
                      <button
                        type="button"
                        onClick={() => onVerifyLog(log.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-neutral-950 shrink-0 self-start md:self-center cursor-pointer"
                      >
                        Verifikasi Dampak
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: KONSULTAN STRATEGIS SDGs AI */}
      {subTab === 'strategi-ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleRunAIStrategy}
            className="lg:col-span-5 p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-4 self-start"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                <Sparkles className="w-4 h-4" />
                <span>Evaluator Dampak SDGs & Kaffah AI</span>
              </div>
              <h3 className="text-base font-bold text-white">
                Rencana Aksi 90 Hari & Kemitraan Pesantren
              </h3>
              <p className="text-xs text-neutral-400">
                Rumuskan prioritas program 5 pilar SDGs SantriCity313 dan strategi kemitraan bersama pemerintah, CSR industri, serta kampus.
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] text-neutral-400 block">Skenario Cepat:</span>
              <div className="flex flex-wrap gap-1.5">
                {STRATEGY_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setAiPillarFocus(preset.pilar);
                      setAiPrioritas(preset.prioritas);
                      setAiKemitraan(preset.kemitraan);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] bg-neutral-950 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-300 block">
                Fokus Pilar Pengembangan
              </label>
              <select
                value={aiPillarFocus}
                onChange={(e) => setAiPillarFocus(e.target.value as SdgPillarCode | 'Semua')}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-none cursor-pointer"
              >
                <option value="Semua">Seluruh 5 Pilar Kaffah–SDGs</option>
                {safePillars.map((p) => (
                  <option key={p.id} value={p.kodePilar}>
                    0{p.nomorUrut}. {p.judulLengkap}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-300 block">
                Prioritas / Tantangan Lapangan Pesantren
              </label>
              <textarea
                rows={3}
                value={aiPrioritas}
                onChange={(e) => setAiPrioritas(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg p-3 text-xs text-neutral-100 focus:outline-none resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-300 block">
                Target Jejaring Kolaborasi (SDG 17)
              </label>
              <input
                type="text"
                value={aiKemitraan}
                onChange={(e) => setAiKemitraan(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isAiLoading}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-neutral-950 flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAiLoading ? 'animate-spin' : ''}`} />
              <span>{isAiLoading ? 'Menyusun Strategi AI...' : 'Susun Strategi SDGs Kaffah'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {!aiReport ? (
              <div className="p-8 rounded-xl bg-neutral-900 border border-neutral-800 text-center space-y-3">
                <Globe className="w-8 h-8 text-emerald-400 mx-auto" />
                <h3 className="text-base font-bold text-white">
                  Siap Merumuskan Peta Aksi SDGs SantriCity313 Kaffah
                </h3>
                <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
                  Pilih fokus pilar atau gunakan skenario cepat di samping untuk memperoleh rencana aksi 90 hari beserta strategi kemitraan CSR, pemerintah, dan akademisi.
                </p>
                <button
                  type="button"
                  onClick={() => void handleRunAIStrategy()}
                  disabled={isAiLoading}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-neutral-950 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Hasilkan Rekomendasi Sekarang</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-5 rounded-xl bg-neutral-900 border border-emerald-700/40 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-400">
                      Sintesis Strategis SDGs · Pesantren SantriCity313 Kaffah
                    </span>
                    <span className="font-mono text-[11px] text-neutral-400">{aiReport.assessedAt}</span>
                  </div>
                  <p className="text-xs text-neutral-200 leading-relaxed">
                    {aiReport.ringkasanStrategis}
                  </p>
                  <p className="text-xs text-neutral-300 leading-relaxed pt-2 border-t border-neutral-800">
                    <strong className="text-white">Keselarasan Islam Kaffah:</strong> {aiReport.keselarasanKaffah}
                  </p>
                </div>

                <div className="space-y-3">
                  {aiReport.rencanaAksi90Hari.map((aksi, idx) => (
                    <div
                      key={`${aksi.program}-${idx}`}
                      className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-emerald-400 font-semibold">
                          Aksi #{idx + 1} · {aksi.sdgGoal}
                        </span>
                        <span className="text-cyan-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Target 90 Hari
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white">{aksi.program}</h4>
                      <p className="text-xs text-neutral-300 leading-relaxed">{aksi.langkahKonkret}</p>
                      <p className="text-[11px] text-amber-300 font-medium">
                        Indikator Dampak: {aksi.indikatorDampak}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    Jejaring Kemitraan & Tata Kelola (SDG 16 & 17)
                  </h4>
                  <ul className="space-y-1.5 text-xs text-neutral-300">
                    {aiReport.rekomendasiKemitraan.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono text-emerald-400 font-bold">{idx + 1}.</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="pt-2 border-t border-neutral-800 text-xs text-emerald-300 italic">
                    “{aiReport.nasihatEkopesantren}”
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: CATAT AKSI SDGs & EKOPESANTREN */}
      {isAddLogModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitNewLog}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-neutral-900 border border-neutral-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-neutral-800">
              <div>
                <span className="text-[11px] font-mono text-emerald-400 font-semibold">
                  Dokumentasi Dampak Nyata · SantriCity313
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  Catat Aksi SDGs & Ekopesantren
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddLogModalOpen(false)}
                className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-300 block">Pilar Kaffah</label>
                <select
                  value={newLogPilar}
                  onChange={(e) => setNewLogPilar(e.target.value as SdgPillarCode)}
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-none"
                >
                  {safePillars.map((p) => (
                    <option key={p.id} value={p.kodePilar}>
                      {p.namaPilarTabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-300 block">Target SDG</label>
                <input
                  type="text"
                  required
                  value={newLogSdgTarget}
                  onChange={(e) => setNewLogSdgTarget(e.target.value)}
                  placeholder="Contoh: SDG 6 & 12"
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-300 block">
                Nama Kegiatan / Program Lapangan
              </label>
              <input
                type="text"
                required
                value={newLogJudul}
                onChange={(e) => setNewLogJudul(e.target.value)}
                placeholder="Contoh: Instalasi Bio-Filter Air Wudhu Asrama Putri"
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-300 block">
                Dampak Terukur (Liter / kWh / Kg / Rupiah / Santri)
              </label>
              <textarea
                rows={3}
                required
                value={newLogDampak}
                onChange={(e) => setNewLogDampak(e.target.value)}
                placeholder="Contoh: Menghemat 5.000 liter air per pekan dan menyiram 200 tanaman hidroponik dapur."
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg p-3 text-xs text-neutral-100 focus:outline-none resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-300 block">
                Penanggung Jawab / Tim Pelaksana
              </label>
              <input
                type="text"
                value={newLogPetugas}
                onChange={(e) => setNewLogPetugas(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-800">
              <button
                type="button"
                onClick={() => setIsAddLogModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-neutral-950 cursor-pointer"
              >
                Simpan Aksi SDGs
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
