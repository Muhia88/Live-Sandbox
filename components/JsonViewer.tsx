'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface JsonViewerProps {
  data: unknown;
}

function renderHighlightedLine(line: string, index: number): React.ReactNode {
  // Match key-value pairs cleanly without dangerouslySetInnerHTML
  const keyValMatch = line.match(/^(\s*)("[^"]+")(\s*:\s*)(.*)$/);
  if (keyValMatch) {
    const [, indent, key, colon, rest] = keyValMatch;
    const isStringVal = /^".*"[,]?$/.test(rest);
    const isNumberVal = /^-?\d+(?:\.\d+)?[,]?$/.test(rest);
    const isBoolOrNull = /^(true|false|null)[,]?$/.test(rest);
    const isNegativeBool = /^false[,]?$/.test(rest);

    let valClass = 'text-[#94A3B8]';
    if (isStringVal) valClass = 'text-[#10B981]';
    else if (isNumberVal) valClass = 'text-[#F59E0B]';
    else if (isNegativeBool) valClass = 'text-[#EF4444]';
    else if (isBoolOrNull) valClass = 'text-[#06B6D4]';

    return (
      <div key={index} className="leading-6">
        <span>{indent}</span>
        <span className="text-[#06B6D4]">{key}</span>
        <span className="text-[#64748B]">{colon}</span>
        <span className={valClass}>{rest}</span>
      </div>
    );
  }

  const trimmed = line.trim();
  if (/^".*"[,]?$/.test(trimmed)) {
    return (
      <div key={index} className="leading-6 text-[#10B981]">
        {line}
      </div>
    );
  }

  return (
    <div key={index} className="leading-6 text-[#94A3B8]">
      {line}
    </div>
  );
}

export function JsonViewer({ data }: JsonViewerProps) {
  const [copied, setCopied] = useState(false);

  const formatted = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const lines = useMemo(() => formatted.split('\n'), [formatted]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-lg border border-[#1E293B] bg-[#080D1A] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#1E293B] px-4 py-2.5 bg-[#0B1120]">
        <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
          Normalized JSON · {lines.length} lines
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded border border-[#1E293B] bg-[#080D1A] px-2.5 py-1 text-xs font-medium text-[#F8FAFC] hover:border-[#06B6D4] hover:text-[#06B6D4] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#10B981]" />
              <span className="text-[#10B981]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy JSON</span>
            </>
          )}
        </button>
      </div>
      <pre className="ide-scroll max-h-[500px] overflow-auto p-4 font-mono text-xs tabular-nums">
        <code>{lines.map((line, idx) => renderHighlightedLine(line, idx))}</code>
      </pre>
    </div>
  );
}
