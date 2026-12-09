import { PIPELINE_META } from './sandbox-presets';
import type {
  AuditRuleCheck,
  InnervateResult,
  IntentOutput,
  InvoiceAuditAlert,
  InvoiceLineItem,
  InvoiceOutput,
  PipelineId,
  SeverityLevel,
  StageTiming,
  TelemetryOutput,
  TelemetryScoredRow,
  UrgencyTier,
} from './sandbox-types';

const FX_TO_USD: Record<'USD' | 'EUR' | 'GBP', number> = {
  USD: 1.0,
  EUR: 1.08,
  GBP: 1.27,
};

const SETTLED_LEDGER_IDS = new Set([
  'INV-2026-08841',
  'PO-44810-DUP',
  'INV-2025-77410',
]);

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function normalizeDateToIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const months: Record<string, string> = {
    jan: '01',
    feb: '02',
    mar: '03',
    apr: '04',
    may: '05',
    jun: '06',
    jul: '07',
    aug: '08',
    sep: '09',
    oct: '10',
    nov: '11',
    dec: '12',
  };

  const monthMatch = trimmed.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/i
  );
  if (monthMatch) {
    const mm = months[monthMatch[1].slice(0, 3).toLowerCase()];
    const dd = monthMatch[2].padStart(2, '0');
    return `${monthMatch[3]}-${mm}-${dd}`;
  }

  const slashMatch = trimmed.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const yyyy = slashMatch[3];
    // Handle DD/MM/YYYY if first > 12, otherwise interpret standard MM/DD/YYYY unless context is DD/MM
    if (first > 12) {
      return `${yyyy}-${String(second).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
    }
    return `${yyyy}-${String(first).padStart(2, '0')}-${String(second).padStart(2, '0')}`;
  }

  return trimmed;
}

function detectCurrency(text: string): 'USD' | 'EUR' | 'GBP' {
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  return 'USD';
}

function parseMoneyNumber(raw: string): number {
  const cleaned = raw.replace(/[,$\s€£]/g, '');
  const val = Number.parseFloat(cleaned);
  return Number.isFinite(val) ? val : 0;
}

// ============================================================================
// PIPELINE 1: INVOICE INNERVATOR
// ============================================================================
export function parseInvoicePayload(rawInput: string): {
  output: InvoiceOutput;
  auditChecks: AuditRuleCheck[];
} {
  const lines = rawInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const nowTs = new Date().toISOString().slice(11, 23);
  const auditChecks: AuditRuleCheck[] = [];

  // Extract Vendor
  let vendorName = 'Unidentified Vendor';
  const explicitVendor = rawInput.match(/Vendor\s*:\s*([^\n|]+)/i);
  if (explicitVendor) {
    vendorName = explicitVendor[1].trim();
  } else if (lines.length > 0) {
    const firstLine = lines[0]
      .replace(/^Fwd:\s*/i, '')
      .replace(/--\s*URGENT.*$/i, '')
      .trim();
    if (!/^(invoice|po|date|ref|item|sku)/i.test(firstLine)) {
      vendorName = firstLine;
    }
  }

  // Extract Invoice / PO IDs
  const invMatch = rawInput.match(
    /(?:INVOICE\s*(?:NO|#)?|INV)\s*[:#]?\s*([A-Z]{2,5}-\d{4}-\d+|[A-Z0-9-]{6,})/i
  );
  const poMatch = rawInput.match(
    /(?:PO\s*(?:REF|#|NO)?|Linked\s*PO|Ref)\s*[:#]?\s*(PO-[A-Z0-9-]+)/i
  );

  const invoiceId = invMatch ? invMatch[1].toUpperCase() : poMatch ? poMatch[1].toUpperCase() : 'INV-UNSPECIFIED';
  const poReference = poMatch ? poMatch[1].toUpperCase() : null;

  // Dates
  const dateMatch = rawInput.match(
    /(?:Date|Issued)\s*:\s*([A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{4}-\d{2}-\d{2})/i
  );
  const dueMatch = rawInput.match(
    /Due\s*:\s*([A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{4}-\d{2}-\d{2})/i
  );
  const issueDateIso = normalizeDateToIso(dateMatch?.[1] ?? null);
  const dueDateIso = normalizeDateToIso(dueMatch?.[1] ?? null);

  // Extract Line Items
  const lineItems: InvoiceLineItem[] = [];
  const summaryKeywords =
    /^(subtotal|tax|freight\s*insurance|total|expedite|note:|bill\s*to|terms|date:|issued:|vendor:|ref:|invoice|linked\s*po)/i;

  for (const line of lines) {
    if (summaryKeywords.test(line)) continue;

    // Pattern A: Structured pipe/bullet lines with Qty & Unit & Total
    const qtyMatch = line.match(/(?:Qty\s*[:=]\s*|\b)(\d+)\s*(?:pcs\s*x|x|×|units?)?/i);
    const hasCurrencyOrPrice = /[$€£]\s*[\d,]+(?:\.\d{1,2})?/.test(line);

    if (hasCurrencyOrPrice && !/^Fwd:/i.test(line)) {
      const currency = detectCurrency(line);
      const fxRate = FX_TO_USD[currency];
      const moneyMatches = [
        ...line.matchAll(/([$€£]\s*[\d,]+(?:\.\d{1,2})?)/g),
      ].map((m) => parseMoneyNumber(m[1]));

      // Extract SKU
      const skuMatch = line.match(/SKU\s*[:#]?\s*([A-Z0-9-]{4,})/i);
      const noSkuFlag = /\(NO SKU\)/i.test(line) || !skuMatch;
      const sku = skuMatch ? skuMatch[1].toUpperCase() : null;

      // Determine qty, unitPrice, lineTotal
      let qty = 1;
      let unitPrice = 0;
      let lineTotalOriginal = 0;

      const explicitQty = line.match(/Qty\s*[:=]\s*(\d+)/i);
      const pcsQty = line.match(/(\d+)\s*(?:pcs\s*)?[x×@]/i);
      if (explicitQty) {
        qty = Number.parseInt(explicitQty[1], 10);
      } else if (pcsQty) {
        qty = Number.parseInt(pcsQty[1], 10);
      }

      if (moneyMatches.length >= 2) {
        unitPrice = moneyMatches[0];
        lineTotalOriginal = moneyMatches[moneyMatches.length - 1];
      } else if (moneyMatches.length === 1) {
        unitPrice = moneyMatches[0];
        lineTotalOriginal = round2(qty * unitPrice);
      }

      // Clean description
      const desc = line
        .replace(/^\d+\.\s*/, '')
        .replace(/^[-•*]\s*/, '')
        .replace(/\[?SKU\s*[:#]?\s*[A-Z0-9-]+\]?/gi, '')
        .replace(/\(NO SKU\)/gi, '')
        .split('|')[0]
        .replace(/\b\d+\s*(?:pcs\s*)?[x×@].*$/i, '')
        .trim();

      const flags: string[] = [];
      if (noSkuFlag) flags.push('MISSING_SKU');
      if (currency !== 'USD') flags.push(`FX_${currency}_CONVERTED`);

      if (unitPrice > 0 || lineTotalOriginal > 0) {
        const expectedOriginal = round2(qty * unitPrice);
        if (Math.abs(expectedOriginal - lineTotalOriginal) > 0.05) {
          flags.push('LINE_MATH_MISMATCH');
        }
        lineItems.push({
          lineNumber: lineItems.length + 1,
          sku,
          description: desc || `Line Item ${lineItems.length + 1}`,
          qty,
          unitPrice,
          currency,
          lineTotalOriginal,
          lineTotalUsd: round2(lineTotalOriginal * fxRate),
          fxRateToUsd: fxRate,
          flags,
        });
      }
      continue;
    }

    // Pattern B: Custom CSV line item (Description, Qty, UnitPrice[, LineTotal])
    const csvParts = line.split(',').map((p) => p.trim());
    if (
      csvParts.length >= 3 &&
      !/^(item|description|sku|product)/i.test(csvParts[0]) &&
      !Number.isNaN(Number(csvParts[1])) &&
      !Number.isNaN(Number(csvParts[2].replace(/[$€£]/g, '')))
    ) {
      const currency = detectCurrency(line);
      const fxRate = FX_TO_USD[currency];
      const qty = Number.parseFloat(csvParts[1]);
      const unitPrice = parseMoneyNumber(csvParts[2]);
      const lineTotalOriginal =
        csvParts[3] !== undefined && csvParts[3] !== ''
          ? parseMoneyNumber(csvParts[3])
          : round2(qty * unitPrice);

      const flags: string[] = ['CSV_PARSED'];
      if (Math.abs(round2(qty * unitPrice) - lineTotalOriginal) > 0.05) {
        flags.push('LINE_MATH_MISMATCH');
      }
      lineItems.push({
        lineNumber: lineItems.length + 1,
        sku: null,
        description: csvParts[0],
        qty,
        unitPrice,
        currency,
        lineTotalOriginal,
        lineTotalUsd: round2(lineTotalOriginal * fxRate),
        fxRateToUsd: fxRate,
        flags,
      });
    }
  }

  // Fallback if user pasted simple freeform amount text
  if (lineItems.length === 0) {
    const anyAmounts = [...rawInput.matchAll(/([$€£]?\s*[\d,]+\.\d{2})/g)].map((m) =>
      parseMoneyNumber(m[1])
    );
    if (anyAmounts.length > 0) {
      const amt = anyAmounts[0];
      const currency = detectCurrency(rawInput);
      lineItems.push({
        lineNumber: 1,
        sku: null,
        description: 'Unstructured Freeform Line Entry',
        qty: 1,
        unitPrice: amt,
        currency,
        lineTotalOriginal: amt,
        lineTotalUsd: round2(amt * FX_TO_USD[currency]),
        fxRateToUsd: FX_TO_USD[currency],
        flags: ['MISSING_SKU', 'UNSTRUCTURED_FALLBACK'],
      });
    }
  }

  const currencies = new Set(lineItems.map((i) => i.currency));
  const multiCurrencyDetected = currencies.size > 1;
  const primaryCurrency: 'USD' | 'EUR' | 'GBP' = multiCurrencyDetected
    ? 'USD'
    : lineItems[0]?.currency ?? detectCurrency(rawInput);

  const computedSubtotalUsd = round2(
    lineItems.reduce((acc, item) => acc + item.lineTotalUsd, 0)
  );

  // Extract Freight / Insurance
  const freightMatch = rawInput.match(
    /(?:Freight(?:\s*Insurance)?|Shipping|Delivery Fee)\s*:\s*([$€£]?\s*[\d,]+(?:\.\d{1,2})?)/i
  );
  const freightAndFeesUsd = freightMatch ? parseMoneyNumber(freightMatch[1]) : 0;

  // Extract Tax rate & stated tax
  const taxRateMatch = rawInput.match(
    /(?:Tax(?:\s*Rate)?|Handling\s*&\s*Tax)\s*(?:\(|:)?\s*(\d+(?:\.\d+)?)\s*%/i
  );
  const statedTaxRatePct = taxRateMatch ? Number.parseFloat(taxRateMatch[1]) : null;

  const statedTaxLineMatch = rawInput.match(
    /(?:Tax|Handling\s*&\s*Tax)[^:\n]*:\s*([$€£]?\s*[\d,]+(?:\.\d{1,2})?)/i
  );
  const statedTaxUsd = statedTaxLineMatch
    ? parseMoneyNumber(statedTaxLineMatch[1])
    : statedTaxRatePct !== null
    ? round2(computedSubtotalUsd * (statedTaxRatePct / 100))
    : 0;

  const computedTotalUsd = round2(
    computedSubtotalUsd + freightAndFeesUsd + statedTaxUsd
  );

  // Extract Stated Total
  const totalMatch = rawInput.match(
    /(?:TOTAL\s*(?:DUE|PAYABLE)|Stated\s*Consolidated\s*Total|Grand\s*Total|Total\s*Amount)\s*:\s*([$€£]?\s*[\d,]+(?:\.\d{1,2})?)/i
  );
  const statedTotalUsd = totalMatch
    ? parseMoneyNumber(totalMatch[1])
    : computedTotalUsd;

  const varianceUsd = round2(statedTotalUsd - computedTotalUsd);

  // Run Deterministic Audit Checks
  const alerts: InvoiceAuditAlert[] = [];

  // 1. Duplicate ID Check
  const isDuplicateInv = SETTLED_LEDGER_IDS.has(invoiceId);
  const isDuplicatePo = poReference ? SETTLED_LEDGER_IDS.has(poReference) : false;
  if (isDuplicateInv || isDuplicatePo) {
    const matchedId = isDuplicateInv ? invoiceId : poReference!;
    alerts.push({
      code: 'DUPLICATE_BILLING_ID',
      severity: 'CRITICAL',
      title: 'Duplicate Invoice / PO Signature Caught',
      detail: `${matchedId} matches a settled ERP ledger record (2026-11-28). Auto-posting blocked to prevent double payout.`,
    });
    auditChecks.push({
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'ERP_DUPLICATE_GUARD',
      status: 'FAIL',
      message: `Duplicate ledger collision on ${matchedId}`,
    });
  } else {
    auditChecks.push({
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'ERP_DUPLICATE_GUARD',
      status: 'PASS',
      message: `No duplicate ledger collision for ${invoiceId}`,
    });
  }

  // 2. Unauthorized / High Tax Check
  if (statedTaxRatePct !== null && statedTaxRatePct > 12.0) {
    alerts.push({
      code: 'UNAUTHORIZED_TAX_RATE',
      severity: 'CRITICAL',
      title: `Unauthorized Tax / Surcharge Rate (${statedTaxRatePct}%)`,
      detail: `Billed rate of ${statedTaxRatePct}% exceeds the 12.0% procurement policy threshold for ${vendorName}.`,
    });
    auditChecks.push({
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'TAX_POLICY_CEILING',
      status: 'FAIL',
      message: `Tax rate ${statedTaxRatePct}% exceeds 12.0% ceiling`,
    });
  } else {
    auditChecks.push({
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'TAX_POLICY_CEILING',
      status: 'PASS',
      message:
        statedTaxRatePct !== null
          ? `Tax rate ${statedTaxRatePct}% within policy bounds`
          : 'No excessive tax surcharge detected',
    });
  }

  // 3. Math Reconciliation
  if (Math.abs(varianceUsd) > 0.05) {
    const absVar = Math.abs(varianceUsd).toFixed(2);
    const direction = varianceUsd > 0 ? 'overstatement' : 'understatement';
    alerts.push({
      code: 'TOTAL_MATH_MISMATCH',
      severity: 'CRITICAL',
      title: `Line-Item Total Variance ($${absVar} ${direction})`,
      detail: `Computed total ($${computedTotalUsd.toLocaleString('en-US', {
        minimumFractionDigits: 2,
      })}) does not reconcile with stated total ($${statedTotalUsd.toLocaleString(
        'en-US',
        { minimumFractionDigits: 2 }
      )}).`,
    });
    auditChecks.push({
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'MATH_RECONCILIATION',
      status: 'FAIL',
      message: `Variance of $${absVar} between computed and stated total`,
    });
  } else {
    auditChecks.push({
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'MATH_RECONCILIATION',
      status: 'PASS',
      message: `Line items, fees, and tax reconcile cleanly to $${computedTotalUsd.toFixed(2)}`,
    });
  }

  // 4. Multi-currency & Missing SKU check
  const missingSkuItems = lineItems.filter((i) => !i.sku);
  if (multiCurrencyDetected) {
    alerts.push({
      code: 'MULTI_CURRENCY_FX_APPLIED',
      severity: 'WARNING',
      title: 'Mixed-Currency Line Items Normalized to USD',
      detail: `Converted ${[...currencies].join(', ')} line items using deterministic treasury FX rates (EUR 1.08, GBP 1.27).`,
    });
    auditChecks.push({
      timestamp: nowTs,
      stage: 'NORMALIZE',
      ruleId: 'FX_TREASURY_NORMALIZER',
      status: 'WARN',
      message: `Normalized mixed currencies (${[...currencies].join('/')}) to USD`,
    });
  }

  if (missingSkuItems.length > 0 && lineItems.length > 0) {
    alerts.push({
      code: 'MISSING_CATALOG_SKU',
      severity: 'WARNING',
      title: `${missingSkuItems.length} Line Item(s) Missing Catalog SKU`,
      detail: `Item "${missingSkuItems[0].description}" lacks a mapped ERP SKU code and requires catalog matching.`,
    });
    auditChecks.push({
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'SKU_CATALOG_CHECK',
      status: 'WARN',
      message: `${missingSkuItems.length} row(s) missing SKU identifier`,
    });
  }

  // 5. Remittance routing note check
  if (/updated\s+routing\s*#/i.test(rawInput)) {
    alerts.push({
      code: 'BANK_ROUTING_CHANGE',
      severity: 'WARNING',
      title: 'Unverified Bank Routing Change Requested',
      detail:
        'Remittance note requests an updated routing number; requires out-of-band vendor verification.',
    });
  }

  const hasCritical = alerts.some((a) => a.severity === 'CRITICAL');
  const hasWarning = alerts.some((a) => a.severity === 'WARNING');
  const status: InvoiceOutput['status'] = hasCritical
    ? 'BLOCKED'
    : hasWarning
    ? 'REVIEW_REQUIRED'
    : 'VALIDATED';

  return {
    output: {
      pipeline: 'invoice',
      status,
      vendorName,
      invoiceId,
      poReference,
      issueDateIso,
      dueDateIso,
      primaryCurrency,
      multiCurrencyDetected,
      lineItems,
      computedSubtotalUsd,
      freightAndFeesUsd,
      statedTaxRatePct,
      statedTaxUsd,
      computedTotalUsd,
      statedTotalUsd,
      varianceUsd,
      alerts,
      erpTargetPayload: {
        schema: 'infinira.erp.invoice.v2',
        readyForAutoPosting: status === 'VALIDATED',
        holdReason: hasCritical
          ? alerts.find((a) => a.severity === 'CRITICAL')?.title ?? 'Audit hold'
          : hasWarning
          ? alerts[0]?.title ?? 'Manual review'
          : null,
      },
    },
    auditChecks,
  };
}

// ============================================================================
// PIPELINE 2: TELEMETRY SENTINEL
// ============================================================================
export function analyzeTelemetryBatch(rawInput: string): {
  output: TelemetryOutput;
  auditChecks: AuditRuleCheck[];
} {
  const rawLines = rawInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const nowTs = new Date().toISOString().slice(11, 23);
  const auditChecks: AuditRuleCheck[] = [];

  if (rawLines.length === 0) {
    return {
      output: {
        pipeline: 'telemetry',
        schemaDetected: 'generic-csv',
        totalRecords: 0,
        normalCount: 0,
        warningCount: 0,
        criticalCount: 0,
        rows: [],
        remediationWebhook: {
          event: 'telemetry.batch.empty',
          severity: 'NORMAL',
          recommendedAction: 'AWAIT_EVENTS',
          targetChannel: '#ops-telemetry',
          affectedRecordIds: [],
          triggeredAt: new Date().toISOString(),
        },
      },
      auditChecks: [
        {
          timestamp: nowTs,
          stage: 'INGEST',
          ruleId: 'STREAM_SCHEMA_PROBE',
          status: 'WARN',
          message: 'No CSV or log rows detected in input buffer',
        },
      ],
    };
  }

  const firstTokens = rawLines[0].split(/[,\t|]/).map((t) => t.trim().toLowerCase());
  const hasHeader = firstTokens.some((t) =>
    /^(tx_id|shipment_id|trace_id|id|timestamp|merchant|service|hub|latency|p95|temp_c)/.test(t)
  );
  const headers = hasHeader
    ? firstTokens
    : ['record_id', 'timestamp', 'entity', 'metric_1', 'metric_2', 'status', 'region'];
  const dataLines = hasHeader ? rawLines.slice(1) : rawLines;

  let schemaDetected: TelemetryOutput['schemaDetected'] = 'generic-csv';
  if (headers.includes('tx_id') || headers.includes('merchant_id')) {
    schemaDetected = 'payment-ledger';
  } else if (headers.includes('shipment_id') || headers.includes('dwell_hrs')) {
    schemaDetected = 'supply-chain-sla';
  } else if (headers.includes('trace_id') || headers.includes('p95_ms')) {
    schemaDetected = 'api-latency';
  }

  const seenPayoutSignatures = new Set<string>();
  const seenIds = new Set<string>();
  const rows: TelemetryScoredRow[] = [];

  for (let idx = 0; idx < dataLines.length; idx += 1) {
    const line = dataLines[idx];
    const cols = line.split(/[,\t|]/).map((c) => c.trim());
    const rawFields: Record<string, string | number> = {};

    headers.forEach((h, colIdx) => {
      const val = cols[colIdx] ?? '';
      const numVal = Number(val);
      rawFields[h] = val !== '' && !Number.isNaN(numVal) ? numVal : val;
    });

    const recordId = String(
      rawFields.tx_id ??
        rawFields.shipment_id ??
        rawFields.trace_id ??
        rawFields.id ??
        rawFields.record_id ??
        `ROW-${idx + 1}`
    );
    const timestamp = String(rawFields.timestamp ?? new Date().toISOString());
    const entity = String(
      rawFields.merchant_id ??
        rawFields.hub ??
        rawFields.service ??
        rawFields.entity ??
        'core-node'
    );

    const anomalyCodes: string[] = [];
    const reasons: string[] = [];
    let severity: SeverityLevel = 'NORMAL';

    const escalate = (level: SeverityLevel, code: string, msg: string) => {
      anomalyCodes.push(code);
      reasons.push(msg);
      if (level === 'CRITICAL') severity = 'CRITICAL';
      else if (level === 'WARNING' && severity === 'NORMAL') severity = 'WARNING';
    };

    // Duplicate ID check
    if (seenIds.has(recordId)) {
      escalate('CRITICAL', 'DUPLICATE_RECORD_ID', `Duplicate ID ${recordId}`);
    }
    seenIds.add(recordId);

    // Payment ledger rules
    if (rawFields.merchant_id !== undefined && rawFields.amount_usd !== undefined) {
      const sig = `${rawFields.merchant_id}::${rawFields.amount_usd}`;
      if (seenPayoutSignatures.has(sig)) {
        escalate(
          'CRITICAL',
          'DUPLICATE_PAYOUT',
          `Duplicate payout signature (${rawFields.merchant_id} · $${Number(
            rawFields.amount_usd
          ).toLocaleString('en-US')})`
        );
      }
      seenPayoutSignatures.add(sig);
    }

    const statusStr = String(rawFields.status ?? '').toUpperCase();
    if (/DUPLICATE|TIMEOUT|FAILED|CRITICAL|BREACH/.test(statusStr)) {
      escalate('CRITICAL', statusStr || 'CRITICAL_STATUS', `Status ${statusStr}`);
    } else if (/CHARGEBACK|HOLD/.test(statusStr)) {
      escalate('CRITICAL', 'CHARGEBACK_HOLD', `Flagged ${statusStr}`);
    } else if (/WARN|RETRY|DEGRADED/.test(statusStr)) {
      escalate('WARNING', statusStr || 'RETRY_WARNING', `Status ${statusStr}`);
    }

    // Latency / p95 rules
    const latency = Number(rawFields.latency_ms ?? rawFields.p95_ms ?? NaN);
    if (!Number.isNaN(latency)) {
      if (latency > 1200) {
        escalate('CRITICAL', 'LATENCY_CRITICAL', `Latency ${latency}ms (>1200ms SLA)`);
      } else if (latency > 450) {
        escalate('WARNING', 'LATENCY_ELEVATED', `Latency ${latency}ms (>450ms threshold)`);
      }
    }

    // Error rate rules
    const errRate = Number(rawFields.error_rate_pct ?? NaN);
    if (!Number.isNaN(errRate)) {
      if (errRate > 5.0) {
        escalate('CRITICAL', 'ERROR_RATE_SURGE', `${errRate}% 5xx error rate`);
      } else if (errRate > 1.5) {
        escalate('WARNING', 'ERROR_RATE_DRIFT', `${errRate}% elevated error rate`);
      }
    }

    // Cold-chain temp & dwell rules
    const tempC = Number(rawFields.temp_c ?? NaN);
    if (!Number.isNaN(tempC)) {
      if (tempC > 6.0 || tempC < 0.0) {
        escalate('CRITICAL', 'THERMAL_EXCURSION', `Temp ${tempC}°C outside 0–6°C cold-chain`);
      } else if (tempC > 4.5) {
        escalate('WARNING', 'THERMAL_DRIFT', `Temp ${tempC}°C approaching upper bound`);
      }
    }

    const dwellHrs = Number(rawFields.dwell_hrs ?? NaN);
    if (!Number.isNaN(dwellHrs)) {
      if (dwellHrs > 12.0) {
        escalate('CRITICAL', 'SLA_DWELL_BREACH', `Dwell ${dwellHrs}h exceeds 12h max SLA`);
      } else if (dwellHrs > 8.0) {
        escalate('WARNING', 'SLA_DWELL_WARNING', `Dwell ${dwellHrs}h exceeds 8h target`);
      }
    }

    // Inventory shrinkage rules
    const expectedUnits = Number(rawFields.expected_units ?? NaN);
    const scannedUnits = Number(rawFields.scanned_units ?? NaN);
    if (!Number.isNaN(expectedUnits) && !Number.isNaN(scannedUnits)) {
      const diff = expectedUnits - scannedUnits;
      if (diff >= 10) {
        escalate(
          'CRITICAL',
          'INVENTORY_SHRINKAGE',
          `-${diff} units missing (${scannedUnits}/${expectedUnits})`
        );
      } else if (diff > 0) {
        escalate(
          'WARNING',
          'MINOR_COUNT_VARIANCE',
          `-${diff} unit variance (${scannedUnits}/${expectedUnits})`
        );
      }
    }

    // Summary metric string
    let summaryMetric = 'Nominal';
    if (schemaDetected === 'payment-ledger') {
      const amt = Number(rawFields.amount_usd ?? 0);
      summaryMetric = `$${amt.toLocaleString('en-US', { minimumFractionDigits: 2 })} · ${
        Number.isNaN(latency) ? '-' : `${latency}ms`
      }`;
    } else if (schemaDetected === 'supply-chain-sla') {
      summaryMetric = `${rawFields.temp_c ?? '-'}°C · ${rawFields.dwell_hrs ?? '-'}h · ${
        rawFields.scanned_units ?? '-'
      }/${rawFields.expected_units ?? '-'}`;
    } else if (schemaDetected === 'api-latency') {
      summaryMetric = `${rawFields.p95_ms ?? '-'}ms p95 · ${rawFields.error_rate_pct ?? '-'}% err`;
    } else {
      summaryMetric = cols.slice(2, 5).join(' · ') || 'Parsed';
    }

    rows.push({
      rowIndex: idx + 1,
      recordId,
      timestamp,
      entity,
      severity,
      anomalyCodes,
      summaryMetric,
      reason: reasons.length > 0 ? reasons.join(' · ') : 'Within SLA thresholds',
      rawFields,
    });
  }

  const normalCount = rows.filter((r) => r.severity === 'NORMAL').length;
  const warningCount = rows.filter((r) => r.severity === 'WARNING').length;
  const criticalCount = rows.filter((r) => r.severity === 'CRITICAL').length;
  const affectedRecordIds = rows
    .filter((r) => r.severity !== 'NORMAL')
    .map((r) => r.recordId);

  const overallSeverity: SeverityLevel =
    criticalCount > 0 ? 'CRITICAL' : warningCount > 0 ? 'WARNING' : 'NORMAL';

  const recommendedAction =
    schemaDetected === 'payment-ledger'
      ? criticalCount > 0
        ? 'FREEZE_DUPLICATE_SETTLEMENT_AND_PAGE_TREASURY'
        : 'RELEASE_SETTLEMENT_BATCH'
      : schemaDetected === 'supply-chain-sla'
      ? criticalCount > 0
        ? 'DISPATCH_COLD_CHAIN_INSPECTION_AND_CLAIMS_HOLD'
        : 'LOG_CARRIER_SLA_PASS'
      : schemaDetected === 'api-latency'
      ? criticalCount > 0
        ? 'TRIGGER_CANARY_ROLLBACK_AND_AUTOSCALE'
        : 'MAINTAIN_TRAFFIC_SPLIT'
      : criticalCount > 0
      ? 'ESCALATE_ANOMALY_PAYLOAD'
      : 'BATCH_HEALTHY';

  const targetChannel =
    overallSeverity === 'CRITICAL'
      ? '#ops-p1-remediation'
      : overallSeverity === 'WARNING'
      ? '#ops-sla-watch'
      : '#ops-telemetry-nominal';

  auditChecks.push(
    {
      timestamp: nowTs,
      stage: 'INGEST',
      ruleId: 'CSV_SCHEMA_DETECT',
      status: 'PASS',
      message: `Detected ${schemaDetected} schema across ${rows.length} rows`,
    },
    {
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'ANOMALY_THRESHOLD_ENGINE',
      status: criticalCount > 0 ? 'FAIL' : warningCount > 0 ? 'WARN' : 'PASS',
      message: `Scored ${normalCount} normal, ${warningCount} warning, ${criticalCount} critical events`,
    },
    {
      timestamp: nowTs,
      stage: 'ROUTE',
      ruleId: 'REMEDIATION_WEBHOOK_BUILD',
      status: criticalCount > 0 ? 'WARN' : 'PASS',
      message: `Prepared ${recommendedAction} -> ${targetChannel}`,
    }
  );

  return {
    output: {
      pipeline: 'telemetry',
      schemaDetected,
      totalRecords: rows.length,
      normalCount,
      warningCount,
      criticalCount,
      rows,
      remediationWebhook: {
        event: `infinira.sentinel.${schemaDetected}`,
        severity: overallSeverity,
        recommendedAction,
        targetChannel,
        affectedRecordIds,
        triggeredAt: new Date().toISOString(),
      },
    },
    auditChecks,
  };
}

// ============================================================================
// PIPELINE 3: INTENT ROUTER
// ============================================================================
export function routeInquiryPayload(rawInput: string): {
  output: IntentOutput;
  auditChecks: AuditRuleCheck[];
} {
  const nowTs = new Date().toISOString().slice(11, 23);
  const lower = rawInput.toLowerCase();

  // Extract From line
  const fromMatch = rawInput.match(/From\s*:\s*([^\n<]+?)(?:<([^>\n]+)>)?\s*(?:\n|$)/i);
  let senderName = 'Operations Contact';
  let senderRole: string | null = null;
  let senderEmail: string | null = null;

  if (fromMatch) {
    const nameRolePart = fromMatch[1].trim();
    senderEmail = fromMatch[2]?.trim() ?? null;
    const parts = nameRolePart.split(',').map((p) => p.trim());
    senderName = parts[0] || senderName;
    senderRole = parts[1] ?? null;
  } else {
    const emailMatch = rawInput.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    senderEmail = emailMatch ? emailMatch[1] : null;
  }

  // Extract Subject
  const subjectMatch = rawInput.match(/Subject\s*:\s*([^\n]+)/i);
  const subject = subjectMatch ? subjectMatch[1].trim() : 'Inbound Enterprise Inquiry';

  // Extract Company Name
  let companyName = 'Enterprise Account';
  if (senderEmail) {
    const domainPart = senderEmail.split('@')[1]?.split('.')[0] ?? '';
    const domainMap: Record<string, string> = {
      meridianlogistics: 'Meridian Logistics',
      northstarmfg: 'Northstar Manufacturing',
      cedarretail: 'Cedar Retail',
    };
    if (domainMap[domainPart.toLowerCase()]) {
      companyName = domainMap[domainPart.toLowerCase()];
    } else if (domainPart) {
      companyName = domainPart.charAt(0).toUpperCase() + domainPart.slice(1);
    }
  }

  // Extract quantitative signals
  const extractedSignals: string[] = [];
  const moneyMatches = rawInput.match(/\$[\d,]+(?:\.\d{2})?(?:\s*[kKmMbB])?(?:\s*ARR)?/g);
  if (moneyMatches) extractedSignals.push(...moneyMatches);
  const seatMatch = rawInput.match(/(\d[\d,]*\s*(?:seats|operators|users|trucks|facilities|plants))/gi);
  if (seatMatch) extractedSignals.push(...seatMatch);
  const invRef = rawInput.match(/(?:INV|Invoice)\s*#?\s*\d+/gi);
  if (invRef) extractedSignals.push(...invRef);

  // Classify Urgency, Sentiment, Intent, Queue
  const isOutage =
    /(outage|down|stopped|blocked|p1|sla\s*breach|penalt|bridge\s*call|critical|urgent)/i.test(
      lower
    );
  const isExpansion =
    /(rollout|expansion|rfp|budget\s*approved|board\s*approved|multi-plant|solutions\s*architecture|deployment\s*scope|3,200|enterprise\s*plan)/i.test(
      lower
    );
  const isBilling =
    /(w-9|w9|billing\s*contact|invoice\s*#|vendor\s*portal|no\s*urgency|accounts\s*payable)/i.test(
      lower
    );

  let urgency: UrgencyTier = 'P3';
  let urgencyLabel = 'P3 — Standard Priority';
  let sentiment: IntentOutput['sentiment'] = 'Neutral';
  let intentCategory = 'General Operational Inquiry';
  let estimatedImpactTier = 'Mid-Market Ops';
  let targetQueue: IntentOutput['targetQueue'] = '#automated-self-serve';
  let slaResponseTarget = '4 hours';
  let responseDraft = '';

  if (isOutage) {
    urgency = 'P1';
    urgencyLabel = 'P1 — Critical Production Incident';
    sentiment = 'Negative / Urgent';
    intentCategory = 'Production Outage & SLA Risk';
    estimatedImpactTier = moneyMatches?.[0]
      ? `Enterprise (${moneyMatches[0]})`
      : 'Enterprise Critical SLA';
    targetQueue = '#enterprise-escalation';
    slaResponseTarget = '< 15 minutes (On-Call Engineering Lead)';
    responseDraft = `Hi ${senderName.split(' ')[0]},\n\nWe have escalated this immediately to our Principal On-Call Engineering Lead under ${companyName}'s P1 SLA. A live incident bridge has been opened and our EDI/webhook ingestion team is inspecting the backlog right now.\n\nBridge link and initial root-cause telemetry will follow within 10 minutes.\n\n— Infinira Enterprise Escalation Desk`;
  } else if (isExpansion) {
    urgency = 'P2';
    urgencyLabel = 'P2 — High-Value Revenue Expansion';
    sentiment = 'Positive / High-Intent';
    intentCategory = 'Enterprise Expansion / RFP';
    estimatedImpactTier = 'Strategic ($500k+ Pipeline)';
    targetQueue = '#revops-vip';
    slaResponseTarget = '< 30 minutes (Dedicated AE + Solutions Architect)';
    responseDraft = `Hi ${senderName.split(' ')[0]},\n\nCongratulations on the Stuttgart pilot results. I have fast-tracked ${companyName}'s multi-facility rollout and RFP requirements directly to our VP of Solutions Architecture.\n\nWe are assembling your consolidated SAP S/4HANA connector scope and security documentation today ahead of Friday's 5pm EST deadline.\n\n— Infinira Enterprise Architecture Team`;
  } else if (isBilling) {
    urgency = 'P4';
    urgencyLabel = 'P4 — Routine Admin & Compliance';
    sentiment = 'Neutral';
    intentCategory = 'Billing & Vendor Compliance Docs';
    estimatedImpactTier = 'Standard Ops';
    targetQueue = '#automated-self-serve';
    slaResponseTarget = 'Instant Autonomous Dispatch';
    responseDraft = `Hi ${senderName.split(' ')[0]},\n\nAttached is Infinira's signed FY2027 W-9 form. We have also automatically updated ${companyName}'s accounts payable contact on ${
      invRef?.[0] ?? 'your billing profile'
    } to ${senderEmail ?? 'your AP address'}.\n\nYou can access updated PDFs anytime via your Infinira Billing Portal, or reply here if you need anything else.\n\n— Infinira Automated Billing Ops (hello@infinira.org)`;
  } else {
    urgency = 'P3';
    urgencyLabel = 'P3 — Standard Configuration Inquiry';
    sentiment = 'Neutral';
    intentCategory = 'Platform Configuration & Support';
    estimatedImpactTier = 'Standard Account';
    targetQueue = '#automated-self-serve';
    slaResponseTarget = '2 hours';
    responseDraft = `Hi ${senderName.split(' ')[0]},\n\nThank you for reaching out to Infinira. We have logged your request for ${companyName} and routed it to our Operations Support queue with full context attached.\n\nA specialist will follow up shortly.\n\n— Infinira Support (hello@infinira.org)`;
  }

  const auditChecks: AuditRuleCheck[] = [
    {
      timestamp: nowTs,
      stage: 'INGEST',
      ruleId: 'ENTITY_HEADER_EXTRACT',
      status: 'PASS',
      message: `Extracted sender "${senderName}" (${companyName})`,
    },
    {
      timestamp: nowTs,
      stage: 'NORMALIZE',
      ruleId: 'IMPACT_SIGNAL_MINER',
      status: 'PASS',
      message:
        extractedSignals.length > 0
          ? `Detected signals: ${extractedSignals.slice(0, 3).join(', ')}`
          : 'Standard text entity normalization completed',
    },
    {
      timestamp: nowTs,
      stage: 'VALIDATE',
      ruleId: 'URGENCY_SENTIMENT_CLASSIFIER',
      status: urgency === 'P1' ? 'FAIL' : urgency === 'P2' ? 'WARN' : 'PASS',
      message: `Classified ${urgency} · ${sentiment} · ${intentCategory}`,
    },
    {
      timestamp: nowTs,
      stage: 'ROUTE',
      ruleId: 'QUEUE_DISPATCH_RULE',
      status: 'PASS',
      message: `Routed to ${targetQueue} with pre-composed draft`,
    },
  ];

  return {
    output: {
      pipeline: 'intent',
      senderName,
      senderRole,
      senderEmail,
      companyName,
      subject,
      urgency,
      urgencyLabel,
      sentiment,
      intentCategory,
      estimatedImpactTier,
      extractedSignals,
      targetQueue,
      slaResponseTarget,
      responseDraft,
    },
    auditChecks,
  };
}

