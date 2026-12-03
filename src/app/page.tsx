"use client";

import { useState, useEffect } from "react";
import { Navbar, ActiveTab } from "@/components/Navbar";
import { ObfuscatorWorkspace } from "@/components/ObfuscatorWorkspace";
import { DeAIWorkspace } from "@/components/DeAIWorkspace";
import { DeobfuscatorWorkspace } from "@/components/DeobfuscatorWorkspace";
import { HistoryWorkspace } from "@/components/HistoryWorkspace";
import { TermsWorkspace } from "@/components/TermsWorkspace";
import { X, History, BookOpen } from "lucide-react";
import type { ObfuscationResult } from "@/lib/obfuscator";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("obfuscate");
  const [recordCount, setRecordCount] = useState<number>(0);
  const [deobfuscateMapping, setDeobfuscateMapping] = useState<Record<string, string> | undefined>(undefined);
  const [activeSessionMapping, setActiveSessionMapping] = useState<Record<string, string> | null>(null);
  const [activeSessionRecordId, setActiveSessionRecordId] = useState<string | null>(null);

  // Modals / Drawers for config and history
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const handleScrubSuccess = (result: ObfuscationResult, recordId?: string | null) => {
    setActiveSessionMapping(result.mapping);
    setActiveSessionRecordId(recordId || null);
    refreshCount();
  };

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

  // Listen for Escape key to close modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowHistoryModal(false);
        setShowTermsModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleDeobfuscateSelect = (mapping: Record<string, string>) => {
    setDeobfuscateMapping(mapping);
    setActiveTab("deobfuscate");
    setShowHistoryModal(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0d13]">
      <Navbar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setShowHistoryModal(false);
          setShowTermsModal(false);
          setActiveTab(tab);
        }}
        recordCount={recordCount}
        onOpenHistory={() => {
          setShowTermsModal(false);
          setShowHistoryModal(true);
        }}
        onOpenTerms={() => {
          setShowHistoryModal(false);
          setShowTermsModal(true);
        }}
      />

      {/* Main Workspaces (Only primary tools - consistent layout, zero jumping) */}
      <main className="flex-1 pb-16">
        <div className={activeTab === "obfuscate" ? "block" : "hidden"}>
          <ObfuscatorWorkspace onRecordSaved={refreshCount} onScrubSuccess={handleScrubSuccess} />
        </div>

        <div className={activeTab === "deai" ? "block" : "hidden"}>
          <DeAIWorkspace />
        </div>

        <div className={activeTab === "deobfuscate" ? "block" : "hidden"}>
          <DeobfuscatorWorkspace
            initialMapping={deobfuscateMapping}
            activeSessionMapping={activeSessionMapping}
            activeSessionRecordId={activeSessionRecordId}
            isActive={activeTab === "deobfuscate"}
          />
        </div>
      </main>

      {/* History Modal Dialog (Spacious Full-Width Experience) */}
      {showHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 lg:p-6 animate-fadeIn"
        >
          {/* Backdrop */}
          <div
            onClick={() => setShowHistoryModal(false)}
            className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
          />

          {/* Dialog Container */}
          <div className="relative w-full max-w-[1720px] h-full max-h-[92vh] bg-[#0c0e14] border border-gray-800 rounded-2xl flex flex-col shadow-2xl shadow-black/80 z-10 overflow-hidden">
            {/* Header */}
            <div className="h-16 px-6 border-b border-gray-800 bg-[#11141c] flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 id="history-dialog-title" className="text-sm font-bold text-white">
                      Scrubbed History &amp; Records
                    </h2>
                    {recordCount > 0 && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono font-semibold">
                        {recordCount} total
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-400">
                    Search sessions, review side-by-side comparisons, or reverse de-obfuscate
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-500 font-mono hidden sm:inline">Press Esc to close</span>
                <button
                  onClick={() => setShowHistoryModal(false)}
                  title="Close (Esc)"
                  className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-xl transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content Body: Fills modal cleanly */}
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-4 sm:p-5">
              <HistoryWorkspace
                onDeobfuscateSelect={handleDeobfuscateSelect}
                onRecordsDeleted={refreshCount}
                isActive={showHistoryModal}
              />
            </div>
          </div>
        </div>
      )}

      {/* Custom Terms Modal Dialog */}
      {showTermsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="terms-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 lg:p-6 animate-fadeIn"
        >
          {/* Backdrop */}
          <div
            onClick={() => setShowTermsModal(false)}
            className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
          />

          {/* Dialog Container */}
          <div className="relative w-full max-w-4xl h-full max-h-[85vh] bg-[#0c0e14] border border-gray-800 rounded-2xl flex flex-col shadow-2xl shadow-black/80 z-10 overflow-hidden">
            {/* Header */}
            <div className="h-16 px-6 border-b border-gray-800 bg-[#11141c] flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="terms-dialog-title" className="text-sm font-bold text-white">
                    Custom Terms &amp; Dictionaries
                  </h2>
                  <p className="text-[11px] text-gray-400">
                    Configure company names, client codenames, and token replacement overrides
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-500 font-mono hidden sm:inline">Press Esc to close</span>
                <button
                  onClick={() => setShowTermsModal(false)}
                  title="Close (Esc)"
                  className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-xl transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <TermsWorkspace isActive={showTermsModal} />
            </div>
          </div>
        </div>
      )}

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
