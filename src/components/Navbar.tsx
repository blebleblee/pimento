"use client";

import { LogOut, History, Shield, BookOpen, RotateCcw, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";

export type ActiveTab = "obfuscate" | "deai" | "deobfuscate" | "history" | "terms";

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  recordCount?: number;
}

export function Navbar({ activeTab, setActiveTab, recordCount = 0 }: NavbarProps) {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="border-b border-gray-800/80 bg-[#11141c]/95 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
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

        {/* Tab Navigation */}
        <nav className="flex items-center gap-1 bg-[#0b0d13] p-1 rounded-xl border border-gray-800/80">
          <button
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

          <button
            onClick={() => setActiveTab("history")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === "history"
                ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/50"
                : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/40"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
            {recordCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-gray-700/60 text-gray-300">
                {recordCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("terms")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === "terms"
                ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/50"
                : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/40"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Custom Terms</span>
          </button>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleLogout}
            title="Log Out"
            className="p-2 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg border border-transparent hover:border-emerald-500/20 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
