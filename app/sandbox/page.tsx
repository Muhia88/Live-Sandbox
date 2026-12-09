import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SandboxWorkspace } from '@/components/SandboxWorkspace';

export const metadata: Metadata = {
  title: 'Infinira Live Sandbox — "Innervate" Enterprise Workflow Engine',
  description:
    "Test Infinira's AI-native workflow engine live in your browser. Parse messy invoices, catch SLA anomalies, and auto-route enterprise inquiries in milliseconds.",
};

export default function SandboxPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#060913]" />}>
      <SandboxWorkspace />
    </Suspense>
  );
}
