export type PipelineId = 'invoice' | 'telemetry' | 'intent';

export type OutputTab = 'cards' | 'json' | 'audit';

export type SeverityLevel = 'NORMAL' | 'WARNING' | 'CRITICAL';

export interface PresetOption {
  id: string;
  pipeline: PipelineId;
  label: string;
  shortTag: string;
  description: string;
  payload: string;
}

export interface StageTiming {
  stage: 'Ingest' | 'Normalize' | 'Validate' | 'Route';
  durationMs: number;
  detail: string;
}

export interface AuditRuleCheck {
  timestamp: string;
  stage: 'INGEST' | 'NORMALIZE' | 'VALIDATE' | 'ROUTE';
  ruleId: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  message: string;
}

export interface SimulatedWebhookDispatch {
  endpoint: string;
  method: 'POST';
  status: string;
  latencyMs: number;
  queue: string;
  payload: Record<string, unknown>;
}

// --- Pipeline 1: Invoice Innervator ---
export interface InvoiceLineItem {
  lineNumber: number;
  sku: string | null;
  description: string;
  qty: number;
  unitPrice: number;
  currency: 'USD' | 'EUR' | 'GBP';
  lineTotalOriginal: number;
  lineTotalUsd: number;
  fxRateToUsd: number;
  flags: string[];
}

export interface InvoiceAuditAlert {
  code: string;
  severity: 'WARNING' | 'CRITICAL';
  title: string;
  detail: string;
}

export interface InvoiceOutput {
  pipeline: 'invoice';
  status: 'VALIDATED' | 'REVIEW_REQUIRED' | 'BLOCKED';
  vendorName: string;
  invoiceId: string;
  poReference: string | null;
  issueDateIso: string | null;
  dueDateIso: string | null;
  primaryCurrency: 'USD' | 'EUR' | 'GBP';
  multiCurrencyDetected: boolean;
  lineItems: InvoiceLineItem[];
  computedSubtotalUsd: number;
  freightAndFeesUsd: number;
  statedTaxRatePct: number | null;
  statedTaxUsd: number;
  computedTotalUsd: number;
  statedTotalUsd: number;
  varianceUsd: number;
  alerts: InvoiceAuditAlert[];
  erpTargetPayload: {
    schema: string;
    readyForAutoPosting: boolean;
    holdReason: string | null;
  };
}

// --- Pipeline 2: Telemetry Sentinel ---
export interface TelemetryScoredRow {
  rowIndex: number;
  recordId: string;
  timestamp: string;
  entity: string;
  severity: SeverityLevel;
  anomalyCodes: string[];
  summaryMetric: string;
  reason: string;
  rawFields: Record<string, string | number>;
}

export interface TelemetryOutput {
  pipeline: 'telemetry';
  schemaDetected: 'payment-ledger' | 'supply-chain-sla' | 'api-latency' | 'generic-csv';
  totalRecords: number;
  normalCount: number;
  warningCount: number;
  criticalCount: number;
  rows: TelemetryScoredRow[];
  remediationWebhook: {
    event: string;
    severity: SeverityLevel;
    recommendedAction: string;
    targetChannel: string;
    affectedRecordIds: string[];
    triggeredAt: string;
  };
}

// --- Pipeline 3: Intent Router ---
export type UrgencyTier = 'P1' | 'P2' | 'P3' | 'P4';

export interface IntentOutput {
  pipeline: 'intent';
  senderName: string;
  senderRole: string | null;
  senderEmail: string | null;
  companyName: string;
  subject: string;
  urgency: UrgencyTier;
  urgencyLabel: string;
  sentiment: 'Negative / Urgent' | 'Positive / High-Intent' | 'Neutral';
  intentCategory: string;
  estimatedImpactTier: string;
  extractedSignals: string[];
  targetQueue: '#enterprise-escalation' | '#revops-vip' | '#automated-self-serve';
  slaResponseTarget: string;
  responseDraft: string;
}

export type InnervateStructuredOutput =
  | InvoiceOutput
  | TelemetryOutput
  | IntentOutput;

export interface InnervateResult {
  pipeline: PipelineId;
  executedAt: string;
  totalLatencyMs: number;
  manualBaselineMinutes: number;
  hoursSavedEstimate: number;
  recordsProcessed: number;
  anomaliesCaught: number;
  confidencePct: number;
  stageTimings: StageTiming[];
  auditLog: AuditRuleCheck[];
  webhookDispatch: SimulatedWebhookDispatch;
  structured: InnervateStructuredOutput;
}

export interface PipelineSessionStats {
  runs: number;
  records: number;
  anomalies: number;
  lastPresetLabel: string;
}

export interface SessionImpactState {
  totalRuns: number;
  recordsProcessed: number;
  anomaliesCaught: number;
  latestLatencyMs: number;
  manualHoursSaved: number;
  byPipeline: Record<PipelineId, PipelineSessionStats>;
}
