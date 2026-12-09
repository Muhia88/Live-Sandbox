'use client';

import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  ShieldAlert,
  Webhook,
} from 'lucide-react';
import type {
  InnervateResult,
  IntentOutput,
  InvoiceOutput,
  SeverityLevel,
  TelemetryOutput,
} from '@/lib/sandbox-types';

interface OutputCardsProps {
  result: InnervateResult;
  onDeploySimilar: () => void;
}

function StatusBadge({
  tone,
  label,
}: {
  tone: 'emerald' | 'amber' | 'crimson' | 'cyan';
  label: string;
}) {
  const styles = {
    emerald:
      'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]',
    amber:
      'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]',
    crimson:
      'border-[#EF4444]/35 bg-[#EF4444]/10 text-[#EF4444]',
    cyan:
      'border-[#06B6D4]/35 bg-[#06B6D4]/10 text-[#06B6D4]',
  }[tone];

  const Icon =
    tone === 'emerald'
      ? CheckCircle2
      : tone === 'amber'
      ? AlertTriangle
      : tone === 'crimson'
      ? AlertOctagon
      : Webhook;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-xs font-medium whitespace-nowrap shrink-0 ${styles}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function InvoiceCards({ data }: { data: InvoiceOutput }) {
  const statusTone =
    data.status === 'VALIDATED'
      ? 'emerald'
      : data.status === 'REVIEW_REQUIRED'
      ? 'amber'
      : 'crimson';

  return (
    <div className="space-y-5">
      {/* Header Summary Strip */}
      <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E293B] pb-3.5">
          <div>
            <div className="text-xs text-[#94A3B8]">Normalized Vendor Entity</div>
            <h3 className="mt-0.5 text-base font-semibold text-[#F8FAFC]">
              {data.vendorName}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-[#94A3B8] tabular-nums">
              <span>{data.invoiceId}</span>
              {data.poReference && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>PO: {data.poReference}</span>
                </>
              )}
              {data.issueDateIso && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Issued {data.issueDateIso}</span>
                </>
              )}
              {data.dueDateIso && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Due {data.dueDateIso}</span>
                </>
              )}
            </div>
          </div>
          <StatusBadge tone={statusTone} label={data.status.replace('_', ' ')} />
        </div>

        {/* Reconciliation Math Row */}
        <div className="mt-3.5 grid grid-cols-2 gap-4 sm:grid-cols-4 tabular-nums">
          <div>
            <div className="text-xs text-[#64748B]">Computed Subtotal</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#F8FAFC]">
              ${data.computedSubtotalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Tax & Fees</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#F8FAFC]">
              ${(data.statedTaxUsd + data.freightAndFeesUsd).toLocaleString('en-US', {
                minimumFractionDigits: 2,
              })}
              {data.statedTaxRatePct !== null && (
                <span className="ml-1 text-xs font-normal text-[#94A3B8]">
                  ({data.statedTaxRatePct}%)
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Stated Total</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#F8FAFC]">
              ${data.statedTotalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Audit Variance</div>
            <div
              className={`mt-0.5 font-mono text-sm font-semibold ${
                Math.abs(data.varianceUsd) > 0.05
                  ? 'text-[#EF4444]'
                  : 'text-[#10B981]'
              }`}
            >
              {data.varianceUsd >= 0 ? '+' : '-'}$
              {Math.abs(data.varianceUsd).toLocaleString('en-US', {
                minimumFractionDigits: 2,
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Audit Alerts */}
      {data.alerts.length > 0 ? (
        <div className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Automated Audit Findings ({data.alerts.length})
          </div>
          {data.alerts.map((alert) => {
            const isCrit = alert.severity === 'CRITICAL';
            return (
              <div
                key={alert.code + alert.title}
                className={`rounded-lg border p-3.5 ${
                  isCrit
                    ? 'border-[#EF4444]/40 bg-[#EF4444]/10'
                    : 'border-[#F59E0B]/40 bg-[#F59E0B]/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isCrit ? (
                      <ShieldAlert className="h-4 w-4 shrink-0 text-[#EF4444]" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                    )}
                    <span
                      className={`text-sm font-semibold ${
                        isCrit ? 'text-[#FCA5A5]' : 'text-[#FCD34D]'
                      }`}
                    >
                      {alert.title}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#94A3B8]">
                    {alert.code}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#E2E8F0]">
                  {alert.detail}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 p-3.5 text-xs text-[#A7F3D0]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>
            All line items, tax rates, and ERP ledger guards passed cleanly. Ready for automatic posting.
          </span>
        </div>
      )}

      {/* Normalized Line-Item Table */}
      <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] overflow-hidden">
        <div className="border-b border-[#1E293B] bg-[#0B1120] px-4 py-2.5 text-xs font-medium text-[#94A3B8]">
          Normalized ERP Line Items ({data.lineItems.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-[#1E293B] text-[#64748B] font-mono">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">SKU</th>
                <th className="px-3.5 py-2.5 font-medium">Description</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Qty</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Unit</th>
                <th className="px-3.5 py-2.5 font-medium text-right">USD Norm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {data.lineItems.map((item) => (
                <tr key={item.lineNumber} className="hover:bg-[#0B1120]/60">
                  <td className="px-3.5 py-2.5 font-mono whitespace-nowrap">
                    {item.sku ? (
                      <span className="text-[#06B6D4]">{item.sku}</span>
                    ) : (
                      <span className="text-[#F59E0B]">MISSING</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-[#F8FAFC]">
                    <div>{item.description}</div>
                    {item.flags.length > 0 && (
                      <div className="mt-0.5 font-mono text-[11px] text-[#F59E0B]">
                        {item.flags.join(' · ')}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-[#94A3B8]">
                    {item.qty}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-[#94A3B8] whitespace-nowrap">
                    {item.currency} {item.unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono font-medium text-[#F8FAFC] whitespace-nowrap">
                    ${item.lineTotalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TelemetryCards({ data }: { data: TelemetryOutput }) {
  const sevTone = (sev: SeverityLevel) =>
    sev === 'CRITICAL' ? 'crimson' : sev === 'WARNING' ? 'amber' : 'emerald';

  return (
    <div className="space-y-5">
      {/* Batch Summary */}
      <div className="grid grid-cols-3 gap-3 tabular-nums">
        <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5">
          <div className="text-xs text-[#64748B]">Normal Events</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#10B981]">
            {data.normalCount}
          </div>
        </div>
        <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5">
          <div className="text-xs text-[#64748B]">Warnings</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#F59E0B]">
            {data.warningCount}
          </div>
        </div>
        <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-3.5">
          <div className="text-xs text-[#64748B]">Critical Breaches</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#EF4444]">
            {data.criticalCount}
          </div>
        </div>
      </div>

      {/* Scored Event Table */}
      <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#0B1120] px-4 py-2.5 text-xs text-[#94A3B8]">
          <span>Scored Telemetry Stream ({data.totalRecords} records)</span>
          <span className="font-mono text-[#06B6D4]">{data.schemaDetected}</span>
        </div>
        <div className="ide-scroll max-h-[290px] overflow-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="sticky top-0 border-b border-[#1E293B] bg-[#0B1120] font-mono text-[#64748B]">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Record</th>
                <th className="px-3.5 py-2.5 font-medium">Severity</th>
                <th className="px-3.5 py-2.5 font-medium">Metrics</th>
                <th className="px-3.5 py-2.5 font-medium">Diagnosis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {data.rows.map((row) => (
                <tr key={`${row.rowIndex}-${row.recordId}`} className="hover:bg-[#0B1120]/70">
                  <td className="px-3.5 py-2.5 font-mono whitespace-nowrap">
                    <div className="text-[#F8FAFC]">{row.recordId}</div>
                    <div className="text-[11px] text-[#64748B]">{row.entity}</div>
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <StatusBadge tone={sevTone(row.severity)} label={row.severity} />
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[#94A3B8] whitespace-nowrap">
                    {row.summaryMetric}
                  </td>
                  <td className="px-3.5 py-2.5 text-[#E2E8F0]">
                    {row.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Remediation Webhook Card */}
      <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
            <Webhook className="h-4 w-4 text-[#06B6D4]" />
            <span>Automated Remediation Webhook</span>
          </div>
          <StatusBadge
            tone={sevTone(data.remediationWebhook.severity)}
            label={data.remediationWebhook.recommendedAction}
          />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 font-mono text-xs text-[#94A3B8] sm:grid-cols-2">
          <div>
            Channel:{' '}
            <span className="text-[#06B6D4]">
              {data.remediationWebhook.targetChannel}
            </span>
          </div>
          <div>
            Affected IDs:{' '}
            <span className="text-[#F8FAFC]">
              {data.remediationWebhook.affectedRecordIds.length > 0
                ? data.remediationWebhook.affectedRecordIds.join(', ')
                : 'None'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function IntentCards({ data }: { data: IntentOutput }) {
  const [copiedDraft, setCopiedDraft] = useState(false);

  const urgencyTone =
    data.urgency === 'P1'
      ? 'crimson'
      : data.urgency === 'P2'
      ? 'amber'
      : data.urgency === 'P3'
      ? 'cyan'
      : 'emerald';

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(data.responseDraft);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 1800);
    } catch {
      setCopiedDraft(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Routing Header */}
      <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E293B] pb-3.5">
          <div>
            <div className="text-xs text-[#94A3B8]">
              {data.companyName}
              {data.senderRole ? ` · ${data.senderRole}` : ''}
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-[#F8FAFC]">
              {data.senderName}
            </h3>
            <p className="mt-1 text-xs text-[#94A3B8]">{data.subject}</p>
          </div>
          <StatusBadge tone={urgencyTone} label={data.urgencyLabel} />
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <div className="text-xs text-[#64748B]">Target Queue</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#06B6D4]">
              {data.targetQueue}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">SLA Commitment</div>
            <div className="mt-0.5 text-sm font-medium text-[#F8FAFC]">
              {data.slaResponseTarget}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Intent & Sentiment</div>
            <div className="mt-0.5 text-sm text-[#E2E8F0]">
              {data.intentCategory} · <span className="text-[#94A3B8]">{data.sentiment}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Impact Tier</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#10B981]">
              {data.estimatedImpactTier}
            </div>
          </div>
        </div>

        {data.extractedSignals.length > 0 && (
          <div className="mt-3 border-t border-[#1E293B] pt-3 text-xs text-[#94A3B8]">
            Extracted Signals:{' '}
            <span className="font-mono text-[#F8FAFC]">
              {data.extractedSignals.join(' · ')}
            </span>
          </div>
        )}
      </div>

      {/* Response Draft */}
      <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#0B1120] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#F8FAFC]">
            <Mail className="h-3.5 w-3.5 text-[#06B6D4]" />
            <span>Auto-Composed Response Draft</span>
          </div>
          <button
            type="button"
            onClick={handleCopyDraft}
            className="inline-flex items-center gap-1.5 rounded border border-[#1E293B] bg-[#080D1A] px-2.5 py-1 text-xs font-medium text-[#F8FAFC] hover:border-[#06B6D4] hover:text-[#06B6D4] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
          >
            {copiedDraft ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                <span className="text-[#10B981]">Copied Draft</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Draft</span>
              </>
            )}
          </button>
        </div>
        <pre className="whitespace-pre-wrap p-4 font-sans text-xs leading-relaxed text-[#E2E8F0]">
          {data.responseDraft}
        </pre>
      </div>
    </div>
  );
}

export function OutputCards({ result, onDeploySimilar }: OutputCardsProps) {
  const s = result.structured;

  return (
    <div className="space-y-5">
      {s.pipeline === 'invoice' && <InvoiceCards data={s} />}
      {s.pipeline === 'telemetry' && <TelemetryCards data={s} />}
      {s.pipeline === 'intent' && <IntentCards data={s} />}

      {/* Context-aware Deploy Similar CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E293B] bg-[#080D1A] px-4 py-3">
        <div className="text-xs text-[#94A3B8]">
          Processed in{' '}
          <span className="font-mono font-semibold text-[#06B6D4] tabular-nums">
            {result.totalLatencyMs}ms
          </span>{' '}
          vs. {result.manualBaselineMinutes} mins manual handoff
        </div>
        <button
          type="button"
          onClick={onDeploySimilar}
          className="inline-flex items-center gap-1.5 rounded border border-[#06B6D4]/50 bg-[#06B6D4]/10 px-3 py-1.5 text-xs font-semibold text-[#22D3EE] hover:bg-[#06B6D4] hover:text-[#060913] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
        >
          <span>Deploy Similar Pipeline</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
