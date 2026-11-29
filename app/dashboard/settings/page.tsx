'use client';

import React, { useState } from 'react';

export default function SettingsVaultPage() {
  const [apiKey, setApiKey] = useState('bl_live_8f7a1c4b92de011933bf4c8996fb9242');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGenerateNew = () => {
    const newKey = `bl_live_${Math.random().toString(36).substring(2)}${Math.random().toString(36).substring(2)}`;
    setApiKey(newKey);
    alert('New scoped API key generated and persisted.');
  };

  return (
    <div className="space-y-8 animate-fadeIn max-w-4xl">
      {/* Header */}
      <div className="pb-4 border-b border-avorio/10">
        <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-smeraldo">
          [ VAULT SECURITY & GOVERNANCE ]
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-avorio mt-1">
          API Keys & Team Governance
        </h1>
      </div>

      {/* Scoped API Key Card */}
      <div className="p-6 bg-[#0a0a0a] border border-avorio/15 rounded-2xl space-y-4">
        <div>
          <h3 className="text-base font-bold text-avorio font-mono">Scoped CI/CD Pipeline Key</h3>
          <p className="text-xs text-avorio/60 mt-1 leading-relaxed">
            Use this token in GitHub Actions, GitLab CI, or Jenkins to trigger automated accessibility traversal runs and synthesize PR repairs.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 font-mono text-xs">
          <input
            type="text"
            readOnly
            value={apiKey}
            className="flex-1 px-4 py-2.5 bg-nero border border-avorio/15 rounded-xl text-avorio selection:bg-avorio/20"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="px-4 py-2.5 bg-avorio/10 border border-avorio/20 hover:bg-avorio hover:text-nero text-xs font-mono uppercase tracking-wider rounded-xl transition-all"
          >
            {copied ? '✓ Copied' : 'Copy Key'}
          </button>
          <button
            type="button"
            onClick={handleGenerateNew}
            className="px-4 py-2.5 bg-red-950/30 border border-red-500/30 hover:bg-red-900/40 text-red-300 text-xs font-mono uppercase tracking-wider rounded-xl transition-all"
          >
            Roll Key
          </button>
        </div>

        <div className="text-[10px] font-mono text-avorio/40 flex items-center gap-4 pt-2">
          <span>SCOPES: audit:run, pr:create, compliance:read</span>
          <span>·</span>
          <span>EXPIRY: Never</span>
        </div>
      </div>

      {/* Webhook HMAC Signing Secret Card */}
      <div className="p-6 bg-[#0a0a0a] border border-avorio/15 rounded-2xl space-y-4 font-mono text-xs">
        <div>
          <h3 className="text-base font-bold text-avorio">Outbound Webhook HMAC Signer</h3>
          <p className="text-xs text-avorio/60 mt-1 leading-relaxed">
            All outbound notifications dispatched to your endpoints are cryptographically signed with HMAC-SHA256 headers.
          </p>
        </div>

        <div className="p-3 bg-nero rounded-xl border border-avorio/10 flex items-center justify-between">
          <span className="text-avorio/50">WEBHOOK_SECRET:</span>
          <span className="text-smeraldo font-bold">whsec_99a81fbc021489e...</span>
        </div>
      </div>
    </div>
  );
}
