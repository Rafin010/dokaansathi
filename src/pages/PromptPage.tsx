import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassButton, GlassCard } from '../components/ui/GlassUI';
import { VERBATIM_MASTER_PROMPT } from '../../shared/masterPrompt';

export const PromptPage: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(VERBATIM_MASTER_PROMPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <PageLayout title="Executed Master Prompt (Verbatim)">
      <div className="space-y-4">
        <GlassCard strong className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <GlassBadge tone="green">Verbatim Master Prompt</GlassBadge>
            <h1 className="mt-1.5 text-2xl font-extrabold text-[#17251E]">
              Executed Master Prompt
            </h1>
          </div>
          <GlassButton variant="primary" onClick={() => void handleCopy()}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied!' : 'Copy Prompt'}
          </GlassButton>
        </GlassCard>

        <GlassCard>
          <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-[#17251E]">
            {VERBATIM_MASTER_PROMPT}
          </pre>
        </GlassCard>
      </div>
    </PageLayout>
  );
};
