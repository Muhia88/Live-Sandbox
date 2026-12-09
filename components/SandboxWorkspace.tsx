'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  GitBranch,
  Link2,
  Radio,
  RotateCcw,
  ShieldCheck,
  Upload,
  Zap,
} from 'lucide-react';
import { innervatePayload, toNormalizedCsv } from '@/lib/innervate-engine';
import {
  PIPELINE_META,
  generateSimulatedTelemetryLine,
  getPresetById,
  getPresetsForPipeline,
} from '@/lib/sandbox-presets';
import type {
  InnervateResult,
  OutputTab,
  PipelineId,
  SessionImpactState,
} from '@/lib/sandbox-types';
import { BookDemoModal } from './BookDemoModal';
import { JsonViewer } from './JsonViewer';
import { Navbar } from './Navbar';
import { OutputCards } from './OutputCards';

const INITIAL_SESSION_STATE: SessionImpactState = {
  totalRuns: 0,
  recordsProcessed: 0,
  anomaliesCaught: 0,
  latestLatencyMs: 0,
  manualHoursSaved: 0,
  byPipeline: {
    invoice: { runs: 0, records: 0, anomalies: 0, lastPresetLabel: '' },
    telemetry: { runs: 0, records: 0, anomalies: 0, lastPresetLabel: '' },
    intent: { runs: 0, records: 0, anomalies: 0, lastPresetLabel: '' },
  },
};

const PIPELINE_ICONS: Record<PipelineId, React.ComponentType<{ className?: string }>> = {
  invoice: FileText,
  telemetry: Activity,
  intent: GitBranch,
};

const PIPELINE_ORDER: PipelineId[] = ['invoice', 'telemetry', 'intent'];

function resolveInitialConfig(searchParams: ReturnType<typeof useSearchParams>) {
  const paramPipeline = searchParams.get('pipeline');
  const paramPreset = searchParams.get('preset');

  const pipeline: PipelineId =
    paramPipeline === 'invoice' ||
    paramPipeline === 'telemetry' ||
    paramPipeline === 'intent'
      ? paramPipeline
      : 'invoice';

  const preset = getPresetById(
    pipeline,
    paramPipeline ? paramPreset : 'duplicate-trap'
  );
  const initialResult = innervatePayload(pipeline, preset.payload);

  return { pipeline, preset, initialResult };
}

