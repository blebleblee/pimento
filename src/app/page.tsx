"use client";

import { useState, useEffect } from "react";
import { Navbar, ActiveTab } from "@/components/Navbar";
import { ObfuscatorWorkspace } from "@/components/ObfuscatorWorkspace";
import { DeAIWorkspace } from "@/components/DeAIWorkspace";
import { HistoryWorkspace } from "@/components/HistoryWorkspace";
import { TermsWorkspace } from "@/components/TermsWorkspace";
import { DeobfuscatorWorkspace } from "@/components/DeobfuscatorWorkspace";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("obfuscate");
  const [recordCount, setRecordCount] = useState<number>(0);
  const [deobfuscateMapping, setDeobfuscateMapping] = useState<Record<string, string> | undefined>(undefined);

  const refreshCount = async () => {
    try {
      const res = await fetch("/api/records?countOnly=true");
      const data = await res.json();
      if (res.ok && typeof data.totalCount === "number") {
        setRecordCount(data.totalCount);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    refreshCount();
  }, []);

  const handleDeobfuscateSelect = (mapping: Record<string, string>) => {
    setDeobfuscateMapping(mapping);
    setActiveTab("deobfuscate");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0d13]">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        recordCount={recordCount}
      />

      <main className="flex-1 pb-16">
        {activeTab === "obfuscate" && (
          <ObfuscatorWorkspace onRecordSaved={refreshCount} />
        )}

        {activeTab === "deai" && <DeAIWorkspace />}

        {activeTab === "deobfuscate" && (
          <DeobfuscatorWorkspace initialMapping={deobfuscateMapping} />
        )}

        {activeTab === "history" && (
          <HistoryWorkspace onDeobfuscateSelect={handleDeobfuscateSelect} onRecordsDeleted={refreshCount} />
        )}

        {activeTab === "terms" && <TermsWorkspace />}
      </main>

      {/* Modern Status Footer */}
      <footer className="border-t border-gray-800/80 bg-[#0e1118]/80 py-4 text-center text-xs text-gray-500 font-mono">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Pimento Server: Local &amp; Private</span>
          </div>
          <div>
            Built for safe logs &amp; reports • Consistent Pseudonymization • deAI Cleaner
          </div>
        </div>
      </footer>
    </div>
  );
}
