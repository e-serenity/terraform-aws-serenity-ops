import React, { useMemo, useState } from 'react';
import { ModuleContainer } from '../../components/common/ModuleContainer';
import { useDemo } from '../../context/DemoContext';
import { CVESeverity, CVEStatus, SecOpsCVE } from '../../types';
import {
  ShieldAlert,
  ExternalLink,
  CheckCircle2,
  Ban,
  Server,
  Box,
  Layers,
  ChevronDown,
  ChevronUp,
  Filter,
  Bot,
  Database,
  TrendingUp,
} from 'lucide-react';

interface SecOpsModuleProps {
  setCurrentTab?: (tab: string) => void;
}

const SEVERITIES: CVESeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const ACTIVE_STATUSES: Set<CVEStatus> = new Set(['OPEN', 'IN_PROGRESS', 'MITIGATED']);

const SEVERITY_BAR_CLASS: Record<CVESeverity, string> = {
  CRITICAL: 'bg-rose-500',
  HIGH: 'bg-orange-500',
  MEDIUM: 'bg-amber-400',
  LOW: 'bg-sky-400',
};

const SEVERITY_BADGE_CLASS: Record<CVESeverity, string> = {
  CRITICAL: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  HIGH: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  MEDIUM: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  LOW: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

const STATUS_BADGE_CLASS: Record<CVEStatus, string> = {
  OPEN: 'bg-rose-500/10 text-rose-300 border-rose-500/20',
  IN_PROGRESS: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
  MITIGATED: 'bg-violet-500/10 text-violet-300 border-violet-500/20',
  NOT_APPLICABLE: 'bg-slate-800 text-slate-400 border-slate-700',
  CLOSED: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
};

const formatTicketLabel = (url: string): string => {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1] || parsed.hostname;
    if (segments.includes('pull') || segments.includes('merge_requests')) {
      return `PR/MR #${last}`;
    }
    if (segments.includes('issues')) {
      return `Issue #${last}`;
    }
    return last.length > 18 ? `${last.slice(0, 16)}…` : last;
  } catch {
    return 'Ticket';
  }
};

interface ServiceGroup {
  service: string;
  serviceType: SecOpsCVE['serviceType'];
  total: number;
  feasibleCounts: Record<CVESeverity, number>;
  notFeasibleCounts: Record<CVESeverity, number>;
  feasibleTotal: number;
  notFeasibleTotal: number;
  tickets: { url: string; label: string; cveId: string }[];
}

