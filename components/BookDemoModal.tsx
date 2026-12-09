'use client';

import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Mail, X } from 'lucide-react';
import { PIPELINE_META } from '@/lib/sandbox-presets';
import type { PipelineId, SessionImpactState } from '@/lib/sandbox-types';

interface BookDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  activePipeline: PipelineId;
  sessionStats: SessionImpactState;
}

const BOTTLENECKS = [
  'ERP & Invoice Reconciliation',
  'Real-Time Ops & SLA Monitoring',
  'Enterprise Support & Lead Routing',
  'Full Multi-System Digitalization',
] as const;

export function BookDemoModal({
  isOpen,
  onClose,
  activePipeline,
  sessionStats,
}: BookDemoModalProps) {
  const [workEmail, setWorkEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [bottleneckOverride, setBottleneckOverride] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const defaultBottleneck =
    activePipeline === 'invoice'
      ? BOTTLENECKS[0]
      : activePipeline === 'telemetry'
      ? BOTTLENECKS[1]
      : BOTTLENECKS[2];
  const bottleneck = bottleneckOverride ?? defaultBottleneck;

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const testedPipelines = (Object.keys(sessionStats.byPipeline) as PipelineId[]).filter(
    (id) => sessionStats.byPipeline[id].runs > 0
  );

  const briefText = [
    `INFINIRA ARCHITECTURE BRIEF`,
    `Company: ${companyName.trim() || 'Not specified'}`,
    `Work Email: ${workEmail.trim()}`,
    `Primary Bottleneck: ${bottleneck}`,
    `Tested Sandbox Modules: ${
      testedPipelines.length > 0
        ? testedPipelines
            .map(
              (id) =>
                `${PIPELINE_META[id].name} (${sessionStats.byPipeline[id].runs} runs, ${sessionStats.byPipeline[id].anomalies} caught)`
            )
            .join(' | ')
        : PIPELINE_META[activePipeline].name
    }`,
    `Session Telemetry: ${sessionStats.recordsProcessed} records processed, ${sessionStats.anomaliesCaught} anomalies caught, ${sessionStats.manualHoursSaved.toFixed(
      2
    )} manual hrs saved (${sessionStats.latestLatencyMs}ms avg latency)`,
  ].join('\n');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = workEmail.trim();
    const trimmedCompany = companyName.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid work email address.');
      return;
    }
    if (!trimmedCompany) {
      setErrorMsg('Please enter your company or organization name.');
      return;
    }

    setErrorMsg(null);
    setSubmitted(true);
  };

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(briefText);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      setCopiedBrief(false);
    }
  };

  const mailtoHref = `mailto:hello@infinira.org?subject=${encodeURIComponent(
    `Infinira Architecture Review — ${companyName.trim() || 'Enterprise Sandbox'}`
  )}&body=${encodeURIComponent(briefText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060913]/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-lg border border-[#1E293B] bg-[#0B1120] p-6 text-[#F8FAFC]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#1E293B] pb-4">
          <div>
            <div className="font-mono text-xs text-[#06B6D4]">
              INFINIRA SOLUTIONS ARCHITECTURE
            </div>
            <h2 id="demo-modal-title" className="mt-1 text-lg font-semibold">
              {submitted
                ? 'Pre-Qualified Architecture Brief Ready'
                : 'Deploy a Similar Production Pipeline'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded border border-[#1E293B] bg-[#080D1A] p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Verified Sandbox Context Summary */}
        <div className="mt-4 rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Verified Sandbox Context Attached</span>
            <span className="font-mono text-[#10B981] tabular-nums">
              {sessionStats.latestLatencyMs}ms latency
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-[#E2E8F0] tabular-nums">
            <span>
              Modules:{' '}
              <strong className="text-[#06B6D4]">
                {testedPipelines.length > 0
                  ? testedPipelines.map((id) => PIPELINE_META[id].name).join(', ')
                  : PIPELINE_META[activePipeline].name}
              </strong>
            </span>
            <span>Records: {sessionStats.recordsProcessed}</span>
            <span>Caught: {sessionStats.anomaliesCaught}</span>
            <span>Saved: {sessionStats.manualHoursSaved.toFixed(2)}h</span>
          </div>
        </div>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="demo-work-email"
                className="block text-xs font-medium text-[#94A3B8]"
              >
                Work Email
              </label>
              <input
                id="demo-work-email"
                type="email"
                required
                placeholder="name@company.com"
                value={workEmail}
                onChange={(e) => setWorkEmail(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#1E293B] bg-[#080D1A] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#06B6D4] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="demo-company"
                className="block text-xs font-medium text-[#94A3B8]"
              >
                Company Name
              </label>
              <input
                id="demo-company"
                type="text"
                required
                placeholder="Meridian Logistics"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#1E293B] bg-[#080D1A] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#06B6D4] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="demo-bottleneck"
                className="block text-xs font-medium text-[#94A3B8]"
              >
                Primary System Bottleneck
              </label>
              <select
                id="demo-bottleneck"
                value={bottleneck}
                onChange={(e) => setBottleneckOverride(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#1E293B] bg-[#080D1A] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#06B6D4] focus:outline-none"
              >
                {BOTTLENECKS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-[#EF4444]">{errorMsg}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-[#64748B]">
                Direct engineering response via hello@infinira.org
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-[#1E293B] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-[#06B6D4] px-4 py-2 text-xs font-semibold text-[#060913] hover:bg-[#22D3EE] transition-colors cursor-pointer"
                >
                  Generate Architecture Brief
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[#10B981]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Sandbox telemetry compiled for {companyName} ({workEmail})
              </span>
            </div>

            <pre className="ide-scroll max-h-48 overflow-auto rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5 font-mono text-xs leading-relaxed text-[#E2E8F0]">
              {briefText}
            </pre>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] underline underline-offset-4 cursor-pointer"
              >
                Edit details
              </button>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#1E293B] bg-[#080D1A] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#06B6D4] cursor-pointer"
                >
                  {copiedBrief ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      <span className="text-[#10B981]">Brief Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Architecture Brief</span>
                    </>
                  )}
                </button>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#06B6D4] px-4 py-2 text-xs font-semibold text-[#060913] hover:bg-[#22D3EE] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Send to hello@infinira.org</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
