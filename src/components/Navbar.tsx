"use client";

import { LogOut, History, Shield, BookOpen, RotateCcw, Sparkles } from "lucide-react";
import { useState } from "react";

export type ActiveTab = "obfuscate" | "deai" | "deobfuscate";

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  recordCount?: number;
  onOpenHistory: () => void;
  onOpenTerms: () => void;
}

export function Navbar({
  activeTab,
  setActiveTab,
  recordCount = 0,
  onOpenHistory,
  onOpenTerms,
}: NavbarProps) {
  const [logoutError, setLogoutError] = useState(false);

  const handleLogout = async () => {
    setLogoutError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");
      window.location.replace("/login");
    } catch {
      setLogoutError(true);
    }
  };

  return (
    <header className="border-b border-gray-800/80 bg-[#11141c]/95 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-[1920px] w-full mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:h-16 lg:flex-nowrap lg:px-8 lg:py-0">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab("obfuscate")}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-lg shadow-md shadow-emerald-950/40 group-hover:scale-105 transition-transform">
              🌶️
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white tracking-tight text-lg">Pimento</span>
              </div>
              <p className="text-[11px] text-gray-400 -mt-0.5">Instant privacy</p>
            </div>
          </button>
        </div>

        {/* Primary Workflow Tabs */}
        <nav
          aria-label="Workspaces"
          className="order-last flex w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-gray-800/80 bg-[#0b0d13] p-1 lg:order-none lg:w-auto lg:flex-nowrap"
        >
          <button
            aria-pressed={activeTab === "obfuscate"}
            onClick={() => setActiveTab("obfuscate")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === "obfuscate"
                ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/50"
                : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/40"
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Obfuscator</span>
          </button>

          <button
            aria-pressed={activeTab === "deai"}
            onClick={() => setActiveTab("deai")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === "deai"
                ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/50"
                : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/40"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>deAI</span>
          </button>

          <button
            aria-pressed={activeTab === "deobfuscate"}
            onClick={() => setActiveTab("deobfuscate")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === "deobfuscate"
                ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/50"
                : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/40"
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>De-obfuscator</span>
          </button>
        </nav>

        {/* Right Config & Utility Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* History Button (Modal/Drawer) */}
          <button
            onClick={onOpenHistory}
            title="Browse Scrubbed Sessions & Records"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-800 bg-[#0b0d13] text-gray-300 hover:text-white hover:border-gray-700 hover:bg-gray-800/40 text-xs font-medium transition cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden md:inline">History</span>
            {recordCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono font-semibold">
                {recordCount}
              </span>
            )}
          </button>

          {/* Custom Terms Button (Modal/Drawer) */}
          <button
            onClick={onOpenTerms}
            title="Configure Custom Dictionary Terms"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-800 bg-[#0b0d13] text-gray-300 hover:text-white hover:border-gray-700 hover:bg-gray-800/40 text-xs font-medium transition cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-teal-400" />
            <span className="hidden md:inline">Custom Terms</span>
          </button>

          <div className="w-px h-5 bg-gray-800 hidden sm:block" />

          {/* Logout */}
          <button
            onClick={handleLogout}
            title="Log Out"
            className="p-2 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg border border-transparent hover:border-emerald-500/20 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
          {logoutError && (
            <span className="text-xs text-rose-400">Logout failed</span>
          )}
        </div>
      </div>
    </header>
  );
}