// ============================================================================
// UNIFIED ORCHESTRATOR & CSV EXPORTER
// ============================================================================
export function innervatePayload(
  pipeline: PipelineId,
  rawInput: string
): InnervateResult {
  const seed = hashString(`${pipeline}:${rawInput}`);
  // Realistic deterministic stage timings summing to 35ms - 115ms
  const tIngest = 8 + (seed % 11);
  const tNormalize = 14 + ((seed >> 3) % 21);
  const tValidate = 12 + ((seed >> 6) % 24);
  const tRoute = 7 + ((seed >> 9) % 12);
  const totalLatencyMs = tIngest + tNormalize + tValidate + tRoute;

  const manualBaselineMinutes = PIPELINE_META[pipeline].manualMinutesPerRun;
  const hoursSavedEstimate = round2(manualBaselineMinutes / 60);
  const executedAt = new Date().toISOString();

  let structured: InnervateResult['structured'];
  let auditChecks: AuditRuleCheck[];
  let recordsProcessed = 1;
  let anomaliesCaught = 0;
  let queueName = '#infinira-core';
  let webhookEndpoint = 'https://hooks.infinira.org/v1/erp/post';

  if (pipeline === 'invoice') {
    const res = parseInvoicePayload(rawInput);
    structured = res.output;
    auditChecks = [
      {
        timestamp: executedAt.slice(11, 23),
        stage: 'INGEST',
        ruleId: 'DOC_TOKENIZER',
        status: 'PASS',
        message: `Tokenized ${res.output.lineItems.length} invoice line items`,
      },
      {
        timestamp: executedAt.slice(11, 23),
        stage: 'NORMALIZE',
        ruleId: 'ISO_DATE_&_CURRENCY',
        status: 'PASS',
        message: `Normalized dates (${res.output.issueDateIso ?? 'N/A'}) and currency (${res.output.primaryCurrency})`,
      },
      ...res.auditChecks,
      {
        timestamp: executedAt.slice(11, 23),
        stage: 'ROUTE',
        ruleId: 'ERP_LEDGER_DISPATCH',
        status: res.output.status === 'BLOCKED' ? 'FAIL' : 'PASS',
        message:
          res.output.status === 'BLOCKED'
            ? 'Blocked auto-posting -> routed to #ap-fraud-review'
            : 'Dispatched ERP payload to #ap-ledger-sync',
      },
    ];
    recordsProcessed = Math.max(1, res.output.lineItems.length);
    anomaliesCaught = res.output.alerts.length;
    queueName =
      res.output.status === 'BLOCKED'
        ? '#ap-fraud-review'
        : res.output.status === 'REVIEW_REQUIRED'
        ? '#ap-manual-verify'
        : '#ap-ledger-sync';
    webhookEndpoint = 'https://hooks.infinira.org/v1/erp/invoices';
  } else if (pipeline === 'telemetry') {
    const res = analyzeTelemetryBatch(rawInput);
    structured = res.output;
    auditChecks = res.auditChecks;
    recordsProcessed = res.output.totalRecords;
    anomaliesCaught = res.output.warningCount + res.output.criticalCount;
    queueName = res.output.remediationWebhook.targetChannel;
    webhookEndpoint = 'https://hooks.infinira.org/v1/sentinel/remediate';
  } else {
    const res = routeInquiryPayload(rawInput);
    structured = res.output;
    auditChecks = res.auditChecks;
    recordsProcessed = 1;
    anomaliesCaught = res.output.urgency === 'P1' ? 1 : 0;
    queueName = res.output.targetQueue;
    webhookEndpoint = 'https://hooks.infinira.org/v1/intent/route';
  }

  const stageTimings: StageTiming[] = [
    { stage: 'Ingest', durationMs: tIngest, detail: 'Schema & encoding parse' },
    { stage: 'Normalize', durationMs: tNormalize, detail: 'Types, dates & FX aligned' },
    { stage: 'Validate', durationMs: tValidate, detail: 'Deterministic rule audit' },
    { stage: 'Route', durationMs: tRoute, detail: `Dispatched to ${queueName}` },
  ];

  const confidencePct = round2(96.8 + ((seed % 31) / 10));

  return {
    pipeline,
    executedAt,
    totalLatencyMs,
    manualBaselineMinutes,
    hoursSavedEstimate,
    recordsProcessed,
    anomaliesCaught,
    confidencePct,
    stageTimings,
    auditLog: auditChecks,
    webhookDispatch: {
      endpoint: webhookEndpoint,
      method: 'POST',
      status: '202 Accepted',
      latencyMs: tRoute,
      queue: queueName,
      payload:
        pipeline === 'telemetry' && structured.pipeline === 'telemetry'
          ? structured.remediationWebhook
          : {
              pipeline,
              status:
                structured.pipeline === 'invoice'
                  ? structured.status
                  : structured.pipeline === 'intent'
                  ? structured.urgency
                  : 'OK',
              recordsProcessed,
              anomaliesCaught,
              dispatchedAt: executedAt,
            },
    },
    structured,
  };
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toNormalizedCsv(result: InnervateResult): string {
  const s = result.structured;
  if (s.pipeline === 'invoice') {
    const header = [
      'invoice_id',
      'po_reference',
      'vendor_name',
      'status',
      'line_number',
      'sku',
      'description',
      'qty',
      'unit_price',
      'currency',
      'line_total_usd',
      'flags',
    ].join(',');
    const rows = s.lineItems.map((item) =>
      [
        s.invoiceId,
        s.poReference ?? '',
        s.vendorName,
        s.status,
        item.lineNumber,
        item.sku ?? 'MISSING',
        item.description,
        item.qty,
        item.unitPrice.toFixed(2),
        item.currency,
        item.lineTotalUsd.toFixed(2),
        item.flags.join('|'),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    return [header, ...rows].join('\n');
  }

  if (s.pipeline === 'telemetry') {
    const header = [
      'row_index',
      'record_id',
      'timestamp',
      'entity',
      'severity',
      'anomaly_codes',
      'summary_metric',
      'reason',
    ].join(',');
    const rows = s.rows.map((r) =>
      [
        r.rowIndex,
        r.recordId,
        r.timestamp,
        r.entity,
        r.severity,
        r.anomalyCodes.join('|'),
        r.summaryMetric,
        r.reason,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    return [header, ...rows].join('\n');
  }

  const header = [
    'sender_name',
    'sender_role',
    'sender_email',
    'company_name',
    'subject',
    'urgency',
    'sentiment',
    'intent_category',
    'impact_tier',
    'target_queue',
    'sla_target',
  ].join(',');
  const row = [
    s.senderName,
    s.senderRole ?? '',
    s.senderEmail ?? '',
    s.companyName,
    s.subject,
    s.urgency,
    s.sentiment,
    s.intentCategory,
    s.estimatedImpactTier,
    s.targetQueue,
    s.slaResponseTarget,
  ]
    .map(escapeCsvCell)
    .join(',');
  return [header, row].join('\n');
}
