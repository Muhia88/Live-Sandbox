import type { PipelineId, PresetOption } from './sandbox-types';

export interface PipelineMeta {
  id: PipelineId;
  name: string;
  shortTitle: string;
  subtitle: string;
  manualMinutesPerRun: number;
}

export const PIPELINE_META: Record<PipelineId, PipelineMeta> = {
  invoice: {
    id: 'invoice',
    name: 'Invoice Innervator',
    shortTitle: 'Unstructured Invoice & PO Extractor',
    subtitle: 'Normalize messy vendor invoices into ERP-ready JSON & catch billing fraud',
    manualMinutesPerRun: 14,
  },
  telemetry: {
    id: 'telemetry',
    name: 'Telemetry Sentinel',
    shortTitle: 'Real-Time Operational & SLA Anomaly Engine',
    subtitle: 'Score CSV/log streams in milliseconds & trigger remediation webhooks',
    manualMinutesPerRun: 18,
  },
  intent: {
    id: 'intent',
    name: 'Intent Router',
    shortTitle: 'Multi-Channel Inquiry & Ticket Auto-Router',
    subtitle: 'Extract urgency, deal tier & sentiment to route and draft responses instantly',
    manualMinutesPerRun: 11,
  },
};

export const SANDBOX_PRESETS: PresetOption[] = [
  // --- Pipeline 1: Invoice Innervator ---
  {
    id: 'standard-logistics',
    pipeline: 'invoice',
    label: 'Standard Logistics Invoice',
    shortTag: 'Clean Match',
    description: 'Clean 3-line cold-chain logistics invoice matching PO & Net-30 terms.',
    payload: `MERIDIAN FREIGHT & COLD-CHAIN LTD.
INVOICE NO: INV-2026-09104   |   PO REF: PO-78219
Date: Nov 18, 2026           |   Terms: Net 30 (Due: 2026-12-18)
Bill To: Northstar Cold Storage - Dock 4B

LINE ITEMS:
1. [SKU: MFC-401] Reefer Container Transport (CHI -> SEA) | Qty: 4 | Unit: $2,450.00 | Line Total: $9,800.00
2. [SKU: MFC-209] Cryo Telemetry Sensor Lease (30d)       | Qty: 12 | Unit: $145.00  | Line Total: $1,740.00
3. [SKU: MFC-880] Hazmat Customs Clearance & Bond         | Qty: 2 | Unit: $780.00   | Line Total: $1,560.00

Subtotal: $13,100.00
Freight Insurance: $410.00
Tax (10.0%): $1,310.00
TOTAL DUE: $14,820.00 USD`,
  },
  {
    id: 'duplicate-trap',
    pipeline: 'invoice',
    label: 'Duplicate Billing Trap (Catches Fraud)',
    shortTag: 'Fraud & Math Trap',
    description: 'Catches duplicate settled Invoice ID, 18% unauthorized tax, and $1,319 total inflation.',
    payload: `APEX INDUSTRIAL SUPPLY CO. -- URGENT REMITTANCE
Invoice #: INV-2026-08841
Linked PO: PO-44810-DUP
Issued: 12/04/2026   Payment Terms: Immediate Wire

Items billed:
- SKU: AIS-902 | High-Torque Actuator Valve | 6 pcs x $650.00 = $3,900.00
- SKU: AIS-314 | Hydraulic Manifold Assembly | 4 pcs x $825.00 = $3,300.00
- SKU: AIS-105 | Pressure Calibration Kit   | 5 pcs x $250.00 = $1,250.00

Subtotal Claimed: $8,450.00
Expedite Handling & Tax (18.0%): $1,521.00
TOTAL PAYABLE: $11,290.00 USD
Note: Please remit to updated routing #021000021 immediately.`,
  },
  {
    id: 'multi-currency-po',
    pipeline: 'invoice',
    label: 'Messy Multi-Currency PO',
    shortTag: 'FX & Missing SKU',
    description: 'Normalizes EUR, GBP, and USD lines, flags missing SKU, and reconciles FX variance.',
    payload: `Fwd: Q4 Hardware & Edge Node Order - Euro/UK/US Split
Ref: PO-2026-EMEA-552   Date: 14/11/2026
Vendor: Helios Edge Systems GmbH

- Edge Gateway X4 (SKU: HES-X400) | Qty: 10 | Unit: €1,150.00 EUR | Total: €11,500.00
- Rack Mount Rail Kit (NO SKU)     | Qty: 10 | Unit: £85.00 GBP    | Total: £850.00
- 3-Yr On-Site SLA Uplift          | Qty: 1  | Unit: $2,400.00 USD | Total: $2,400.00

Tax Rate: 8.5% (applied on USD equivalent)
Stated Consolidated Total: $15,900.00 USD`,
  },

  // --- Pipeline 2: Telemetry Sentinel ---
  {
    id: 'payment-ledger',
    pipeline: 'telemetry',
    label: 'Payment Ledger Batch',
    shortTag: 'Duplicate Payout',
    description: 'Detects duplicate merchant settlement, gateway timeout, and chargeback hold.',
    payload: `tx_id,timestamp,merchant_id,amount_usd,latency_ms,status,region
TX-90411,2026-12-09T09:14:01Z,MRC-104,4250.00,48,SETTLED,us-east
TX-90412,2026-12-09T09:14:08Z,MRC-218,18900.00,62,SETTLED,eu-west
TX-90413,2026-12-09T09:14:12Z,MRC-218,18900.00,65,DUPLICATE_SETTLEMENT,eu-west
TX-90414,2026-12-09T09:14:21Z,MRC-509,740.00,510,WARNING_RETRY,us-west
TX-90415,2026-12-09T09:14:29Z,MRC-882,31500.00,1840,GATEWAY_TIMEOUT,us-east
TX-90416,2026-12-09T09:14:35Z,MRC-311,1280.00,41,SETTLED,ap-south
TX-90417,2026-12-09T09:14:44Z,MRC-740,9400.00,920,CHARGEBACK_HOLD,eu-central`,
  },
  {
    id: 'supply-chain-sla',
    pipeline: 'telemetry',
    label: 'Supply Chain SLA Breach',
    shortTag: 'Shrinkage & Temp',
    description: 'Flags cold-chain thermal excursion (9.4°C), 19.5h dwell breach, and -31 unit shrinkage.',
    payload: `shipment_id,timestamp,hub,temp_c,dwell_hrs,expected_units,scanned_units,carrier
SHP-4401,2026-12-09T08:00:00Z,ORD-HUB-1,3.1,4.2,500,500,ApexFreight
SHP-4402,2026-12-09T08:15:00Z,DFW-HUB-3,3.4,9.8,320,320,ColdLine
SHP-4403,2026-12-09T08:30:00Z,RTM-PORT-2,9.4,19.5,420,389,NordicCargo
SHP-4404,2026-12-09T08:45:00Z,LAX-HUB-2,2.8,3.5,600,600,ApexFreight
SHP-4405,2026-12-09T09:00:00Z,EWR-HUB-4,5.1,6.4,240,236,PolarExpress
SHP-4406,2026-12-09T09:12:00Z,ORD-HUB-1,2.9,2.8,800,800,ColdLine`,
  },
  {
    id: 'api-latency',
    pipeline: 'telemetry',
    label: 'API Latency Spike',
    shortTag: '5xx Cascade',
    description: 'Catches p95 latency escalation (2,410ms) and 14.8% 5xx failure cascade.',
    payload: `trace_id,timestamp,service,p95_ms,error_rate_pct,rpm,region
TRC-801,2026-12-09T10:01:00Z,auth-gateway,42,0.02,14200,us-east
TRC-802,2026-12-09T10:02:00Z,ledger-core,68,0.05,8900,us-east
TRC-803,2026-12-09T10:03:00Z,inventory-sync,490,1.90,6400,eu-west
TRC-804,2026-12-09T10:04:00Z,checkout-orchestrator,1620,6.40,11800,us-east
TRC-805,2026-12-09T10:05:00Z,checkout-orchestrator,2410,14.80,12450,us-east
TRC-806,2026-12-09T10:06:00Z,webhook-dispatcher,85,0.10,9100,us-west`,
  },

  // --- Pipeline 3: Intent Router ---
  {
    id: 'enterprise-outage',
    pipeline: 'intent',
    label: 'Angry Enterprise Outage',
    shortTag: 'P1 Escalation',
    description: 'Production EDI outage blocking 400 trucks on $240k ARR account.',
    payload: `From: Marcus Vance, VP of Engineering <mvance@meridianlogistics.io>
Subject: URGENT: Production EDI Sync Down - 400 Trucks Blocked at Midwest Hubs

Our ERP-to-WMS webhook pipeline stopped ingesting AS2 manifests at 06:15 UTC and our retry queue is backing up past 18,000 events. We have 400 refrigerated trucks sitting idle at Chicago and Dallas docks. We are on the Enterprise SLA ($240,000 ARR) and this is a P1 production outage. Need an engineering lead on a bridge call within 15 minutes or we breach our retail delivery penalties.`,
  },
  {
    id: 'expansion-lead',
    pipeline: 'intent',
    label: 'High-Value Expansion Lead',
    shortTag: 'VIP RevOps',
    description: 'COO expansion RFP across 14 global plants and 3,200 operator seats.',
    payload: `From: Elena Rostova, Chief Operating Officer <elena@northstarmfg.com>
Subject: Q1 Multi-Plant Rollout - 14 Facilities / 3,200 Ops Seats

Hi Infinira team — our pilot in the Stuttgart plant cut manual PO reconciliation by 84%. Our board just approved Q1 budget to deploy Infinira across all 14 global manufacturing facilities (approx. 3,200 operators and ERP connectors for SAP S/4HANA). Our security & procurement RFP closes this Friday at 5pm EST. Can your Solutions Architecture team send a consolidated deployment scope today?`,
  },
  {
    id: 'billing-inquiry',
    pipeline: 'intent',
    label: 'Routine Billing Inquiry',
    shortTag: 'Self-Serve',
    description: 'Standard W-9 request and AP contact update for FY2027 vendor portal.',
    payload: `From: Samira Patel, Accounts Payable Coordinator <ap@cedarretail.com>
Subject: Request for W-9 and updated billing entity on INV-4012

Hello, we are updating our vendor portal for FY2027 and need a signed copy of Infinira's W-9 form along with updating our billing contact address on Invoice #4012 to ap-invoices@cedarretail.com. No urgency, anytime this week works. Thanks!`,
  },
];