export function SandboxWorkspace() {
  const searchParams = useSearchParams();
  const initialConfig = useMemo(
    () => resolveInitialConfig(searchParams),
    // Only evaluate initial URL deep-link once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [activePipeline, setActivePipeline] = useState<PipelineId>(
    initialConfig.pipeline
  );
  const [activePresetId, setActivePresetId] = useState<string>(
    initialConfig.preset.id
  );
  const [isCustomInput, setIsCustomInput] = useState<boolean>(false);
  const [rawInput, setRawInput] = useState<string>(initialConfig.preset.payload);
  const rawInputRef = useRef<string>(initialConfig.preset.payload);

  const [outputTab, setOutputTab] = useState<OutputTab>('cards');
  const [result, setResult] = useState<InnervateResult>(
    initialConfig.initialResult
  );
  const [sessionStats, setSessionStats] = useState<SessionImpactState>(() => {
    const initial = initialConfig.initialResult;
    const p = initialConfig.pipeline;
    return {
      totalRuns: 1,
      recordsProcessed: initial.recordsProcessed,
      anomaliesCaught: initial.anomaliesCaught,
      latestLatencyMs: initial.totalLatencyMs,
      manualHoursSaved: initial.hoursSavedEstimate,
      byPipeline: {
        invoice:
          p === 'invoice'
            ? {
                runs: 1,
                records: initial.recordsProcessed,
                anomalies: initial.anomaliesCaught,
                lastPresetLabel: initialConfig.preset.label,
              }
            : { runs: 0, records: 0, anomalies: 0, lastPresetLabel: '' },
        telemetry:
          p === 'telemetry'
            ? {
                runs: 1,
                records: initial.recordsProcessed,
                anomalies: initial.anomaliesCaught,
                lastPresetLabel: initialConfig.preset.label,
              }
            : { runs: 0, records: 0, anomalies: 0, lastPresetLabel: '' },
        intent:
          p === 'intent'
            ? {
                runs: 1,
                records: initial.recordsProcessed,
                anomalies: initial.anomaliesCaught,
                lastPresetLabel: initialConfig.preset.label,
              }
            : { runs: 0, records: 0, anomalies: 0, lastPresetLabel: '' },
      },
    };
  });

  // 4-stage micro-pipeline animation state (<300ms)
  const [stageProgress, setStageProgress] = useState<number>(4);
  const [isAnimatingRun, setIsAnimatingRun] = useState<boolean>(false);

  // Live stream toggle (Telemetry Sentinel)
  const [liveStreamActive, setLiveStreamActive] = useState<boolean>(false);
  const streamTickRef = useRef<number>(1);

  // Toast & Modal states
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [demoModalOpen, setDemoModalOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    rawInputRef.current = rawInput;
  }, [rawInput]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const syncUrlParams = useCallback(
    (pipeline: PipelineId, presetId: string | null) => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      params.set('pipeline', pipeline);
      if (presetId) {
        params.set('preset', presetId);
      } else {
        params.delete('preset');
      }
      const nextUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, '', nextUrl);
    },
    []
  );

  // Ensure initial URL reflects active deep-link parameters
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.get('pipeline')) {
      syncUrlParams(initialConfig.pipeline, initialConfig.preset.id);
    }
  }, [initialConfig.pipeline, initialConfig.preset.id, syncUrlParams]);

  const executePipeline = useCallback(
    (
      pipeline: PipelineId,
      inputText: string,
      presetLabel: string,
      animate = true
    ) => {
      const nextResult = innervatePayload(pipeline, inputText);
      setResult(nextResult);

      setSessionStats((prev) => ({
        totalRuns: prev.totalRuns + 1,
        recordsProcessed: prev.recordsProcessed + nextResult.recordsProcessed,
        anomaliesCaught: prev.anomaliesCaught + nextResult.anomaliesCaught,
        latestLatencyMs: nextResult.totalLatencyMs,
        manualHoursSaved: Number(
          (prev.manualHoursSaved + nextResult.hoursSavedEstimate).toFixed(2)
        ),
        byPipeline: {
          ...prev.byPipeline,
          [pipeline]: {
            runs: prev.byPipeline[pipeline].runs + 1,
            records:
              prev.byPipeline[pipeline].records + nextResult.recordsProcessed,
            anomalies:
              prev.byPipeline[pipeline].anomalies + nextResult.anomaliesCaught,
            lastPresetLabel: presetLabel,
          },
        },
      }));

      if (animate) {
        setIsAnimatingRun(true);
        setStageProgress(1);
        setTimeout(() => setStageProgress(2), 65);
        setTimeout(() => setStageProgress(3), 130);
        setTimeout(() => setStageProgress(4), 195);
        setTimeout(() => setIsAnimatingRun(false), 260);
      } else {
        setStageProgress(4);
      }
    },
    []
  );

  // Simulate Live Stream interval for Telemetry Sentinel
  useEffect(() => {
    if (!liveStreamActive || activePipeline !== 'telemetry') return;

    const timer = window.setInterval(() => {
      const tick = streamTickRef.current;
      streamTickRef.current += 1;

      const prevText = rawInputRef.current;
      const nextLine = generateSimulatedTelemetryLine(prevText, tick);
      const updatedText = prevText.trim()
        ? `${prevText.trim()}\n${nextLine}`
        : nextLine;
      rawInputRef.current = updatedText;

      const nextRes = innervatePayload('telemetry', updatedText);
      setRawInput(updatedText);
      setResult(nextRes);
      setSessionStats((s) => ({
        ...s,
        totalRuns: s.totalRuns + 1,
        recordsProcessed: s.recordsProcessed + 1,
        anomaliesCaught:
          s.anomaliesCaught +
          (nextRes.structured.pipeline === 'telemetry' &&
          nextRes.structured.rows[nextRes.structured.rows.length - 1]
            ?.severity !== 'NORMAL'
            ? 1
            : 0),
        latestLatencyMs: nextRes.totalLatencyMs,
        manualHoursSaved: Number((s.manualHoursSaved + 0.03).toFixed(2)),
        byPipeline: {
          ...s.byPipeline,
          telemetry: {
            runs: s.byPipeline.telemetry.runs + 1,
            records: s.byPipeline.telemetry.records + 1,
            anomalies: nextRes.anomaliesCaught,
            lastPresetLabel: 'Live Stream Buffer',
          },
        },
      }));
    }, 1200);

    return () => window.clearInterval(timer);
  }, [liveStreamActive, activePipeline]);

  const handleSelectPipeline = (pipeline: PipelineId) => {
    setLiveStreamActive(false);
    const defaultPreset = getPresetsForPipeline(pipeline)[0];
    setActivePipeline(pipeline);
    setActivePresetId(defaultPreset.id);
    setIsCustomInput(false);
    setRawInput(defaultPreset.payload);
    syncUrlParams(pipeline, defaultPreset.id);
    executePipeline(pipeline, defaultPreset.payload, defaultPreset.label, true);
  };

  const handleSelectPreset = (presetId: string) => {
    setLiveStreamActive(false);
    const preset = getPresetById(activePipeline, presetId);
    setActivePresetId(preset.id);
    setIsCustomInput(false);
    setRawInput(preset.payload);
    syncUrlParams(activePipeline, preset.id);
    executePipeline(activePipeline, preset.payload, preset.label, true);
  };

  const handleSwitchToCustomMode = () => {
    setLiveStreamActive(false);
    setIsCustomInput(true);
    syncUrlParams(activePipeline, null);
    setRawInput('');
  };

  const handleTextareaChange = (val: string) => {
    setRawInput(val);
    if (!isCustomInput) {
      setIsCustomInput(true);
      syncUrlParams(activePipeline, null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.trim()) {
        setLiveStreamActive(false);
        setIsCustomInput(true);
        setRawInput(content);
        syncUrlParams(activePipeline, null);
        executePipeline(activePipeline, content, `File: ${file.name}`, true);
        showToast(`Loaded ${file.name}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleInnervateClick = () => {
    if (!rawInput.trim()) {
      showToast('Paste or select a sample payload first');
      return;
    }
    const label = isCustomInput
      ? 'Custom Payload'
      : getPresetById(activePipeline, activePresetId).label;
    executePipeline(activePipeline, rawInput, label, true);
  };

  const handleCopyDeepLink = async () => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('pipeline', activePipeline);
    if (!isCustomInput && activePresetId) {
      url.searchParams.set('preset', activePresetId);
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('LinkedIn demo link copied to clipboard');
    } catch {
      showToast('Unable to copy link in this browser');
    }
  };

  const handleDownloadOutput = (format: 'json' | 'csv') => {
    const slug = isCustomInput ? 'custom' : activePresetId;
    const filename = `infinira-${activePipeline}-${slug}.${format}`;
    const content =
      format === 'json'
        ? JSON.stringify(result.structured, null, 2)
        : toNormalizedCsv(result);
    const mime = format === 'json' ? 'application/json' : 'text/csv';

    const blob = new Blob([content], { type: mime });
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
    showToast(`Downloaded ${filename}`);
  };

  const handleResetSession = () => {
    setLiveStreamActive(false);
    setSessionStats(INITIAL_SESSION_STATE);
    showToast('Session telemetry reset');
  };

  const presets = useMemo(
    () => getPresetsForPipeline(activePipeline),
    [activePipeline]
  );

  const lineCount = useMemo(
    () => (rawInput ? rawInput.split(/\r?\n/).length : 0),
    [rawInput]
  );

  return (
    <div className="cyber-grid-bg min-h-screen flex flex-col">
      <Navbar onOpenDemo={() => setDemoModalOpen(true)} />

      {/* Non-blocking Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-md border border-[#06B6D4]/50 bg-[#0B1120] px-4 py-2.5 text-xs font-medium text-[#F8FAFC]"
        >
          <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
          <span>{toastMessage}</span>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* Compact IDE Hero Strip */}
        <section className="flex flex-col gap-4 border-b border-[#1E293B] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="font-mono text-xs tracking-wider text-[#06B6D4]">
              THE INFINITE ERA — DIGITALIZING SYSTEMS. INNERVATING WORLDS.
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl [text-wrap:balance]">
              The Live &ldquo;Innervate&rdquo; Workflow Sandbox
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#94A3B8] sm:text-base">
              Test Infinira&apos;s deterministic workflow engine on messy vendor invoices, operational telemetry logs, or enterprise inquiries. Catch fraud, score SLA breaches, and export normalized payloads in milliseconds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyDeepLink}
              className="inline-flex items-center gap-2 rounded-md border border-[#1E293B] bg-[#0B1120] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#06B6D4] hover:text-[#22D3EE] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
            >
              <Link2 className="h-3.5 w-3.5 text-[#06B6D4]" />
              <span>Copy LinkedIn Demo Link</span>
            </button>
          </div>
        </section>

        {/* Top Module Switcher: 3 Interactive Pipelines */}
        <section aria-label="Workflow Pipeline Selector" className="mt-6">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {PIPELINE_ORDER.map((pipelineId) => {
              const meta = PIPELINE_META[pipelineId];
              const Icon = PIPELINE_ICONS[pipelineId];
              const isActive = activePipeline === pipelineId;

              return (
                <button
                  key={pipelineId}
                  type="button"
                  onClick={() => handleSelectPipeline(pipelineId)}
                  className={`flex items-start gap-3.5 rounded-lg border p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] ${
                    isActive
                      ? 'border-[#06B6D4] bg-[#0B1120] shadow-[0_0_24px_rgba(6,182,212,0.12)]'
                      : 'border-[#1E293B] bg-[#0B1120]/70 hover:border-[#334155]'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
                      isActive
                        ? 'border-[#06B6D4]/40 bg-[#06B6D4]/15 text-[#06B6D4]'
                        : 'border-[#1E293B] bg-[#080D1A] text-[#94A3B8]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          isActive ? 'text-[#F8FAFC]' : 'text-[#CBD5E1]'
                        }`}
                      >
                        {meta.name}
                      </span>
                      {isActive && (
                        <span className="font-mono text-[11px] font-medium text-[#06B6D4]">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                      {meta.shortTitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live Session Impact & "Legacy vs. Infinira" Telemetry Strip */}
        <section
          aria-label="Live Session Impact Telemetry"
          className="mt-5 rounded-lg border border-[#1E293B] bg-[#0B1120] p-4"
        >
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 tabular-nums">
            <div className="border-[#1E293B] lg:border-r lg:pr-4">
              <div className="text-xs text-[#64748B]">Records Processed</div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#F8FAFC]">
                {sessionStats.recordsProcessed}
              </div>
              <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                Across {sessionStats.totalRuns} sandbox execution
                {sessionStats.totalRuns === 1 ? '' : 's'}
              </div>
            </div>

            <div className="border-[#1E293B] lg:border-r lg:pr-4">
              <div className="text-xs text-[#64748B]">
                Anomalies &amp; Errors Caught
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#F59E0B]">
                {sessionStats.anomaliesCaught}
              </div>
              <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                Audit holds, SLA breaches &amp; P1 alerts
              </div>
            </div>

            <div className="border-[#1E293B] lg:border-r lg:pr-4">
              <div className="text-xs text-[#64748B]">Pipeline Latency</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-semibold text-[#06B6D4]">
                  {sessionStats.latestLatencyMs}ms
                </span>
                <span className="font-mono text-xs text-[#64748B]">
                  vs. {result.manualBaselineMinutes} mins manual
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#10B981]">
                Deterministic browser-native execution
              </div>
            </div>

            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs text-[#64748B]">
                  Est. Manual Hours Saved
                </div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#10B981]">
                  {sessionStats.manualHoursSaved.toFixed(2)} hrs
                </div>
                <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                  Cumulative session ROI
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetSession}
                title="Reset session counters"
                className="inline-flex items-center gap-1 rounded border border-[#1E293B] bg-[#080D1A] px-2 py-1 text-[11px] text-[#94A3B8] hover:border-[#334155] hover:text-[#F8FAFC] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </section>

        {/* Animated 4-Stage Micro-Pipeline Bar */}
        <section
          aria-label="Pipeline Execution Stages"
          className="mt-5 rounded-lg border border-[#1E293B] bg-[#0B1120] px-4 py-3"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {result.stageTimings.map((stage, idx) => {
              const stepNum = idx + 1;
              const isCompleted = stageProgress >= stepNum && !isAnimatingRun;
              const isActiveStep = isAnimatingRun && stageProgress === stepNum;

              return (
                <div
                  key={stage.stage}
                  className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 transition-colors ${
                    isActiveStep
                      ? 'border-[#06B6D4] bg-[#06B6D4]/15'
                      : isCompleted
                      ? 'border-[#10B981]/30 bg-[#080D1A]'
                      : 'border-[#1E293B] bg-[#080D1A]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
                      <span className="font-mono text-[#06B6D4]">
                        {stepNum}.
                      </span>
                      <span className="truncate">{stage.stage}</span>
                    </div>
                    <div className="truncate text-[11px] text-[#64748B]">
                      {stage.detail}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 font-mono text-xs tabular-nums shrink-0">
                    <span
                      className={
                        isActiveStep ? 'text-[#06B6D4]' : 'text-[#10B981]'
                      }
                    >
                      {stage.durationMs}ms
                    </span>
                    {!isAnimatingRun && (
                      <Check className="h-3 w-3 text-[#10B981]" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* IDE Split-Pane Workspace */}
        <section className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
          {/* LEFT PANE: Legacy Unstructured Input */}
          <div className="lg:col-span-5 flex flex-col rounded-lg border border-[#1E293B] bg-[#0B1120] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  Legacy Unstructured Input
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Select a realistic payload, upload CSV/TXT, or paste raw text
                </p>
              </div>
              {isCustomInput && (
                <span className="rounded border border-[#06B6D4]/40 bg-[#06B6D4]/10 px-2 py-0.5 font-mono text-[11px] text-[#06B6D4]">
                  Custom Input
                </span>
              )}
            </div>

            {/* Preset Buttons */}
            <div className="mt-3.5 flex flex-wrap gap-2">
              {presets.map((preset) => {
                const selected = !isCustomInput && activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] ${
                      selected
                        ? 'border-[#06B6D4] bg-[#06B6D4]/15 text-[#F8FAFC]'
                        : 'border-[#1E293B] bg-[#080D1A] text-[#94A3B8] hover:border-[#334155] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Paste, File Upload & Live Stream Controls */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSwitchToCustomMode}
                  className="inline-flex items-center gap-1.5 rounded border border-[#1E293B] bg-[#080D1A] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#06B6D4] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <span>Paste Custom Text / CSV</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,.log,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                  aria-label="Upload CSV or text file"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded border border-[#1E293B] bg-[#080D1A] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#06B6D4] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[#06B6D4]" />
                  <span>Upload .CSV / .TXT</span>
                </button>
              </div>

              {activePipeline === 'telemetry' && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={liveStreamActive}
                  onClick={() => setLiveStreamActive((prev) => !prev)}
                  className={`inline-flex items-center gap-2 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    liveStreamActive
                      ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981]'
                      : 'border-[#1E293B] bg-[#080D1A] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Radio
                    className={`h-3.5 w-3.5 ${
                      liveStreamActive ? 'animate-pulse text-[#10B981]' : ''
                    }`}
                  />
                  <span>
                    {liveStreamActive ? 'Live Stream On' : 'Simulate Live Stream'}
                  </span>
                </button>
              )}
            </div>

            {/* Raw Input Textarea */}
            <div className="mt-3 flex-1 flex flex-col">
              <textarea
                aria-label="Raw unstructured input payload"
                value={rawInput}
                spellCheck={false}
                onChange={(e) => handleTextareaChange(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleInnervateClick();
                  }
                }}
                placeholder="Paste raw invoice text, CSV telemetry rows, or an inbound enterprise email..."
                className="ide-scroll min-h-[300px] flex-1 w-full resize-y rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5 font-mono text-xs leading-relaxed text-[#E2E8F0] placeholder-[#64748B] focus:border-[#06B6D4] focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[#64748B] tabular-nums">
                <span>
                  {lineCount} lines · {rawInput.length} chars
                </span>
                <span>Shortcut: Ctrl/⌘ + Enter</span>
              </div>
            </div>

            {/* Innervate Action Button */}
            <button
              type="button"
              onClick={handleInnervateClick}
              disabled={isAnimatingRun}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#06B6D4] px-4 py-3 text-sm font-semibold text-[#060913] shadow-[0_0_24px_rgba(6,182,212,0.28)] hover:bg-[#22D3EE] disabled:opacity-75 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
            >
              <Zap className="h-4 w-4" />
              <span>{isAnimatingRun ? 'Innervating...' : 'Innervate Data'}</span>
            </button>
          </div>

          {/* RIGHT PANE: Unified System Output */}
          <div className="lg:col-span-7 flex flex-col rounded-lg border border-[#1E293B] bg-[#0B1120] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  Unified System Output
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  {PIPELINE_META[activePipeline].subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadOutput('json')}
                  className="inline-flex items-center gap-1.5 rounded border border-[#1E293B] bg-[#080D1A] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#06B6D4] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5 text-[#06B6D4]" />
                  <span>Download JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadOutput('csv')}
                  className="inline-flex items-center gap-1.5 rounded border border-[#1E293B] bg-[#080D1A] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#06B6D4] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>Download CSV</span>
                </button>
              </div>
            </div>

            {/* 3-Tab Output Switcher */}
            <div
              role="tablist"
              aria-label="Output inspection views"
              className="mt-3.5 flex flex-wrap gap-1.5 rounded-md border border-[#1E293B] bg-[#080D1A] p-1"
            >
              {(
                [
                  { id: 'cards', label: 'Structured Visual Cards' },
                  { id: 'json', label: 'Clean JSON Payload' },
                  { id: 'audit', label: 'Execution Telemetry & Audit Log' },
                ] as const
              ).map((tab) => {
                const active = outputTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setOutputTab(tab.id)}
                    className={`flex-1 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0B1120] text-[#06B6D4] border border-[#1E293B]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Panel Content */}
            <div className="mt-4 flex-1">
              {outputTab === 'cards' && (
                <OutputCards
                  result={result}
                  onDeploySimilar={() => setDemoModalOpen(true)}
                />
              )}

              {outputTab === 'json' && <JsonViewer data={result.structured} />}

              {outputTab === 'audit' && (
                <div className="space-y-4">
                  {/* Confidence & Execution Summary */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
                    <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5">
                      <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                        <span>Engine Confidence</span>
                      </div>
                      <div className="mt-1 font-mono text-lg font-semibold text-[#10B981]">
                        {result.confidencePct}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5">
                      <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                        <Clock className="h-3.5 w-3.5 text-[#06B6D4]" />
                        <span>Total Pipeline Time</span>
                      </div>
                      <div className="mt-1 font-mono text-lg font-semibold text-[#06B6D4]">
                        {result.totalLatencyMs}ms
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5">
                      <div className="text-xs text-[#64748B]">
                        Downstream Target
                      </div>
                      <div className="mt-1 truncate font-mono text-sm font-semibold text-[#F8FAFC]">
                        {result.webhookDispatch.queue}
                      </div>
                    </div>
                  </div>

                  {/* Step-by-Step Audit Log */}
                  <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] overflow-hidden">
                    <div className="border-b border-[#1E293B] bg-[#0B1120] px-4 py-2.5 font-mono text-xs text-[#94A3B8]">
                      Deterministic Rule Checks ({result.auditLog.length})
                    </div>
                    <div className="divide-y divide-[#1E293B]">
                      {result.auditLog.map((entry, idx) => (
                        <div
                          key={`${entry.ruleId}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`font-mono font-semibold shrink-0 ${
                                entry.status === 'PASS'
                                  ? 'text-[#10B981]'
                                  : entry.status === 'WARN'
                                  ? 'text-[#F59E0B]'
                                  : 'text-[#EF4444]'
                              }`}
                            >
                              [{entry.status}]
                            </span>
                            <span className="font-mono text-[#06B6D4] shrink-0">
                              {entry.ruleId}
                            </span>
                            <span className="text-[#E2E8F0] truncate">
                              {entry.message}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-[#64748B] tabular-nums shrink-0">
                            {entry.stage} · {entry.timestamp}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Simulated Downstream Webhook Trace */}
                  <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5 font-mono text-xs">
                      <span className="text-[#F8FAFC]">
                        {result.webhookDispatch.method}{' '}
                        <span className="text-[#06B6D4]">
                          {result.webhookDispatch.endpoint}
                        </span>
                      </span>
                      <span className="text-[#10B981] tabular-nums">
                        {result.webhookDispatch.status} ·{' '}
                        {result.webhookDispatch.latencyMs}ms
                      </span>
                    </div>
                    <pre className="ide-scroll mt-3 max-h-40 overflow-auto font-mono text-xs text-[#94A3B8]">
                      {JSON.stringify(result.webhookDispatch.payload, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-10 border-t border-[#1E293B] bg-[#060913]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 text-xs text-[#94A3B8] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span className="font-semibold text-[#F8FAFC]">Infinira</span>
            <span className="mx-2 text-[#334155]">·</span>
            <span>
              The Infinite Era — Digitalizing Systems. Innervating Worlds.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="https://infinira.org/"
              className="hover:text-[#F8FAFC] transition-colors"
            >
              infinira.org
            </a>
            <a
              href="mailto:hello@infinira.org"
              className="font-mono text-[#06B6D4] hover:text-[#22D3EE] transition-colors"
            >
              hello@infinira.org
            </a>
          </div>
        </div>
      </footer>

      <BookDemoModal
        isOpen={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        activePipeline={activePipeline}
        sessionStats={sessionStats}
      />
    </div>
  );
}
