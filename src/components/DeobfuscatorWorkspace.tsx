"use client";

import { useState, useEffect } from "react";
import { usePersistedState } from "@/lib/usePersistedState";
import { useResizable } from "@/lib/useResizable";
import {
  RotateCcw,
  Copy,
  Check,
  ClipboardPaste,
  Sparkles,
  FileText,
  CheckCircle2,
  WrapText,
  Columns,
  Rows,
  Trash2,
  GripHorizontal,
  Code2,
  Database,
} from "lucide-react";
import { isTokenMapping } from "@/lib/obfuscator";

interface RecordOption {
  id: string;
  title: string | null;
  createdAt: string;
  mapping: string;
}

interface DeobfuscatorWorkspaceProps {
  initialMapping?: Record<string, string>;
}

export function DeobfuscatorWorkspace({ initialMapping }: DeobfuscatorWorkspaceProps) {
  const [inputText, setInputText] = useState("");
  const [recentRecords, setRecentRecords] = useState<RecordOption[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string>("custom");
  const [customMappingJson, setCustomMappingJson] = useState(() =>
    initialMapping ? JSON.stringify(initialMapping, null, 2) : ""
  );
  const [showCustomMapping, setShowCustomMapping] = useState(false);
  const [restoredText, setRestoredText] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Layout & Word wrap state (matching Obfuscator & deAI)
  const [layoutMode, setLayoutMode] = usePersistedState<"split" | "stacked">(
    "pimento_pref_layout_deobfuscator",
    "split"
  );
  const [wrapLines, setWrapLines] = usePersistedState<boolean>(
    "pimento_pref_wrap_deobfuscator",
    true
  );

  // Resizable split and height hook
  const {
    splitRatio,
    paneHeight,
    isResizingSplit,
    isResizingHeight,
    onSplitResizeStart,
    onHeightResizeStart,
    resetPanes,
  } = useResizable({
    initialRatio: 50,
    minRatio: 25,
    maxRatio: 75,
    initialHeight: 660,
    minHeight: 380,
    maxHeight: 1200,
    storageKey: "pimento_shared_workspace_layout",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/records?view=summary&limit=25", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load saved dictionaries");
        const data = await res.json();
        if (data.records && !controller.signal.aborted) {
          setRecentRecords(data.records);
          if (data.records.length > 0 && !initialMapping) {
            setSelectedRecordId(data.records[0].id);
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("Could not load saved dictionaries.");
        }
      });
    return () => controller.abort();
  }, [initialMapping]);

  useEffect(() => {
    if (initialMapping && Object.keys(initialMapping).length > 0) {
      setCustomMappingJson(JSON.stringify(initialMapping, null, 2));
      setSelectedRecordId("custom");
      setShowCustomMapping(true);
    }
  }, [initialMapping]);

  const handleDeobfuscate = async () => {
    if (!inputText.trim()) return;
    setLoading(true);
    setError(null);

    try {
      let mappingToUse: Record<string, string> = {};

      if (selectedRecordId === "custom") {
        if (customMappingJson.trim()) {
          const parsed = JSON.parse(customMappingJson);
          if (!isTokenMapping(parsed)) {
            throw new Error("Invalid dictionary mapping format.");
          }
          mappingToUse = parsed;
        }
      } else {
        const found = recentRecords.find((r) => r.id === selectedRecordId);
        if (found?.mapping) {
          mappingToUse = JSON.parse(found.mapping);
        }
      }

      const res = await fetch("/api/deobfuscate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: inputText,
          mapping: mappingToUse,
          recordId: selectedRecordId !== "custom" ? selectedRecordId : undefined,
        }),
      });

      const data = await res.json();
      if (res.ok && data.originalText !== undefined) {
        setRestoredText(data.originalText);
      } else {
        throw new Error(data.error || "De-obfuscation failed.");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "De-obfuscation error");
    } finally {
      setLoading(false);
    }
  };

  const copyRestored = async () => {
    if (!restoredText) return;
    await navigator.clipboard.writeText(restoredText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4">
      {/* Top Controls Bar (Matching Obfuscator & deAI layout height) */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-3 sm:p-4 shadow-lg shadow-black/40 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Dictionary Selector */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-[280px] max-w-xl">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0 text-emerald-400">
            <Database className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <select
              disabled={loading}
              value={selectedRecordId}
              onChange={(e) => {
                setSelectedRecordId(e.target.value);
                if (e.target.value === "custom") setShowCustomMapping(true);
              }}
              className="w-full px-3 py-1.5 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-emerald-500/60 cursor-pointer font-sans"
            >
              {recentRecords.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title || "Scrub Session"} — {new Date(r.createdAt).toLocaleDateString()}
                </option>
              ))}
              <option value="custom">Manual / Custom JSON Dictionary</option>
            </select>
          </div>

          <button
            onClick={() => setShowCustomMapping((prev) => !prev)}
            title="Edit Custom Mapping JSON"
            className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition cursor-pointer flex-shrink-0 ${
              showCustomMapping || selectedRecordId === "custom"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">JSON Map</span>
          </button>
        </div>

        {/* Center / Action: De-obfuscate button */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleDeobfuscate}
            disabled={loading || !inputText.trim()}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-xs shadow-md transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>De-obfuscate to Original</span>
              </>
            )}
          </button>
        </div>

        {/* Right Side: Layout and Reset */}
        <div className="flex items-center gap-2">
          {/* Word Wrap Toggle */}
          <button
            onClick={() => setWrapLines((prev) => !prev)}
            title={wrapLines ? "Disable Word Wrap" : "Enable Word Wrap"}
            className={`p-1.5 rounded-xl border text-xs flex items-center gap-1 transition cursor-pointer ${
              wrapLines
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[10px]">Wrap</span>
          </button>

          {/* Layout switcher: Split vs Stacked */}
          <div className="flex items-center bg-[#0b0d13] p-1 rounded-xl border border-gray-800/80">
            <button
              onClick={() => setLayoutMode("split")}
              title="Side-by-Side Split View"
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                layoutMode === "split"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setLayoutMode("stacked")}
              title="Stacked View (One Above Other)"
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                layoutMode === "stacked"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Rows className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Reset Panes to Default Dimensions */}
          <button
            onClick={resetPanes}
            title="Reset Panes to Default Dimensions (50/50, 660px)"
            className="p-1.5 rounded-xl border border-gray-800 text-gray-400 hover:text-white hover:bg-gray-800/60 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-gray-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Optional Custom JSON Mapping Panel */}
      {showCustomMapping && (
        <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-4 shadow-lg shadow-black/40 animate-fadeIn">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-gray-300 font-mono">
              Custom Dictionary JSON: {`{ "[TOKEN]": "Original Value" }`}
            </label>
            <button
              onClick={() => setShowCustomMapping(false)}
              className="text-xs text-gray-500 hover:text-gray-300 transition cursor-pointer"
            >
              Hide Panel
            </button>
          </div>
          <textarea
            disabled={loading}
            value={customMappingJson}
            onChange={(e) => setCustomMappingJson(e.target.value)}
            rows={3}
            placeholder='{ "[IP_1]": "192.168.1.100", "[USER_1]": "johndoe" }'
            className="w-full p-3 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs font-mono text-gray-300 placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 resize-none"
          />
        </div>
      )}

      {/* Mirrored Resizable Dual Panes */}
      <div
        style={
          {
            "--split-left": `${splitRatio}%`,
            "--split-right": `${100 - splitRatio}%`,
          } as React.CSSProperties
        }
        className={
          layoutMode === "stacked"
            ? "flex flex-col gap-6"
            : "flex flex-col lg:flex-row items-stretch relative gap-4 lg:gap-0"
        }
      >
        {/* Left Pane: Obfuscated Input containing tokens */}
        <div
          style={{ height: `${paneHeight}px` }}
          className={`bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden relative ${
            layoutMode === "split" ? "w-full lg:w-[calc(var(--split-left)-6px)] lg:flex-none" : "w-full"
          }`}
        >
          {/* Header */}
          <div className="h-14 px-5 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <h3 className="font-semibold text-sm text-gray-200">
                Obfuscated Input (from AI or Jira)
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={loading}
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    if (clip) setInputText(clip);
                  } catch {
                    // ignore
                  }
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer disabled:opacity-50"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                <span>Paste</span>
              </button>

              {inputText && (
                <button
                  disabled={loading}
                  onClick={() => {
                    setInputText("");
                    setRestoredText("");
                  }}
                  title="Clear input"
                  className="p-1.5 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Body */}
          <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#0e1118]">
            <textarea
              disabled={loading}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="e.g. The root cause is that [USER_1] cannot access host [HOST_1] on [IP_1]..."
              className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 placeholder-gray-600 font-mono text-xs leading-relaxed resize-none focus:outline-none focus:border-emerald-500/60 transition ${
                wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
              }`}
            />
          </div>

          {/* Footer */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0 text-xs text-gray-400 font-mono">
            <span>{inputText.length.toLocaleString()} chars</span>
            <span>Awaiting de-obfuscation</span>
          </div>
        </div>

        {/* Draggable Vertical Divider Handle */}
        {layoutMode === "split" && (
          <div
            onMouseDown={onSplitResizeStart}
            onTouchStart={onSplitResizeStart}
            title="Drag horizontally to resize columns"
            className="hidden lg:flex items-center justify-center w-3 cursor-col-resize group select-none transition-all z-20 hover:w-3"
          >
            <div
              className={`w-1 h-14 rounded-full transition-colors ${
                isResizingSplit ? "bg-emerald-400 h-24" : "bg-gray-700/80 group-hover:bg-emerald-500"
              }`}
            />
          </div>
        )}

        {/* Right Pane: Restored Result (Real Names & IPs) */}
        <div
          style={{ height: `${paneHeight}px` }}
          className={`bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden ${
            layoutMode === "split" ? "w-full lg:w-[calc(var(--split-right)-6px)] lg:flex-none" : "w-full"
          }`}
        >
          {/* Header */}
          <div className="h-14 px-5 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <h3 className="font-semibold text-sm text-gray-200">
                Restored Result (Real Names &amp; IPs)
              </h3>
            </div>

            {restoredText && (
              <button
                onClick={copyRestored}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1.5 cursor-pointer ${
                  copied
                    ? "bg-teal-600 text-white"
                    : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950/50"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Restored</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Body */}
          <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#0e1118]">
            {restoredText ? (
              <pre
                className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 font-mono text-xs leading-relaxed select-all overflow-y-auto ${
                  wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                }`}
              >
                {restoredText}
              </pre>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-gray-800/80 rounded-xl bg-[#0b0d13]/50">
                <FileText className="w-10 h-10 text-gray-600 mb-2" />
                <h4 className="text-xs font-semibold text-gray-400">No output yet</h4>
                <p className="text-[11px] text-gray-500 max-w-xs mt-1">
                  Paste the response containing tokens on the left to reveal original values.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0 text-xs text-gray-400 font-mono">
            <span>{restoredText ? `${restoredText.length.toLocaleString()} chars` : "Awaiting input"}</span>
            {restoredText && (
              <span className="flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Decoded</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Draggable Vertical Workspace Height Handle */}
      <div
        onMouseDown={onHeightResizeStart}
        onTouchStart={onHeightResizeStart}
        title="Drag up/down to adjust workspace height"
        className="w-full flex items-center justify-center py-2 cursor-row-resize group select-none hover:bg-gray-800/20 rounded-xl transition"
      >
        <div className="flex items-center gap-2 text-gray-600 group-hover:text-emerald-400 transition-colors text-[11px] font-mono">
          <GripHorizontal className="w-4 h-4" />
          <span className="opacity-0 group-hover:opacity-100 transition-opacity">
            Drag to resize workspace height ({paneHeight}px)
          </span>
        </div>
      </div>
    </div>
  );
}