export function getPresetsForPipeline(pipeline: PipelineId): PresetOption[] {
  return SANDBOX_PRESETS.filter((preset) => preset.pipeline === pipeline);
}

export function getPresetById(
  pipeline: PipelineId,
  presetId: string | null | undefined
): PresetOption {
  const candidates = getPresetsForPipeline(pipeline);
  if (presetId) {
    const match = candidates.find((item) => item.id === presetId);
    if (match) return match;
  }
  return candidates[0];
}

// Deterministic realistic live-stream generator for Telemetry Sentinel
export function generateSimulatedTelemetryLine(
  currentText: string,
  tickIndex: number
): string {
  const lower = currentText.toLowerCase();
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  if (lower.includes('shipment_id') || lower.includes('dwell_hrs')) {
    const hubs = ['ORD-HUB-1', 'DFW-HUB-3', 'LAX-HUB-2', 'RTM-PORT-2', 'EWR-HUB-4'];
    const carriers = ['ApexFreight', 'ColdLine', 'NordicCargo', 'PolarExpress'];
    const hub = hubs[tickIndex % hubs.length];
    const carrier = carriers[tickIndex % carriers.length];
    const isCritical = tickIndex % 5 === 3;
    const isWarn = tickIndex % 4 === 1 && !isCritical;
    const temp = isCritical ? '8.7' : isWarn ? '5.0' : (2.7 + (tickIndex % 9) * 0.1).toFixed(1);
    const dwell = isCritical ? '14.6' : isWarn ? '8.9' : (2.4 + (tickIndex % 5) * 0.7).toFixed(1);
    const expected = 300 + ((tickIndex * 40) % 400);
    const scanned = isCritical ? expected - 19 : isWarn ? expected - 3 : expected;
    return `SHP-${4410 + tickIndex},${nowIso},${hub},${temp},${dwell},${expected},${scanned},${carrier}`;
  }

  if (lower.includes('trace_id') || lower.includes('p95_ms')) {
    const services = [
      'auth-gateway',
      'ledger-core',
      'inventory-sync',
      'checkout-orchestrator',
      'webhook-dispatcher',
    ];
    const regions = ['us-east', 'eu-west', 'us-west', 'ap-south'];
    const service = services[tickIndex % services.length];
    const region = regions[tickIndex % regions.length];
    const isCritical = tickIndex % 5 === 2;
    const isWarn = tickIndex % 4 === 1 && !isCritical;
    const p95 = isCritical ? 1480 + (tickIndex % 7) * 90 : isWarn ? 540 + (tickIndex % 5) * 40 : 38 + (tickIndex % 11) * 5;
    const errRate = isCritical ? '8.40' : isWarn ? '2.15' : '0.04';
    const rpm = 7200 + ((tickIndex * 850) % 7500);
    return `TRC-${810 + tickIndex},${nowIso},${service},${p95},${errRate},${rpm},${region}`;
  }

  // Default: payment-ledger schema
  const merchants = ['MRC-104', 'MRC-218', 'MRC-509', 'MRC-882', 'MRC-311'];
  const regions = ['us-east', 'eu-west', 'us-west', 'ap-south'];
  const merchant = merchants[tickIndex % merchants.length];
  const region = regions[tickIndex % regions.length];
  const isCritical = tickIndex % 5 === 4;
  const isWarn = tickIndex % 3 === 1 && !isCritical;
  const amount = (1200 + ((tickIndex * 1450) % 24000)).toFixed(2);
  const latency = isCritical ? 1560 + (tickIndex % 6) * 75 : isWarn ? 530 + (tickIndex % 5) * 35 : 42 + (tickIndex % 15) * 4;
  const status = isCritical
    ? tickIndex % 2 === 0
      ? 'GATEWAY_TIMEOUT'
      : 'CHARGEBACK_HOLD'
    : isWarn
    ? 'WARNING_RETRY'
    : 'SETTLED';
  return `TX-${90420 + tickIndex},${nowIso},${merchant},${amount},${latency},${status},${region}`;
}
