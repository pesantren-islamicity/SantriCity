import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, LineChart as LineChartIcon, TrendingUp } from 'lucide-react';
import { INITIAL_SDG_YEARLY_TRENDS } from '../data/mockData';
import { SdgPillarCode, SdgPillarProgram, SdgYearlyTrendPoint } from '../types/pesantren';

interface SdgsYearlyTrendChartProps {
  pillars: SdgPillarProgram[];
  selectedPillarCode?: SdgPillarCode;
  onSelectPillar?: (code: SdgPillarCode) => void;
}

type TrendSeriesKey =
  | 'indeksKaffahSdg'
  | 'intelektualTeknologi'
  | 'ekonomiUmat'
  | 'ekologiPangan'
  | 'kesehatanSosial'
  | 'tataKelola';

interface SeriesConfig {
  key: TrendSeriesKey;
  pillarCode?: SdgPillarCode;
  label: string;
  shortLabel: string;
  sdgBadge: string;
  color: string;
}

const SERIES_CONFIGS: SeriesConfig[] = [
  {
    key: 'indeksKaffahSdg',
    label: 'Indeks Rata-rata SDGs Kaffah',
    shortLabel: 'Rata-rata Kaffah',
    sdgBadge: 'SDG 1–17',
    color: '#10b981',
  },
  {
    key: 'intelektualTeknologi',
    pillarCode: 'intelektual-teknologi',
    label: 'Intelektual & Teknologi',
    shortLabel: 'Intelektual & IT',
    sdgBadge: 'SDG 4 & 9',
    color: '#38bdf8',
  },
  {
    key: 'ekonomiUmat',
    pillarCode: 'ekonomi-umat',
    label: 'Ekonomi Umat & BUMP',
    shortLabel: 'Ekonomi Umat',
    sdgBadge: 'SDG 1 & 8',
    color: '#f59e0b',
  },
  {
    key: 'ekologiPangan',
    pillarCode: 'ekologi-pangan',
    label: 'Ekologi & Pangan',
    shortLabel: 'Ekologi & Pangan',
    sdgBadge: 'SDG 2, 6, 7, 12, 13',
    color: '#4ade80',
  },
  {
    key: 'kesehatanSosial',
    pillarCode: 'kesehatan-sosial',
    label: 'Kesehatan & Sosial',
    shortLabel: 'Kesehatan & Sosial',
    sdgBadge: 'SDG 3 & 5',
    color: '#f472b6',
  },
  {
    key: 'tataKelola',
    pillarCode: 'tata-kelola',
    label: 'Tata Kelola & Kemitraan',
    shortLabel: 'Tata Kelola',
    sdgBadge: 'SDG 16 & 17',
    color: '#a78bfa',
  },
];

function computePillarAvg(pillars: SdgPillarProgram[], kode: SdgPillarCode, fallback: number): number {
  const found = pillars.find((p) => p.kodePilar === kode);
  if (!found || found.inisiatif.length === 0) return fallback;
  const total = found.inisiatif.reduce((sum, item) => sum + (Number(item.capaianPersen) || 0), 0);
  return Math.round(total / found.inisiatif.length);
}

interface CustomTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
  payload?: SdgYearlyTrendPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}

const SdgTrendTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;

  return (
    <div className="rounded-xl bg-neutral-950/95 border border-neutral-700 p-3 shadow-2xl space-y-2 max-w-xs">
      <div className="flex items-center justify-between gap-3 border-b border-neutral-800 pb-1.5">
        <span className="text-xs font-bold text-white font-mono tabular-nums">
          Tahun {label}
        </span>
        {point && (
          <span className="text-[11px] font-mono tabular-nums text-emerald-400 font-semibold">
            Indeks {point.indeksKaffahSdg}%
          </span>
        )}
      </div>

      {point?.milestone && (
        <p className="text-[11px] text-neutral-300 leading-snug">{point.milestone}</p>
      )}

      <div className="space-y-1 pt-0.5">
        {payload.map((entry) => (
          <div
            key={String(entry.dataKey)}
            className="flex items-center justify-between gap-3 text-[11px]"
          >
            <span className="flex items-center gap-1.5 text-neutral-200 truncate">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#10b981' }}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-white shrink-0">
              {entry.value}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SdgsYearlyTrendChart: React.FC<SdgsYearlyTrendChartProps> = ({
  pillars,
  selectedPillarCode,
  onSelectPillar,
}) => {
  const [chartType, setChartType] = useState<'line' | 'area' | 'bar'>('line');
  const [yearWindow, setYearWindow] = useState<'all' | '3y'>('all');
  const [activeSeries, setActiveSeries] = useState<Record<TrendSeriesKey, boolean>>({
    indeksKaffahSdg: true,
    intelektualTeknologi: true,
    ekonomiUmat: true,
    ekologiPangan: true,
    kesehatanSosial: true,
    tataKelola: true,
  });
  const [focusedYear, setFocusedYear] = useState<string>('2026');

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Build full 2022–2026 series where 2026 reflects live pillar progress
  const fullSeries = useMemo<SdgYearlyTrendPoint[]>(() => {
    const intelektual = computePillarAvg(pillars, 'intelektual-teknologi', 90);
    const ekonomi = computePillarAvg(pillars, 'ekonomi-umat', 82);
    const ekologi = computePillarAvg(pillars, 'ekologi-pangan', 79);
    const kesehatan = computePillarAvg(pillars, 'kesehatan-sosial', 90);
    const tataKelola = computePillarAvg(pillars, 'tata-kelola', 89);

    const allInits = pillars.flatMap((p) => p.inisiatif || []);
    const liveIndeks =
      allInits.length > 0
        ? Math.round(
            allInits.reduce((sum, item) => sum + (Number(item.capaianPersen) || 0), 0) /
              allInits.length
          )
        : Math.round((intelektual + ekonomi + ekologi + kesehatan + tataKelola) / 5);

    const current2026: SdgYearlyTrendPoint = {
      tahun: '2026',
      milestone:
        'Akselerasi penuh 5 pilar Kaffah–SDGs, E-Library QR, & kemitraan kampus global (Data Terkini)',
      intelektualTeknologi: intelektual,
      ekonomiUmat: ekonomi,
      ekologiPangan: ekologi,
      kesehatanSosial: kesehatan,
      tataKelola,
      indeksKaffahSdg: liveIndeks,
    };

    return [...INITIAL_SDG_YEARLY_TRENDS, current2026];
  }, [pillars]);

  const visibleData = useMemo(
    () => (yearWindow === '3y' ? fullSeries.slice(-3) : fullSeries),
    [fullSeries, yearWindow]
  );

  const growthInsights = useMemo(() => {
    const startPoint = visibleData[0] || fullSeries[0];
    const latestPoint = fullSeries[fullSeries.length - 1];
    const prevYearPoint = fullSeries[fullSeries.length - 2] || startPoint;

    const totalGain = latestPoint.indeksKaffahSdg - startPoint.indeksKaffahSdg;
    const yoyGain = latestPoint.indeksKaffahSdg - prevYearPoint.indeksKaffahSdg;

    const pillarKeys: { key: Exclude<TrendSeriesKey, 'indeksKaffahSdg'>; label: string }[] = [
      { key: 'intelektualTeknologi', label: 'Intelektual & Teknologi' },
      { key: 'ekonomiUmat', label: 'Ekonomi Umat' },
      { key: 'ekologiPangan', label: 'Ekologi & Pangan' },
      { key: 'kesehatanSosial', label: 'Kesehatan & Sosial' },
      { key: 'tataKelola', label: 'Tata Kelola' },
    ];

    let fastestLabel = pillarKeys[0].label;
    let fastestDelta = -999;
    pillarKeys.forEach((item) => {
      const delta = latestPoint[item.key] - fullSeries[0][item.key];
      if (delta > fastestDelta) {
        fastestDelta = delta;
        fastestLabel = item.label;
      }
    });

    const selectedYearObj =
      fullSeries.find((item) => item.tahun === focusedYear) || latestPoint;

    return {
      startYear: startPoint.tahun,
      totalGain,
      yoyGain,
      fastestLabel,
      fastestDelta,
      selectedYearObj,
      latestIndeks: latestPoint.indeksKaffahSdg,
    };
  }, [fullSeries, visibleData, focusedYear]);

  const toggleSeries = (key: TrendSeriesKey, pillarCode?: SdgPillarCode) => {
    setActiveSeries((prev) => {
      const currentlyActiveCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && currentlyActiveCount <= 1) {
        return prev;
      }
      return { ...prev, [key]: !prev[key] };
    });
    if (pillarCode && onSelectPillar) {
      onSelectPillar(pillarCode);
    }
  };

  const resetAllSeries = () => {
    setActiveSeries({
      indeksKaffahSdg: true,
      intelektualTeknologi: true,
      ekonomiUmat: true,
      ekologiPangan: true,
      kesehatanSosial: true,
      tataKelola: true,
    });
  };

  const enabledSeriesConfigs = SERIES_CONFIGS.filter((cfg) => activeSeries[cfg.key]);

  return (
    <section
      aria-label="Tren Pencapaian Indikator SDGs Pesantren Tahunan"
      className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-4"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-neutral-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <TrendingUp className="w-4 h-4" />
            <span>Pemantauan Longitudinal SDGs SantriCity313 (2022–2026)</span>
          </div>
          <h3 className="text-base font-bold text-white tracking-tight">
            Tren Pencapaian Indikator Pembangunan Berkelanjutan
          </h3>
          <p className="text-xs text-neutral-400">
            Grafik interaktif pertumbuhan tahunan per pilar Kaffah–SDGs. Klik seri pilar untuk menyaring tampilan atau pilih tahun untuk melihat capaian historis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Year Window Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-950 border border-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => setYearWindow('all')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                yearWindow === 'all'
                  ? 'bg-emerald-500 text-neutral-950 font-semibold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              2022–2026
            </button>
            <button
              type="button"
              onClick={() => setYearWindow('3y')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                yearWindow === '3y'
                  ? 'bg-emerald-500 text-neutral-950 font-semibold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              2024–2026
            </button>
          </div>

          {/* Chart Type Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-950 border border-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => setChartType('line')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                chartType === 'line'
                  ? 'bg-neutral-800 text-white font-semibold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <LineChartIcon className="w-3.5 h-3.5 text-emerald-400" />
              <span>Garis</span>
            </button>
            <button
              type="button"
              onClick={() => setChartType('area')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                chartType === 'area'
                  ? 'bg-neutral-800 text-white font-semibold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
              <span>Area</span>
            </button>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                chartType === 'bar'
                  ? 'bg-neutral-800 text-white font-semibold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
              <span>Batang</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Series Filter Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {SERIES_CONFIGS.map((cfg) => {
            const isActive = activeSeries[cfg.key];
            const isSelectedPillar =
              cfg.pillarCode && selectedPillarCode === cfg.pillarCode;
            return (
              <button
                key={cfg.key}
                type="button"
                onClick={() => toggleSeries(cfg.key, cfg.pillarCode)}
                aria-pressed={isActive}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors flex items-center gap-2 cursor-pointer ${
                  isActive
                    ? isSelectedPillar
                      ? 'bg-neutral-800 border-emerald-500/60 text-white'
                      : 'bg-neutral-950 border-neutral-700 text-neutral-100'
                    : 'bg-neutral-950/40 border-neutral-800/80 text-neutral-500 hover:text-neutral-300'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{
                    backgroundColor: cfg.color,
                    opacity: isActive ? 1 : 0.3,
                  }}
                />
                <span>{cfg.shortLabel}</span>
                <span className="text-[10px] text-neutral-400 font-mono">
                  {cfg.sdgBadge}
                </span>
              </button>
            );
          })}
        </div>

        {enabledSeriesConfigs.length < SERIES_CONFIGS.length && (
          <button
            type="button"
            onClick={resetAllSeries}
            className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
          >
            Tampilkan Semua Seri
          </button>
        )}
      </div>

      {/* Recharts Canvas */}
      <div className="w-full h-[300px] pt-1">
        <ResponsiveContainer
          width="100%"
          height={300}
          initialDimension={{ width: 640, height: 300 }}
        >
          {chartType === 'line' ? (
            <LineChart
              data={visibleData}
              margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
              onClick={(state) => {
                if (state && typeof state.activeLabel === 'string') {
                  setFocusedYear(state.activeLabel);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis
                dataKey="tahun"
                stroke="#737373"
                tick={{ fill: '#a3a3a3', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: '#262626' }}
              />
              <YAxis
                domain={[35, 100]}
                stroke="#737373"
                tick={{ fill: '#a3a3a3', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip content={<SdgTrendTooltip />} />
              <ReferenceLine
                y={85}
                stroke="#10b981"
                strokeDasharray="4 4"
                strokeOpacity={0.55}
                label={{
                  value: 'Target Optimal 85%',
                  position: 'insideTopRight',
                  fill: '#34d399',
                  fontSize: 10,
                }}
              />
              {enabledSeriesConfigs.map((cfg) => (
                <Line
                  key={cfg.key}
                  type="monotone"
                  dataKey={cfg.key}
                  name={`${cfg.shortLabel} (${cfg.sdgBadge})`}
                  stroke={cfg.color}
                  strokeWidth={cfg.key === 'indeksKaffahSdg' ? 3 : 2}
                  dot={{ r: cfg.key === 'indeksKaffahSdg' ? 4.5 : 3.5, fill: cfg.color, strokeWidth: 0 }}
                  activeDot={{ r: 6, stroke: '#0a0a0a', strokeWidth: 2 }}
                  isAnimationActive={!prefersReducedMotion}
                />
              ))}
            </LineChart>
          ) : chartType === 'area' ? (
            <AreaChart
              data={visibleData}
              margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
              onClick={(state) => {
                if (state && typeof state.activeLabel === 'string') {
                  setFocusedYear(state.activeLabel);
                }
              }}
            >
              <defs>
                {enabledSeriesConfigs.map((cfg) => (
                  <linearGradient
                    key={cfg.key}
                    id={`sdgGrad-${cfg.key}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor={cfg.color} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={cfg.color} stopOpacity={0.02} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis
                dataKey="tahun"
                stroke="#737373"
                tick={{ fill: '#a3a3a3', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: '#262626' }}
              />
              <YAxis
                domain={[35, 100]}
                stroke="#737373"
                tick={{ fill: '#a3a3a3', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip content={<SdgTrendTooltip />} />
              <ReferenceLine
                y={85}
                stroke="#10b981"
                strokeDasharray="4 4"
                strokeOpacity={0.55}
                label={{
                  value: 'Target Optimal 85%',
                  position: 'insideTopRight',
                  fill: '#34d399',
                  fontSize: 10,
                }}
              />
              {enabledSeriesConfigs.map((cfg) => (
                <Area
                  key={cfg.key}
                  type="monotone"
                  dataKey={cfg.key}
                  name={`${cfg.shortLabel} (${cfg.sdgBadge})`}
                  stroke={cfg.color}
                  strokeWidth={cfg.key === 'indeksKaffahSdg' ? 2.5 : 1.75}
                  fill={`url(#sdgGrad-${cfg.key})`}
                  isAnimationActive={!prefersReducedMotion}
                />
              ))}
            </AreaChart>
          ) : (
            <BarChart
              data={visibleData}
              margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
              onClick={(state) => {
                if (state && typeof state.activeLabel === 'string') {
                  setFocusedYear(state.activeLabel);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis
                dataKey="tahun"
                stroke="#737373"
                tick={{ fill: '#a3a3a3', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: '#262626' }}
              />
              <YAxis
                domain={[0, 100]}
                stroke="#737373"
                tick={{ fill: '#a3a3a3', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip content={<SdgTrendTooltip />} />
              <ReferenceLine
                y={85}
                stroke="#10b981"
                strokeDasharray="4 4"
                strokeOpacity={0.55}
              />
              {enabledSeriesConfigs.map((cfg) => (
                <Bar
                  key={cfg.key}
                  dataKey={cfg.key}
                  name={`${cfg.shortLabel} (${cfg.sdgBadge})`}
                  fill={cfg.color}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={!prefersReducedMotion}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Bottom Longitudinal Insights & Interactive Year Selector */}
      <div className="pt-3 border-t border-neutral-800 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-[11px] text-neutral-400 block">
              Pertumbuhan ({growthInsights.startYear}–2026)
            </span>
            <span className="text-sm font-bold font-mono tabular-nums text-emerald-400">
              {growthInsights.totalGain >= 0 ? `+${growthInsights.totalGain}` : growthInsights.totalGain}% poin
            </span>
          </div>
          <div>
            <span className="text-[11px] text-neutral-400 block">
              Kenaikan YoY (2025 → 2026)
            </span>
            <span className="text-sm font-bold font-mono tabular-nums text-white">
              {growthInsights.yoyGain >= 0 ? `+${growthInsights.yoyGain}` : growthInsights.yoyGain}% ({growthInsights.latestIndeks}%)
            </span>
          </div>
          <div>
            <span className="text-[11px] text-neutral-400 block">
              Akselerasi Tertinggi Sejak 2022
            </span>
            <span className="text-sm font-bold text-amber-300 font-mono tabular-nums">
              {growthInsights.fastestLabel} (+{growthInsights.fastestDelta}%)
            </span>
          </div>
        </div>

        <div className="md:col-span-5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-neutral-400">Detail Tonggak Tahun:</span>
            <div className="flex items-center gap-1">
              {fullSeries.map((pt) => (
                <button
                  key={pt.tahun}
                  type="button"
                  onClick={() => setFocusedYear(pt.tahun)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                    focusedYear === pt.tahun
                      ? 'bg-emerald-500 text-neutral-950 font-semibold'
                      : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                  }`}
                >
                  {pt.tahun}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-neutral-300 leading-snug">
            <span className="font-mono font-semibold text-emerald-400">
              {growthInsights.selectedYearObj.tahun} ({growthInsights.selectedYearObj.indeksKaffahSdg}%)
            </span>{' '}
            · {growthInsights.selectedYearObj.milestone}
          </p>
        </div>
      </div>
    </section>
  );
};
