import { Suspense } from 'react';
import { SandboxWorkspace } from '@/components/SandboxWorkspace';

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#060913]" />}>
      <SandboxWorkspace />
    </Suspense>
  );
}
