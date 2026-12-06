"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { usePersistedState } from "@/lib/usePersistedState";
import { useResizable } from "@/lib/useResizable";
import {
  RotateCcw,
  Copy,
  Check,
  ClipboardPaste,
  Sparkles,
  FileText,
  WrapText,
  Columns,
  Rows,
  Trash2,
  GripHorizontal,
  Code2,
  Database,
  Upload,
  Download,
} from "lucide-react";
import { deobfuscateText, isTokenMapping } from "@/lib/obfuscator";

interface RecordOption {
  id: string;
  title: string | null;
  createdAt: string;
  mapping?: string;
}

function hasEntries(mapping: Record<string, string> | null | undefined): mapping is Record<string, string> {
  return Boolean(mapping && Object.keys(mapping).length > 0);
}

function formatMapping(mapping: unknown): string {
  return JSON.stringify(mapping, null, 2);
}

interface DeobfuscatorWorkspaceProps {
  initialMapping?: Record<string, string>;
  activeSessionMapping?: Record<string, string> | null;
  activeSessionRecordId?: string | null;
  isActive?: boolean;
}

export function DeobfuscatorWorkspace({
  initialMapping,
  activeSessionMapping,
  activeSessionRecordId,
  isActive = true,
}: DeobfuscatorWorkspaceProps) {
  const [inputText, setInputText] = useState("");
  const [recentRecords, setRecentRecords] = useState<RecordOption[]>([]);
  // An active scrub session takes precedence over an initial mapping.
  const [selectedRecordId, setSelectedRecordId] = useState<string>(() =>
    hasEntries(activeSessionMapping) ? "active-session" : "custom"
  );
  const [customMappingJson, setCustomMappingJson] = useState(() =>
    hasEntries(activeSessionMapping)
      ? formatMapping(activeSessionMapping)
      : initialMapping ? formatMapping(initialMapping) : ""
  );
  const [showCustomMapping, setShowCustomMapping] = useState(() => hasEntries(initialMapping));
  const [restoredText, setRestoredText] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // File upload & drag-and-drop state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Layout & Word wrap state (matching Obfuscator & deAI)
  const [layoutMode, setLayoutMode] = usePersistedState<"split" | "stacked">(
    "pimento_pref_layout_deobfuscator",
    "split"
  );
  const [wrapInput, setWrapInput] = usePersistedState<boolean>(
    "pimento_pref_wrap_input_deobfuscator",
    true
  );
  const [wrapOutput, setWrapOutput] = usePersistedState<boolean>(
    "pimento_pref_wrap_output_deobfuscator",
    true
  );

  // Resizable split and height hook
  const {
    splitRatio,
    paneHeight,
    isResizingSplit,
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

  const fetchRecent = useCallback((signal?: AbortSignal) => {
    fetch("/api/records?view=summary&limit=25", { signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load saved dictionaries");
        const data = await res.json();
        if (data.records && !signal?.aborted) {
          setRecentRecords(data.records);
          if (data.records.length > 0 && !initialMapping && !activeSessionMapping) {
            setSelectedRecordId(data.records[0].id);
          }
        }
      })
      .catch(() => {});
  }, [initialMapping, activeSessionMapping]);

  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    fetchRecent(controller.signal);
    return () => controller.abort();
  }, [isActive, fetchRecent]);

  // React to new props during render (https://react.dev/learn/you-might-not-need-an-effect).
  const [prevInitialMapping, setPrevInitialMapping] = useState(initialMapping);
  if (initialMapping !== prevInitialMapping) {
    setPrevInitialMapping(initialMapping);
    if (hasEntries(initialMapping)) {
      setCustomMappingJson(formatMapping(initialMapping));
      setSelectedRecordId("custom");
      setShowCustomMapping(true);
    }
  }

  // When a new scrub is performed in Obfuscator, auto-select the active session dictionary
  const [prevActiveSession, setPrevActiveSession] = useState({
    mapping: activeSessionMapping,
    recordId: activeSessionRecordId,
  });
  if (activeSessionMapping !== prevActiveSession.mapping || activeSessionRecordId !== prevActiveSession.recordId) {
    setPrevActiveSession({ mapping: activeSessionMapping, recordId: activeSessionRecordId });
    if (hasEntries(activeSessionMapping)) {
      setSelectedRecordId("active-session");
      setCustomMappingJson(formatMapping(activeSessionMapping));
    }
  }

  // Show the selected saved session's mapping in customMappingJson so users can inspect/edit it
  const isSavedRecord = selectedRecordId !== "custom" && selectedRecordId !== "active-session";
  const listedMapping = isSavedRecord
    ? recentRecords.find((r) => r.id === selectedRecordId)?.mapping
    : undefined;
  const [prevSelection, setPrevSelection] = useState({ id: selectedRecordId, records: recentRecords });
  if (selectedRecordId !== prevSelection.id || recentRecords !== prevSelection.records) {
    setPrevSelection({ id: selectedRecordId, records: recentRecords });
    if (listedMapping) {
      try {
        setCustomMappingJson(formatMapping(JSON.parse(listedMapping)));
      } catch {
        // ignore
      }
    }
  }

  // Saved sessions listed without their mapping are fetched on demand
  useEffect(() => {
    if (!isSavedRecord || listedMapping) return;
    const controller = new AbortController();
    fetch(`/api/records?view=mapping&id=${encodeURIComponent(selectedRecordId)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.record?.mapping && !controller.signal.aborted) {
          try {
            setCustomMappingJson(formatMapping(JSON.parse(data.record.mapping)));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isSavedRecord, listedMapping, selectedRecordId]);

  const handleDeobfuscate = useCallback(async () => {
    if (!inputText.trim()) return;
    setLoading(true);
    setError(null);

    try {
      let mappingToUse: Record<string, string> = {};

      if (selectedRecordId === "active-session") {
        if (activeSessionMapping && Object.keys(activeSessionMapping).length > 0) {
          mappingToUse = activeSessionMapping;
        } else if (customMappingJson.trim()) {
          mappingToUse = JSON.parse(customMappingJson);
        }
      } else if (selectedRecordId === "custom") {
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
        } else {
          const response = await fetch(`/api/records?view=mapping&id=${encodeURIComponent(selectedRecordId)}`);
          if (!response.ok) throw new Error("Could not load the selected dictionary.");
          const { record } = await response.json();
          mappingToUse = JSON.parse(record.mapping);
        }
      }

      if (!isTokenMapping(mappingToUse)) {
        throw new Error("Enter a JSON object with nonempty tokens and text values.");
      }

      setRestoredText(deobfuscateText(inputText, mappingToUse));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "De-obfuscation error");
    } finally {
      setLoading(false);
    }
  }, [inputText, selectedRecordId, customMappingJson, recentRecords, activeSessionMapping]);

  // Hotkey support: Cmd+Enter / Ctrl+Enter to de-obfuscate
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleDeobfuscate();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleDeobfuscate]);

  const copyRestored = async () => {
    if (!restoredText) return;
    await navigator.clipboard.writeText(restoredText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadRestoredOutput = () => {
    if (!restoredText) return;
    const blob = new Blob([restoredText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "deobfuscated-text.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      const text = await file.text();
      setInputText(text);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const text = await file.text();
      setInputText(text);
    }
  };

  const handleJsonFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const text = await file.text();
      try {
        const parsed = JSON.parse(text);
        if (isTokenMapping(parsed)) {
          setCustomMappingJson(JSON.stringify(parsed, null, 2));
          setSelectedRecordId("custom");
          setShowCustomMapping(true);
        } else {
          setError("Selected file is not a valid token dictionary.");
        }
      } catch {
        setError("Selected file does not contain valid JSON.");
      }
    }
  };

  return (
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Top Controls Toolbar (Aligned with Obfuscator & deAI layout) */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl px-4 py-3 shadow-lg shadow-black/40 flex flex-wrap items-center justify-between gap-3">
        {/* Left Side: Dictionary Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400 mr-1 flex-shrink-0">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>Dictionary:</span>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
            <select
              disabled={loading}
              value={selectedRecordId}
              onChange={(e) => {
                setSelectedRecordId(e.target.value);
                if (e.target.value === "custom") setShowCustomMapping(true);
              }}
              className="w-full px-3 py-1.5 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-emerald-500/60 cursor-pointer font-sans"
            >
              {activeSessionMapping && Object.keys(activeSessionMapping).length > 0 && (
                <option value="active-session">
                  ⚡ Current Scrub Session ({Object.keys(activeSessionMapping).length} tokens)
                </option>
              )}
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
            className={`px-2.5 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 transition cursor-pointer flex-shrink-0 ${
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
            title="De-obfuscate to Original (Cmd+Enter)"
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-xs shadow-md transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>De-obfuscate to Original</span>
                <span className="hidden sm:inline text-[10px] bg-black/30 border border-white/20 px-1.5 py-0.5 rounded font-mono text-emerald-200">
                  ⌘+↵
                </span>
              </>
            )}
          </button>
        </div>

        {/* Right Side: Layout and Reset */}
        <div className="flex items-center gap-2">
          {/* Reset Pane Sizes */}
          <button
            onClick={resetPanes}
            title="Reset Panes to Default Dimensions (50/50, 660px)"
            className="p-1.5 rounded-xl border border-gray-800 text-gray-400 hover:text-white hover:bg-gray-800/60 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Layout switcher: Side by Side vs Stacked */}
          <div className="flex items-center gap-1 bg-[#0b0d13] p-1 rounded-xl border border-gray-800 text-xs font-medium">
            <button
              onClick={() => setLayoutMode("split")}
              title="Side by Side (Columns)"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                layoutMode === "split"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Side by Side</span>
            </button>
            <button
              onClick={() => setLayoutMode("stacked")}
              title="Stacked (One window Up, one Down)"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                layoutMode === "stacked"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Rows className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Stacked</span>
            </button>
          </div>
        </div>
      </div>

      {/* Optional Custom JSON Dictionary Drawer */}
      {showCustomMapping && (
        <div className="bg-[#141822] border border-gray-800 rounded-2xl p-4 shadow-xl space-y-2 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-semibold text-gray-200 uppercase tracking-wider">
                Manual / Custom Token Mapping
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => jsonFileInputRef.current?.click()}
                className="text-xs text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
              >
                Import JSON File
              </button>
              <button
                onClick={() => setShowCustomMapping(false)}
                className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
              >
                Hide
              </button>
            </div>
          </div>
          <p className="text-[11px] text-gray-400">
            Paste JSON token-to-value pairs, import a dictionary file, or inspect the mapping loaded from a scrubbed session.
          </p>
          <textarea
            disabled={loading}
            value={customMappingJson}
            onChange={(e) => {
              setCustomMappingJson(e.target.value);
              setSelectedRecordId("custom");
            }}
            rows={5}
            placeholder={`{\n  "[IP_1]": "192.168.1.10",\n  "[USER_1]": "johndoe",\n  "[SECRET_1]": "ghp_123456789"\n}`}
            className="w-full p-3 bg-[#0b0d13] border border-gray-800 rounded-xl text-gray-200 font-mono text-xs focus:outline-none focus:border-emerald-500/60 leading-relaxed"
          />
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 bg-red-950/40 border border-red-800/60 rounded-xl text-red-200 text-xs">
          {error}
        </div>
      )}

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.log,.json,.csv,.har,.xml,.yaml,.yml"
        className="hidden"
        onChange={handleFileInputChange}
      />
      <input
        ref={jsonFileInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleJsonFileUpload}
      />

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
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Drag & drop visual overlay */}
          {isDraggingFile && (
            <div className="absolute inset-0 z-30 bg-emerald-950/80 border-2 border-dashed border-emerald-400 rounded-2xl flex flex-col items-center justify-center pointer-events-none backdrop-blur-sm animate-fadeIn">
              <Upload className="w-12 h-12 text-emerald-400 animate-bounce mb-2" />
              <p className="text-emerald-200 font-semibold text-sm">Drop text or log file here</p>
              <p className="text-emerald-400/80 text-xs">Supports .log, .txt, .json, and more</p>
            </div>
          )}

          {/* Header */}
          <div className="h-14 px-5 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <h3 className="font-semibold text-sm text-gray-200">
                Obfuscated Input (from AI or Jira)
              </h3>
            </div>

            <div className="flex items-center gap-2">
              {/* Upload file button */}
              <button
                onClick={() => fileInputRef.current?.click()}
                title="Upload file (.log, .txt, .json)"
                className="p-1.5 rounded-lg border border-gray-800 text-gray-400 hover:text-white hover:bg-gray-800/60 text-xs flex items-center gap-1 transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[10px]">Upload</span>
              </button>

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

              {/* Word wrap toggle */}
              <button
                onClick={() => setWrapInput((prev) => !prev)}
                title={wrapInput ? "Disable Word Wrap" : "Enable Word Wrap"}
                className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition cursor-pointer ${
                  wrapInput
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
                }`}
              >
                <WrapText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[10px]">Wrap</span>
              </button>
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
                wrapInput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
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

            <div className="flex items-center gap-2">
              {/* Word wrap toggle */}
              <button
                onClick={() => setWrapOutput((prev) => !prev)}
                title={wrapOutput ? "Disable Word Wrap" : "Enable Word Wrap"}
                className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition cursor-pointer ${
                  wrapOutput
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
                }`}
              >
                <WrapText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[10px]">Wrap</span>
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#0e1118]">
            {restoredText ? (
              <pre
                className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 font-mono text-xs leading-relaxed select-all overflow-y-auto ${
                  wrapOutput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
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
            <span className="text-xs text-gray-500 font-mono">
              {restoredText ? `${restoredText.length.toLocaleString()} chars` : "Awaiting input"}
            </span>

            <div className="flex items-center gap-2">
              {restoredText && (
                <button
                  onClick={downloadRestoredOutput}
                  title="Download restored text (.txt)"
                  className="px-2.5 py-2 rounded-xl border border-gray-700/80 bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white text-xs font-medium transition flex items-center gap-1 cursor-pointer font-sans"
                >
                  <Download className="w-3.5 h-3.5 text-teal-400" />
                  <span className="hidden sm:inline">Download</span>
                </button>
              )}

              <button
                onClick={copyRestored}
                disabled={!restoredText}
                className={`px-5 py-2 rounded-xl font-medium text-xs transition-all shadow-lg flex items-center gap-2 cursor-pointer font-sans disabled:opacity-40 disabled:cursor-not-allowed ${
                  copied
                    ? "bg-teal-600 text-white shadow-teal-950/60 ring-2 ring-teal-400/40"
                    : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/50"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-100" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-emerald-200" />
                    <span>Copy Restored Text</span>
                  </>
                )}
              </button>
            </div>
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