export const SecOpsModule: React.FC<SecOpsModuleProps> = ({ setCurrentTab }) => {
  const { secopsCves, secopsHistory, installedModules, t } = useDemo();

  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL' | CVEStatus>('ACTIVE');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | CVESeverity>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [historyRange, setHistoryRange] = useState<'7d' | '14d' | '30d' | 'all'>('14d');
  const [expandedCveId, setExpandedCveId] = useState<string | null>(null);
  const [hoveredHistoryIdx, setHoveredHistoryIdx] = useState<number | null>(null);

  const isBotInstalled = installedModules.has('serenity-bot');

  const statusFilteredCves = useMemo(() => {
    return secopsCves.filter((c) => {
      if (statusFilter === 'ACTIVE') return ACTIVE_STATUSES.has(c.status);
      if (statusFilter === 'ALL') return true;
      return c.status === statusFilter;
    });
  }, [secopsCves, statusFilter]);

  const filteredCves = useMemo(() => {
    return statusFilteredCves.filter((c) => {
      if (severityFilter !== 'ALL' && c.severity !== severityFilter) return false;
      if (serviceFilter !== 'ALL' && c.service !== serviceFilter) return false;
      return true;
    });
  }, [statusFilteredCves, severityFilter, serviceFilter]);

  // KPI metrics (always computed from global dataset for instant executive awareness)
  const kpis = useMemo(() => {
    const active = secopsCves.filter((c) => ACTIVE_STATUSES.has(c.status));
    const criticalHigh = active.filter((c) => c.severity === 'CRITICAL' || c.severity === 'HIGH').length;
    const feasibleCount = active.filter((c) => c.feasible).length;
    const blockedCount = active.filter((c) => !c.feasible).length;
    const closedCount = secopsCves.filter((c) => c.status === 'CLOSED').length;
    const withTicketCount = active.filter((c) => c.ticketUrls.length > 0).length;
    return {
      activeTotal: active.length,
      criticalHigh,
      feasibleCount,
      feasiblePct: active.length > 0 ? Math.round((feasibleCount / active.length) * 100) : 0,
      blockedCount,
      closedCount,
      withTicketCount,
    };
  }, [secopsCves]);

  // Graph 1: Group CVEs by Service -> Feasible vs Not Feasible -> Criticality breakdown + tickets
  const serviceGroups = useMemo<ServiceGroup[]>(() => {
    const map = new Map<string, ServiceGroup>();
    const baseList = statusFilteredCves.filter(
      (c) => severityFilter === 'ALL' || c.severity === severityFilter
    );

    for (const cve of baseList) {
      let grp = map.get(cve.service);
      if (!grp) {
        grp = {
          service: cve.service,
          serviceType: cve.serviceType,
          total: 0,
          feasibleCounts: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 },
          notFeasibleCounts: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 },
          feasibleTotal: 0,
          notFeasibleTotal: 0,
          tickets: [],
        };
        map.set(cve.service, grp);
      }
      grp.total += 1;
      if (cve.feasible) {
        grp.feasibleCounts[cve.severity] += 1;
        grp.feasibleTotal += 1;
      } else {
        grp.notFeasibleCounts[cve.severity] += 1;
        grp.notFeasibleTotal += 1;
      }
      for (const url of cve.ticketUrls) {
        if (!grp.tickets.some((tk) => tk.url === url)) {
          grp.tickets.push({ url, label: formatTicketLabel(url), cveId: cve.cveId });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const aCrit = a.feasibleCounts.CRITICAL + a.notFeasibleCounts.CRITICAL;
      const bCrit = b.feasibleCounts.CRITICAL + b.notFeasibleCounts.CRITICAL;
      if (bCrit !== aCrit) return bCrit - aCrit;
      return b.total - a.total;
    });
  }, [statusFilteredCves, severityFilter]);

  const maxServiceBarValue = useMemo(() => {
    let maxVal = 1;
    for (const grp of serviceGroups) {
      maxVal = Math.max(maxVal, grp.feasibleTotal, grp.notFeasibleTotal);
    }
    return maxVal;
  }, [serviceGroups]);

  // Graph 2: History series slicing
  const visibleHistory = useMemo(() => {
    if (historyRange === 'all') return secopsHistory;
    const limit = historyRange === '7d' ? 7 : historyRange === '14d' ? 14 : 30;
    return secopsHistory.slice(-limit);
  }, [secopsHistory, historyRange]);

  const historyChartGeometry = useMemo(() => {
    const width = 680;
    const height = 220;
    const padLeft = 36;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 30;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const maxTotal = Math.max(
      4,
      ...visibleHistory.map((h) => Math.max(h.total, h.new, h.closed))
    );
    const yMax = Math.ceil(maxTotal / 2) * 2;

    const stepX = visibleHistory.length > 1 ? innerW / (visibleHistory.length - 1) : innerW / 2;
    const points = visibleHistory.map((pt, idx) => {
      const x = visibleHistory.length === 1 ? padLeft + innerW / 2 : padLeft + idx * stepX;
      const yTotal = padTop + innerH - (pt.total / yMax) * innerH;
      const hNew = (pt.new / yMax) * innerH;
      const hClosed = (pt.closed / yMax) * innerH;
      return { ...pt, x, yTotal, hNew, hClosed };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yTotal.toFixed(1)}`)
      .join(' ');
    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
        : '';

    const yTicks = [0, Math.round(yMax / 2), yMax];

    return { width, height, padLeft, padRight, padTop, padBottom, innerW, innerH, yMax, yTicks, points, linePath, areaPath };
  }, [visibleHistory]);

  const activeHistoryPoint =
    hoveredHistoryIdx !== null && visibleHistory[hoveredHistoryIdx]
      ? visibleHistory[hoveredHistoryIdx]
      : visibleHistory[visibleHistory.length - 1] || null;

  const renderServiceIcon = (type: SecOpsCVE['serviceType']) => {
    if (type === 'infra') return <Server className="w-3.5 h-3.5 text-violet-400" />;
    if (type === 'platform') return <Layers className="w-3.5 h-3.5 text-sky-400" />;
    return <Box className="w-3.5 h-3.5 text-emerald-400" />;
  };

  const renderStackedBar = (
    counts: Record<CVESeverity, number>,
    total: number,
    isFeasible: boolean
  ) => {
    const widthPct = Math.max(0, Math.min(100, (total / maxServiceBarValue) * 100));
    return (
      <div className="flex items-center gap-2.5 flex-1">
        <div className="flex-1 h-4 bg-slate-950 border border-slate-800/80 rounded overflow-hidden flex items-center">
          {total > 0 && (
            <div
              className={`h-full flex overflow-hidden rounded-sm transition-all duration-300 ${
                isFeasible ? '' : 'opacity-70 ring-1 ring-inset ring-white/15'
              }`}
              style={{ width: `${widthPct}%` }}
            >
              {SEVERITIES.map((sev) => {
                const val = counts[sev];
                if (!val) return null;
                const segPct = (val / total) * 100;
                return (
                  <div
                    key={sev}
                    style={{ width: `${segPct}%` }}
                    title={`${sev}: ${val} (${isFeasible ? t('Faisable', 'Feasible') : t('Non faisable', 'Not feasible')})`}
                    className={`h-full ${SEVERITY_BAR_CLASS[sev]} ${
                      !isFeasible ? 'border-r border-slate-950/60' : ''
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-300 w-6 text-right">
          {total}
        </span>
      </div>
    );
  };

  return (
    <ModuleContainer id="serenity-secops">
      <div className="max-w-7xl mx-auto space-y-6 pb-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                ACTIVE
              </span>
              <a
                href="https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-secops"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono text-slate-400 hover:text-violet-300 transition-colors"
              >
                e-serenity/serenity-ops/aws//modules/serenity-secops v0.1.5
              </a>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              {t('SecOps — Triage & Suivi des CVE', 'SecOps — CVE Triage & Tracking')}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {t(
                'Sous-agent autonome serenity-agent-secops : vérification des alertes CVE Slack (OSV.dev + contexte repos) et persistance dans la table DynamoDB dédiée.',
                'Autonomous serenity-agent-secops sub-agent: verifies Slack CVE alerts (OSV.dev + repository context) and updates the dedicated CVE DynamoDB table.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 font-mono">
              <Database className="w-3.5 h-3.5 text-sky-400" />
              <span>secops-cves</span>
            </span>
            {setCurrentTab && (
              <button
                onClick={() => setCurrentTab('serenity-bot')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-400 font-medium transition-colors"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>{isBotInstalled ? 'serenity-agent-secops' : t('Activer Bot IA', 'Enable AI Bot')}</span>
              </button>
            )}
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[11px] font-medium text-slate-400 block">
              {t('CVE Actives', 'Active CVEs')}
            </span>
            <div className="flex items-baseline justify-between mt-1.5">
              <span className="text-2xl font-bold text-white tabular-nums">{kpis.activeTotal}</span>
              <span className="text-[11px] font-mono text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                {kpis.criticalHigh} {t('Crit/High', 'Crit/High')}
              </span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[11px] font-medium text-slate-400 block">
              {t('Faisables (Patchables)', 'Feasible (Patchable)')}
            </span>
            <div className="flex items-baseline justify-between mt-1.5">
              <span className="text-2xl font-bold text-emerald-400 tabular-nums">{kpis.feasibleCount}</span>
              <span className="text-[11px] font-mono text-emerald-300">
                {kpis.feasiblePct}% {t('des actives', 'of active')}
              </span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[11px] font-medium text-slate-400 block">
              {t('Non Faisables / Bloquées', 'Not Feasible / Blocked')}
            </span>
            <div className="flex items-baseline justify-between mt-1.5">
              <span className="text-2xl font-bold text-amber-400 tabular-nums">{kpis.blockedCount}</span>
              <span className="text-[11px] font-mono text-slate-400">
                {t('Sans fix / Breaking', 'No fix / Breaking')}
              </span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[11px] font-medium text-slate-400 block">
              {t('Tickets Liés / Clôturées', 'Linked Tickets / Closed')}
            </span>
            <div className="flex items-baseline justify-between mt-1.5">
              <span className="text-2xl font-bold text-sky-400 tabular-nums">{kpis.withTicketCount}</span>
              <span className="text-[11px] font-mono text-emerald-400">
                {kpis.closedCount} {t('clôturées', 'closed')}
              </span>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-slate-400 font-medium mr-1">
              <Filter className="w-3.5 h-3.5" />
              {t('Statut :', 'Status:')}
            </span>
            {(['ACTIVE', 'ALL', 'OPEN', 'IN_PROGRESS', 'MITIGATED', 'NOT_APPLICABLE', 'CLOSED'] as const).map(
              (st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition-colors ${
                    statusFilter === st
                      ? 'bg-sky-600/20 text-sky-300 border-sky-500/40'
                      : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {st === 'ACTIVE'
                    ? t('Actives', 'Active')
                    : st === 'ALL'
                    ? t('Toutes', 'All')
                    : st}
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400 font-medium mr-1">{t('Criticité :', 'Criticality:')}</span>
            {(['ALL', ...SEVERITIES] as const).map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={`px-2 py-1 rounded-lg font-mono text-[11px] border transition-colors ${
                  severityFilter === sev
                    ? 'bg-slate-800 text-white border-slate-600'
                    : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {sev === 'ALL' ? t('Toutes', 'All') : sev}
              </button>
            ))}
          </div>
        </div>

        {/* Graphs Grid: Graph 1 (By Service & Feasibility) + Graph 2 (History Over Time) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Graph 1: CVE by Service (Feasible vs Not Feasible, colored by Criticality + Ticket links) */}
          <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-sky-400" />
                  {t(
                    'CVE par Service — Faisabilité & Criticité',
                    'CVEs by Service — Feasibility & Criticality'
                  )}
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {t(
                    'Cliquez sur un service pour filtrer le registre détaillé ci-dessous.',
                    'Click a service row to filter the detailed CVE registry below.'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-mono text-slate-300">
                {SEVERITIES.map((sev) => (
                  <span key={sev} className="inline-flex items-center gap-1">
                    <span className={`w-2.5 h-2.5 rounded-sm ${SEVERITY_BAR_CLASS[sev]}`} />
                    {sev}
                  </span>
                ))}
              </div>
            </div>

            {serviceGroups.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {t(
                  'Aucune CVE ne correspond aux filtres sélectionnés.',
                  'No CVEs match the selected filters.'
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {serviceGroups.map((grp) => {
                  const isSelected = serviceFilter === grp.service;
                  return (
                    <div
                      key={grp.service}
                      onClick={() =>
                        setServiceFilter(isSelected ? 'ALL' : grp.service)
                      }
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-slate-800/80 border-sky-500/50 shadow-sm'
                          : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                          {renderServiceIcon(grp.serviceType)}
                          <span className="text-xs font-semibold text-white">
                            {grp.service}
                          </span>
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                            {grp.serviceType}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {grp.tickets.slice(0, 3).map((tk) => (
                            <a
                              key={tk.url}
                              href={tk.url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title={`${tk.cveId} — ${tk.url}`}
                              className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20 hover:bg-sky-500/20 transition-colors"
                            >
                              <span>{tk.label}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ))}
                          {grp.tickets.length > 3 && (
                            <span className="text-[10px] font-mono text-slate-400">
                              +{grp.tickets.length - 3}
                            </span>
                          )}
                          <span className="text-[11px] font-mono font-semibold text-slate-300 ml-1">
                            {grp.total} CVE
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-28 text-[11px] text-emerald-400 flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            {t('Faisable', 'Feasible')}
                          </span>
                          {renderStackedBar(grp.feasibleCounts, grp.feasibleTotal, true)}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-28 text-[11px] text-amber-400 flex items-center gap-1 shrink-0">
                            <Ban className="w-3 h-3" />
                            {t('Non faisable', 'Not feasible')}
                          </span>
                          {renderStackedBar(grp.notFeasibleCounts, grp.notFeasibleTotal, false)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Graph 2: CVE History Over Time (Total, New, Closed) */}
          <div className="xl:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-sky-400" />
                    {t('Historique des CVE', 'CVE Evolution History')}
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {t(
                      'Totales actives, nouvelles détections et clôtures par jour.',
                      'Active total, newly detected, and closed CVEs per day.'
                    )}
                  </p>
                </div>

                <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px] font-mono">
                  {(['7d', '14d', '30d', 'all'] as const).map((rng) => (
                    <button
                      key={rng}
                      onClick={() => setHistoryRange(rng)}
                      className={`px-2 py-1 rounded transition-colors ${
                        historyRange === rng
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {rng.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Point Readout + Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800/80 rounded-lg px-3 py-2 text-[11px] font-mono">
                <span className="text-slate-400">
                  {activeHistoryPoint ? activeHistoryPoint.date : '—'}
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-sky-300">
                    <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                    {t('Totales', 'Total')}: <strong>{activeHistoryPoint?.total ?? 0}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <span className="w-2 h-2 rounded-sm bg-rose-400 inline-block" />
                    {t('Nouvelles', 'New')}: <strong>{activeHistoryPoint?.new ?? 0}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <span className="w-2 h-2 rounded-sm bg-emerald-400 inline-block" />
                    {t('Clôturées', 'Closed')}: <strong>{activeHistoryPoint?.closed ?? 0}</strong>
                  </span>
                </div>
              </div>

              {/* Responsive SVG Chart */}
              {visibleHistory.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  {t(
                    'Aucun historique enregistré dans la table DynamoDB pour le moment.',
                    'No history snapshots recorded in DynamoDB yet.'
                  )}
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${historyChartGeometry.width} ${historyChartGeometry.height}`}
                    className="w-full h-56 select-none"
                    onMouseLeave={() => setHoveredHistoryIdx(null)}
                  >
                    <defs>
                      <linearGradient id="secopsTotalArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid Lines & Y-Axis Labels */}
                    {historyChartGeometry.yTicks.map((tick) => {
                      const y =
                        historyChartGeometry.padTop +
                        historyChartGeometry.innerH -
                        (tick / historyChartGeometry.yMax) * historyChartGeometry.innerH;
                      return (
                        <g key={tick}>
                          <line
                            x1={historyChartGeometry.padLeft}
                            y1={y}
                            x2={historyChartGeometry.width - historyChartGeometry.padRight}
                            y2={y}
                            stroke="#1e293b"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={historyChartGeometry.padLeft - 8}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-slate-500 text-[10px] font-mono"
                          >
                            {tick}
                          </text>
                        </g>
                      );
                    })}

                    {/* Total Active CVEs Area & Line */}
                    {historyChartGeometry.areaPath && (
                      <path d={historyChartGeometry.areaPath} fill="url(#secopsTotalArea)" />
                    )}
                    {historyChartGeometry.linePath && (
                      <path
                        d={historyChartGeometry.linePath}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* New & Closed Grouped Bars + Interactive Hover Targets */}
                    {historyChartGeometry.points.map((pt, idx) => {
                      const baseLineY = historyChartGeometry.padTop + historyChartGeometry.innerH;
                      const barW = Math.min(
                        10,
                        Math.max(4, historyChartGeometry.innerW / Math.max(visibleHistory.length * 3, 10))
                      );
                      const showLabel =
                        visibleHistory.length <= 8 ||
                        idx === 0 ||
                        idx === visibleHistory.length - 1 ||
                        idx % Math.ceil(visibleHistory.length / 6) === 0;
                      const isHovered = hoveredHistoryIdx === idx;

                      return (
                        <g
                          key={pt.date}
                          onMouseEnter={() => setHoveredHistoryIdx(idx)}
                          className="cursor-pointer"
                        >
                          {isHovered && (
                            <line
                              x1={pt.x}
                              y1={historyChartGeometry.padTop}
                              x2={pt.x}
                              y2={baseLineY}
                              stroke="#475569"
                              strokeWidth="1"
                              strokeDasharray="2 2"
                            />
                          )}

                          {/* New CVE bar */}
                          {pt.new > 0 && (
                            <rect
                              x={pt.x - barW - 1}
                              y={baseLineY - pt.hNew}
                              width={barW}
                              height={Math.max(2, pt.hNew)}
                              rx="1.5"
                              className="fill-rose-400/85"
                            />
                          )}

                          {/* Closed CVE bar */}
                          {pt.closed > 0 && (
                            <rect
                              x={pt.x + 1}
                              y={baseLineY - pt.hClosed}
                              width={barW}
                              height={Math.max(2, pt.hClosed)}
                              rx="1.5"
                              className="fill-emerald-400/85"
                            />
                          )}

                          {/* Total dot */}
                          <circle
                            cx={pt.x}
                            cy={pt.yTotal}
                            r={isHovered ? 4.5 : 3}
                            className="fill-sky-400 stroke-slate-950"
                            strokeWidth="1.5"
                          />

                          {/* Invisible wide hover target */}
                          <rect
                            x={pt.x - 16}
                            y={historyChartGeometry.padTop}
                            width={32}
                            height={historyChartGeometry.innerH}
                            fill="transparent"
                          />

                          {showLabel && (
                            <text
                              x={pt.x}
                              y={historyChartGeometry.height - 8}
                              textAnchor="middle"
                              className="fill-slate-500 text-[9px] font-mono"
                            >
                              {pt.date.slice(5)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
              <span>
                {t(
                  'Mis à jour automatiquement à chaque triage Slack par serenity-agent-secops.',
                  'Automatically updated on each Slack triage by serenity-agent-secops.'
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Detailed CVE Registry Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                {t('Registre des CVE (DynamoDB)', 'CVE Registry (DynamoDB)')}
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                ({filteredCves.length})
              </span>
              {serviceFilter !== 'ALL' && (
                <button
                  onClick={() => setServiceFilter('ALL')}
                  className="inline-flex items-center gap-1 text-[11px] font-mono bg-sky-500/15 text-sky-300 border border-sky-500/30 px-2 py-0.5 rounded-full hover:bg-sky-500/25"
                >
                  <span>{serviceFilter}</span>
                  <span>×</span>
                </button>
              )}
            </div>
            <span className="text-[11px] text-slate-400">
              {t(
                'Cliquez sur une ligne pour consulter la vérification IA et les versions.',
                'Click any row to inspect AI verification summary and versions.'
              )}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 border-b border-slate-800 text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">CVE / Package</th>
                  <th className="py-3 px-4">{t('Service', 'Service')}</th>
                  <th className="py-3 px-4">{t('Criticité', 'Criticality')}</th>
                  <th className="py-3 px-4">{t('Statut', 'Status')}</th>
                  <th className="py-3 px-4">{t('Faisabilité', 'Feasibility')}</th>
                  <th className="py-3 px-4">{t('Tickets', 'Tickets')}</th>
                  <th className="py-3 px-4 text-right">{t('Mise à jour', 'Updated')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredCves.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-slate-400">
                      {t(
                        'Aucune CVE trouvée pour les critères sélectionnés.',
                        'No CVEs found matching the selected criteria.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredCves.map((cve) => {
                    const isExpanded = expandedCveId === cve.id;
                    return (
                      <React.Fragment key={cve.id}>
                        <tr
                          onClick={() => setExpandedCveId(isExpanded ? null : cve.id)}
                          className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <div>
                                <span className="font-mono font-semibold text-white block">
                                  {cve.cveId}
                                </span>
                                {cve.packageName && (
                                  <span className="text-[11px] font-mono text-slate-400">
                                    {cve.packageName}
                                    {cve.installedVersion ? `@${cve.installedVersion}` : ''}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                              {renderServiceIcon(cve.serviceType)}
                              <span>{cve.service}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                                SEVERITY_BADGE_CLASS[cve.severity]
                              }`}
                            >
                              {cve.severity}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${
                                STATUS_BADGE_CLASS[cve.status]
                              }`}
                            >
                              {cve.status}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            {cve.feasible ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {t('Faisable', 'Feasible')}
                                {cve.fixedVersion && (
                                  <span className="text-[10px] font-mono text-slate-400 ml-1">
                                    → {cve.fixedVersion}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400">
                                <Ban className="w-3.5 h-3.5" />
                                {t('Non faisable', 'Not feasible')}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            {cve.ticketUrls.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {cve.ticketUrls.map((url) => (
                                  <a
                                    key={url}
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20 hover:bg-sky-500/20"
                                  >
                                    <span>{formatTicketLabel(url)}</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-500 font-mono">—</span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-400">
                            {cve.updatedAt.replace('T', ' ')}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-950/70">
                            <td colSpan={7} className="px-6 py-4">
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                <div className="md:col-span-2 space-y-2">
                                  <span className="text-[10px] font-mono uppercase tracking-wider text-sky-400 block">
                                    {t('Vérification IA (serenity-agent-secops)', 'AI Verification (serenity-agent-secops)')}
                                  </span>
                                  <p className="text-slate-300 leading-relaxed">
                                    {cve.verificationSummary ||
                                      t('Aucun résumé de vérification fourni.', 'No verification summary recorded.')}
                                  </p>
                                  {cve.feasibilityReason && (
                                    <p className="text-[11px] text-slate-400">
                                      <strong className="text-slate-200">
                                        {t('Faisabilité :', 'Feasibility:')}
                                      </strong>{' '}
                                      {cve.feasibilityReason}
                                    </p>
                                  )}
                                  {cve.negativeFindings && cve.negativeFindings.length > 0 && (
                                    <div className="pt-1">
                                      <span className="text-[10px] font-mono uppercase text-amber-400 block mb-1">
                                        {t('Points non vérifiés (Negative Findings)', 'Negative Findings')}
                                      </span>
                                      <ul className="list-disc list-inside text-[11px] text-slate-400 space-y-0.5">
                                        {cve.negativeFindings.map((nf, idx) => (
                                          <li key={idx}>{nf}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>

                                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-3 space-y-1.5 font-mono text-[11px]">
                                  <div className="flex justify-between">
                                    <span className="text-slate-400">Source:</span>
                                    <span className="text-slate-200">{cve.source}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-slate-400">Installed:</span>
                                    <span className="text-slate-200">{cve.installedVersion || '—'}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-slate-400">Fixed in:</span>
                                    <span className="text-emerald-400">{cve.fixedVersion || 'None'}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-slate-400">First seen:</span>
                                    <span className="text-slate-300">{cve.firstSeen.slice(0, 10) || '—'}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-slate-400">Updated by:</span>
                                    <span className="text-sky-300">{cve.updatedBy}</span>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ModuleContainer>
  );
};
