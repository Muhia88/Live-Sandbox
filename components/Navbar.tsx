'use client';

import React, { useState } from 'react';
import { Menu, X, Cpu } from 'lucide-react';

interface NavbarProps {
  onOpenDemo: () => void;
}

export function Navbar({ onOpenDemo }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#1E293B] bg-[#060913]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Clean single-line brand wordmark */}
        <a
          href="https://infinira.org/"
          className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] rounded-sm"
        >
          <Cpu className="h-5 w-5 text-[#06B6D4]" aria-hidden="true" />
          <span>INFINIRA</span>
        </a>

        {/* Zone 2: Single-line navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          <a
            href="https://infinira.org/"
            className="text-[#94A3B8] hover:text-[#F8FAFC] hover:underline underline-offset-8 decoration-[#334155] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] rounded-sm"
          >
            Home
          </a>
          <a
            href="https://infinira.org/#services"
            className="text-[#94A3B8] hover:text-[#F8FAFC] hover:underline underline-offset-8 decoration-[#334155] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] rounded-sm"
          >
            Services
          </a>
          <a
            href="https://infinira.org/#roi"
            className="text-[#94A3B8] hover:text-[#F8FAFC] hover:underline underline-offset-8 decoration-[#334155] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] rounded-sm"
          >
            ROI Simulator
          </a>
          <a
            href="/sandbox"
            aria-current="page"
            className="text-[#06B6D4] underline underline-offset-8 decoration-2 decoration-[#06B6D4] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] rounded-sm"
          >
            Live Sandbox
          </a>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Drawer Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenDemo}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#060913] bg-[#06B6D4] hover:bg-[#22D3EE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] focus-visible:ring-offset-2 focus-visible:ring-offset-[#060913]"
          >
            Book Demo
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#1E293B] bg-[#0B1120] text-[#94A3B8] hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-b border-[#1E293B] bg-[#0B1120] px-4 py-4">
          <nav className="flex flex-col gap-3 text-sm font-medium">
            <a
              href="https://infinira.org/"
              className="py-2 text-[#94A3B8] hover:text-[#F8FAFC]"
              onClick={() => setMobileOpen(false)}
            >
              Home
            </a>
            <a
              href="https://infinira.org/#services"
              className="py-2 text-[#94A3B8] hover:text-[#F8FAFC]"
              onClick={() => setMobileOpen(false)}
            >
              Services
            </a>
            <a
              href="https://infinira.org/#roi"
              className="py-2 text-[#94A3B8] hover:text-[#F8FAFC]"
              onClick={() => setMobileOpen(false)}
            >
              ROI Simulator
            </a>
            <a
              href="/sandbox"
              aria-current="page"
              className="py-2 text-[#06B6D4] font-semibold"
              onClick={() => setMobileOpen(false)}
            >
              Live Sandbox
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
