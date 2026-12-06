"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import {
  Copy,
  Check,
  ClipboardPaste,
  Trash2,
  FileCode,
  Sparkles,
  SlidersHorizontal,
  Table,
  Eye,
  CheckCircle2,
  WrapText,
  Tag,
  Columns,
  Rows,
  Upload,
  Download,
  GripHorizontal,
  RotateCcw,
  ShieldOff,
  ShieldAlert,
  AlertCircle,
  FileText,
} from "lucide-react";
import { ObfuscationResult, obfuscateText, type ObfuscationFormatMode } from "@/lib/obfuscator";
import { useResizable } from "@/lib/useResizable";
import { usePersistedState } from "@/lib/usePersistedState";

interface ObfuscatorWorkspaceProps {
  onRecordSaved?: () => void;
  onScrubSuccess?: (result: ObfuscationResult, recordId?: string | null) => void;
}

const SAMPLE_LOG = `2026-12-01T14:32:01.412Z [ERROR] Failed to synchronize node with cluster:
Connection refused from client_ip 192.168.1.105:9200 to master srv-k8s-prod01.internal.corp
Failed DB connect: postgres://dbadmin:superSecretPass99@db-cluster.internal:5432/production_warehouse?ssl=true
Transaction UUID: 7e2f5b64-16a8-4c12-9c3f-c6b7593d62ea failed for user 'johndoe'.
User authentication used bearer token:
Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
Contact lead developer at john.doe@acme-corp.com or security admin at sec-ops@acme-corp.com.
Temporary debug dump saved to /home/johndoe/debug/dump.json.
Retrying connection to secondary 192.168.1.105:9200 via interface eth0 MAC 00:1A:2B:3C:4D:5E.`;

export function ObfuscatorWorkspace({ onRecordSaved, onScrubSuccess }: ObfuscatorWorkspaceProps) {
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ObfuscationResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeView, setActiveView] = usePersistedState<"text" | "diff" | "mapping">("pimento_pref_view_obfuscator", "text");

  // Layout switcher: "split" (side-by-side) or "stacked" (one up, one down)
  const [layoutMode, setLayoutMode] = usePersistedState<"split" | "stacked">("pimento_pref_layout_obfuscator", "split");

  // Word wrap toggles for long lines
  const [wrapInput, setWrapInput] = usePersistedState<boolean>("pimento_pref_wrap_input_obfuscator", true);
  const [wrapOutput, setWrapOutput] = usePersistedState<boolean>("pimento_pref_wrap_output_obfuscator", true);

  // Scrubber Rule toggles
  const [maskIps, setMaskIps] = usePersistedState<boolean>("pimento_pref_mask_ips", true);
  const [maskEmails, setMaskEmails] = usePersistedState<boolean>("pimento_pref_mask_emails", true);
  const [maskHostnames, setMaskHostnames] = usePersistedState<boolean>("pimento_pref_mask_hostnames", true);
  const [maskUsers, setMaskUsers] = usePersistedState<boolean>("pimento_pref_mask_users", true);
  const [maskSecrets, setMaskSecrets] = usePersistedState<boolean>("pimento_pref_mask_secrets", true);
  const [maskDbUrls, setMaskDbUrls] = usePersistedState<boolean>("pimento_pref_mask_db_urls", true);
  const [maskUuids, setMaskUuids] = usePersistedState<boolean>("pimento_pref_mask_uuids", true);
  const [maskMacs, setMaskMacs] = usePersistedState<boolean>("pimento_pref_mask_macs", true);
  const [maskFinancial, setMaskFinancial] = usePersistedState<boolean>("pimento_pref_mask_financial", true);
  const [useCustomTerms, setUseCustomTerms] = usePersistedState<boolean>("pimento_pref_custom_terms", true);

  // Format mode: "tokens" ([TAG_N]) vs "format-preserving" (RFC 5737 IPs, cluster.internal, operator usernames)
  const [formatMode, setFormatMode] = usePersistedState<ObfuscationFormatMode>("pimento_pref_format_mode", "tokens");
  // True Secrets Scrubbing: Permanent <REDACTED> omitting secrets from dictionary
  const [hardRedactSecrets, setHardRedactSecrets] = usePersistedState<boolean>("pimento_pref_hard_redact_secrets", false);

  // Storage / Privacy options
  const [saveToHistory, setSaveToHistory] = usePersistedState<boolean>("pimento_pref_save_to_history", false);
  const activeRequest = useRef<AbortController | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Drag and drop state
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Search text for the mapping dictionary
  const [dictSearch, setDictSearch] = useState("");

  // Optional custom title
  const [title, setTitle] = useState("");
  const [showTitleInput, setShowTitleInput] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Resizable split and height hook
  const {
    splitRatio,
    paneHeight,
    containerRef,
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

  // A result is only valid for the input and options that produced it: clear it during
  // render when any of them change, and cancel any request still running for the old ones.
  const scrubInputs = [inputText, maskIps, maskEmails, maskHostnames, maskUsers, maskSecrets,
    maskDbUrls, maskUuids, maskMacs, maskFinancial, formatMode, hardRedactSecrets, useCustomTerms];
  const [prevScrubInputs, setPrevScrubInputs] = useState(scrubInputs);
  if (scrubInputs.some((value, i) => !Object.is(value, prevScrubInputs[i]))) {
    setPrevScrubInputs(scrubInputs);
    setResult(null);
    setErrorMessage(null);
    setLoading(false);
  }

  useLayoutEffect(() => () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
  }, [inputText, maskIps, maskEmails, maskHostnames, maskUsers, maskSecrets,
    maskDbUrls, maskUuids, maskMacs, maskFinancial, formatMode, hardRedactSecrets, useCustomTerms]);

  const copyToClipboard = useCallback(async (textToCopy?: string) => {
    const text = textToCopy ?? result?.obfuscatedText;
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (error) {
      console.error("Failed to copy", error);
    }
  }, [result]);

  const handleObfuscate = useCallback(async (autoCopy = false) => {
    if (!inputText.trim() || activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    const { signal } = controller;
    setLoading(true);
    setErrorMessage(null);
    setResult(null);

    const config = {
      maskIps, maskEmails, maskHostnames, maskUsers, maskSecrets, maskDbUrls,
      maskUuids, maskMacs, maskFinancial, formatMode, hardRedactSecrets, useCustomTerms,
    };

    try {
      let response: Response | undefined;
      if (saveToHistory) {
        response = await fetch("/api/obfuscate", {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: inputText, title: title.trim() || undefined, config, saveRecord: true }),
        }).catch(() => undefined);
        if (signal.aborted) return;
        if (response?.ok) {
          const data = await response.json();
          if (signal.aborted) return;
          setResult(data.result);
          if (autoCopy) await copyToClipboard(data.result.obfuscatedText);
          if (data.recordId) onRecordSaved?.();
          onScrubSuccess?.(data.result, data.recordId);
          return;
        }
      }

      let customTerms = [];
      if (useCustomTerms) {
        const terms = await fetch("/api/terms?view=scrub", { signal }).then(async (res) => {
          if (!res.ok) throw new Error("Custom terms unavailable");
          return (await res.json()).terms;
        }).catch(() => null);
        if (signal.aborted) return;
        if (!terms) {
          setErrorMessage("Custom terms are unavailable. Reconnect or turn off Custom Terms to scrub locally.");
          return;
        }
        customTerms = terms;
      }

      const localResult = obfuscateText(inputText, { ...config, customTerms });
      setResult(localResult);
      onScrubSuccess?.(localResult, null);
      if (saveToHistory) {
        setErrorMessage(response
          ? "Scrubbed locally. The server could not confirm a history save."
          : "Scrubbed locally. Check history to see whether the server saved the request.");
      }
      if (autoCopy) await copyToClipboard(localResult.obfuscatedText);
    } catch {
      if (!signal.aborted) setErrorMessage("Scrubbing could not complete. Try again.");
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setLoading(false);
      }
    }
  }, [inputText, maskIps, maskEmails, maskHostnames, maskUsers, maskSecrets, maskDbUrls,
    maskUuids, maskMacs, maskFinancial, formatMode, hardRedactSecrets, useCustomTerms, saveToHistory, title, copyToClipboard, onRecordSaved, onScrubSuccess]);

  const pasteFromClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        setInputText(clipText);
      }
    } catch (err) {
      console.error("Clipboard paste failed:", err);
    }
  };

  // File drag & drop handling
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
      if (!title) {
        setTitle(file.name);
        setShowTitleInput(true);
      }
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const text = await file.text();
      setInputText(text);
      if (!title) {
        setTitle(file.name);
        setShowTitleInput(true);
      }
    }
  };

  // Download sanitized text file
  const downloadSanitizedText = () => {
    if (!result?.obfuscatedText) return;
    const blob = new Blob([result.obfuscatedText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sanitized-${title ? title.replace(/\s+/g, "_") : "log"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export mapping dictionary as JSON
  const exportDictionaryJson = () => {
    if (!result?.mapping) return;
    const blob = new Blob([JSON.stringify(result.mapping, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mapping-${title ? title.replace(/\s+/g, "_") : "dictionary"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Keyboard shortcut: Cmd/Ctrl + Enter
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleObfuscate(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleObfuscate]);

  const totalReplacements = result
    ? Object.values(result.stats || {}).reduce((acc, c) => acc + c, 0)
    : 0;

  return (
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Top Controls Toolbar */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl px-4 py-3 shadow-lg shadow-black/40 flex flex-wrap items-center justify-between gap-3">
        {/* Left Side: Save to History / Incognito Toggle & Rules Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Incognito / History Toggle */}
          <button
            onClick={() => setSaveToHistory((prev) => !prev)}
            title={saveToHistory ? "History Saving Active (Click to disable)" : "Incognito Mode (Not saved to DB)"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer select-none ${
              saveToHistory
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 shadow-sm"
                : "bg-amber-500/10 border-amber-500/30 text-amber-300 shadow-sm"
            }`}
          >
            {saveToHistory ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Save to History</span>
              </>
            ) : (
              <>
                <ShieldOff className="w-3.5 h-3.5 text-amber-400" />
                <span>Incognito (No DB)</span>
              </>
            )}
          </button>

          <div className="w-px h-5 bg-gray-800 hidden sm:block mx-1" />

          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400 mr-1 flex-shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <span>Rules:</span>
          </div>

          {[
            { id: "ips", label: "IPs", checked: maskIps, setter: setMaskIps, color: "text-emerald-400" },
            { id: "hosts", label: "Hostnames", checked: maskHostnames, setter: setMaskHostnames, color: "text-teal-400" },
            { id: "emails", label: "Emails", checked: maskEmails, setter: setMaskEmails, color: "text-green-400" },
            { id: "users", label: "Users & Paths", checked: maskUsers, setter: setMaskUsers, color: "text-cyan-400" },
            { id: "secrets", label: "Keys & Secrets", checked: maskSecrets, setter: setMaskSecrets, color: "text-amber-400" },
            { id: "dburls", label: "DB URLs", checked: maskDbUrls, setter: setMaskDbUrls, color: "text-rose-400" },
            { id: "uuids", label: "UUIDs", checked: maskUuids, setter: setMaskUuids, color: "text-emerald-300" },
            { id: "macs", label: "MACs", checked: maskMacs, setter: setMaskMacs, color: "text-teal-300" },
            { id: "financial", label: "Financial", checked: maskFinancial, setter: setMaskFinancial, color: "text-amber-300" },
            { id: "custom", label: "Custom", checked: useCustomTerms, setter: setUseCustomTerms, color: "text-emerald-400" },
          ].map((rule) => (
            <label
              key={rule.id}
              className={`h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition select-none ${
                rule.checked
                  ? "bg-gray-800/80 border-gray-700 text-white shadow-sm"
                  : "bg-transparent border-gray-800/60 text-gray-500 hover:text-gray-300"
              }`}
            >
              <input
                type="checkbox"
                checked={rule.checked}
                onChange={(e) => rule.setter(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-gray-700 bg-gray-900 text-emerald-600 focus:ring-emerald-500/40"
              />
              <span className={rule.checked ? rule.color : ""}>{rule.label}</span>
            </label>
          ))}
        </div>

        {/* Right Side Options: Format Mode, Hard Redaction, Reset & Layout */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Format Mode Selector: Tokens vs Format-Preserving */}
          <div className="flex items-center gap-1 bg-[#0b0d13] p-1 rounded-xl border border-gray-800 text-xs font-medium select-none">
            <button
              onClick={() => setFormatMode("tokens")}
              title="Explicit Tokens Mode (e.g. [IP_1], [HOST_1]) - Best for sharing and human audit"
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                formatMode === "tokens"
                  ? "bg-gray-800 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Tokens [TAG]
            </button>
            <button
              onClick={() => setFormatMode("format-preserving")}
              title="Format-Preserving Mode (RFC 5737 IPs, cluster.internal, operator usernames) - Best for tools, SIEMs & parsers"
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                formatMode === "format-preserving"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <span>Format-Preserving</span>
            </button>
          </div>

          {/* Hard Redact Secrets Toggle */}
          <button
            onClick={() => setHardRedactSecrets((prev) => !prev)}
            title={
              hardRedactSecrets
                ? "Permanent Secrets Redaction Active: Passwords, keys, and cards permanently scrubbed to <REDACTED_*> and omitted from dictionary (Click to use reversible tokens)"
                : "Reversible Secrets Mode: Passwords and keys mapped to tokens in dictionary (Click for permanent one-way redaction)"
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer select-none ${
              hardRedactSecrets
                ? "bg-rose-500/10 border-rose-500/30 text-rose-300 shadow-sm"
                : "bg-transparent border-gray-800 text-gray-400 hover:text-gray-300 hover:border-gray-700"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span className="hidden xl:inline">
              {hardRedactSecrets ? "Hard Redact Secrets" : "Hard Redact: Off"}
            </span>
            <span className="xl:hidden">
              {hardRedactSecrets ? "Hard Redact" : "Redact: Off"}
            </span>
          </button>

          {/* Reset Pane Sizes */}
          <button
            onClick={resetPanes}
            title="Reset Panes to Default Dimensions (50/50, 660px)"
            className="p-1.5 rounded-xl border border-gray-800 text-gray-400 hover:text-white hover:bg-gray-800/60 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Layout Mode Switcher */}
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

      {/* Optional Error/Warning Notice */}
      {errorMessage && (
        <div className="bg-amber-950/40 border border-amber-800/60 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-amber-400 hover:text-white text-xs underline cursor-pointer ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.log,.json,.csv,.har,.xml,.yaml,.yml"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* Dual Panes Container with Resizing */}
      <div
        ref={containerRef}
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
        {/* Left / Top Pane: Raw Input */}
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
              <p className="text-emerald-200 font-semibold text-sm">Drop log or text file here</p>
              <p className="text-emerald-400/80 text-xs">Supports .log, .txt, .json, .csv, and more</p>
            </div>
          )}

          {/* Header */}
          <div className="h-14 px-5 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <h2 className="font-semibold text-sm text-gray-200">Raw Input (Confidential)</h2>
            </div>

            <div className="flex items-center gap-1.5">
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

              <button
                onClick={() => setShowTitleInput((prev) => !prev)}
                title="Add snippet title/tag"
                className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition cursor-pointer ${
                  showTitleInput || title
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[10px]">Title</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                title="Upload log or text file"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-teal-400" />
                <span className="text-[11px] hidden sm:inline">Upload</span>
              </button>

              <button
                onClick={pasteFromClipboard}
                title="Paste from clipboard"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[11px] hidden sm:inline">Paste</span>
              </button>

              <button
                onClick={() => setInputText(SAMPLE_LOG)}
                title="Load realistic sample incident log"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <FileCode className="w-3.5 h-3.5 text-teal-400" />
                <span className="text-[11px] hidden sm:inline">Sample</span>
              </button>

              {inputText && (
                <button
                  onClick={() => {
                    setInputText("");
                    setResult(null);
                  }}
                  title="Clear input"
                  className="p-1.5 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Optional Title input bar */}
          {showTitleInput && (
            <div className="px-5 py-2 bg-[#0d0f15] border-b border-gray-800/60 flex items-center gap-2 flex-shrink-0 animate-fadeIn">
              <span className="text-[11px] text-gray-400 font-mono">Title:</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Jira TICKET-1049 Log..."
                className="flex-1 px-2.5 py-1 bg-[#0b0d13] border border-gray-800 rounded-md text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500/60"
              />
            </div>
          )}

          {/* Textarea Body */}
          <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#0e1118]">
            <textarea
              ref={textareaRef}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Paste logs, stack traces, configs, or drop .log/.txt files here to scrub..."
              className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 placeholder-gray-600 font-mono text-xs leading-relaxed resize-none focus:outline-none focus:ring-1 focus:ring-emerald-500/50 focus:border-emerald-500/60 transition overflow-y-auto ${
                wrapInput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
              }`}
            />
          </div>

          {/* Footer */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
            <div className="text-xs text-gray-400 font-mono">
              {inputText.length.toLocaleString()} chars •{" "}
              {inputText.split("\n").filter(Boolean).length.toLocaleString()} lines
            </div>

            <button
              onClick={() => handleObfuscate(true)}
              disabled={loading || !inputText.trim()}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-xs shadow-lg shadow-emerald-950/50 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
                  <span>Scrub &amp; Copy</span>
                  <span className="text-[10px] bg-emerald-900/60 text-emerald-200 border border-emerald-500/30 px-1.5 py-0.5 rounded font-mono">
                    ⌘+↵
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Draggable Vertical Divider Handle (only visible in side-by-side mode on large screens) */}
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

        {/* Right / Bottom Pane: Safe Output (Exact Mirror) */}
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
              <h2 className="font-semibold text-sm text-gray-200">Safe Output (Sanitized)</h2>
            </div>

            <div className="flex items-center gap-2">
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

              {/* View tabs */}
              <div className="flex items-center gap-1 bg-[#0b0d13] p-1 rounded-lg border border-gray-800/80 text-xs">
                <button
                  onClick={() => setActiveView("text")}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    activeView === "text" ? "bg-emerald-600 text-white" : "text-gray-400 hover:text-white"
                  }`}
                >
                  Clean Text
                </button>
                <button
                  onClick={() => setActiveView("diff")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    activeView === "diff" ? "bg-emerald-600 text-white" : "text-gray-400 hover:text-white"
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>Diff</span>
                </button>
                <button
                  onClick={() => setActiveView("mapping")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    activeView === "mapping" ? "bg-emerald-600 text-white" : "text-gray-400 hover:text-white"
                  }`}
                >
                  <Table className="w-3 h-3" />
                  <span>Dict ({result ? Object.keys(result.mapping).length : 0})</span>
                </button>
              </div>
            </div>
          </div>

          {/* Optional Sub-header matching left's title height when shown */}
          {showTitleInput && (
            <div className="px-5 py-2 bg-[#0d0f15] border-b border-gray-800/60 flex items-center justify-between text-xs text-gray-400 flex-shrink-0">
              <span className="font-mono text-[11px]">
                {result ? `${totalReplacements.toLocaleString()} entities masked` : "Awaiting input"}
              </span>
              <span className="text-[11px] text-gray-500">
                {result ? `${Object.keys(result.mapping).length} unique tokens` : ""}
              </span>
            </div>
          )}

          {/* Output Content Body */}
          <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#0e1118]">
            {result ? (
              <div className="w-full h-full flex flex-col">
                {activeView === "text" && (
                  <pre
                    className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 font-mono text-xs leading-relaxed select-all overflow-y-auto ${
                      wrapOutput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                    }`}
                  >
                    {result.obfuscatedText}
                  </pre>
                )}

                {activeView === "diff" && (
                  <div
                    className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 font-mono text-xs leading-relaxed overflow-y-auto ${
                      wrapOutput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                    }`}
                  >
                    <VisualDiff result={result} />
                  </div>
                )}

                {activeView === "mapping" && (
                  <div className="w-full h-full flex flex-col bg-[#0b0d13] rounded-xl border border-gray-800">
                    <div className="p-2 border-b border-gray-800/80 bg-[#141822] rounded-t-xl sticky top-0 flex-shrink-0">
                      <input
                        type="text"
                        placeholder="Search tokens or values..."
                        value={dictSearch}
                        onChange={(e) => setDictSearch(e.target.value)}
                        className="w-full px-3 py-1.5 bg-[#0b0d13] border border-gray-700/80 rounded-lg text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500/60 font-mono"
                      />
                    </div>
                    <div className="flex-1 overflow-y-auto">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-[#141822] text-gray-400 border-b border-gray-800 sticky top-0">
                          <tr>
                            <th className="p-2.5">Synthetic Token</th>
                            <th className="p-2.5">Original Sensitive Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800/60">
                          {Object.entries(result.mapping)
                            .filter(([token, orig]) => 
                              !dictSearch || 
                              token.toLowerCase().includes(dictSearch.toLowerCase()) || 
                              orig.toLowerCase().includes(dictSearch.toLowerCase())
                            )
                            .map(([token, orig]) => (
                              <tr key={token} className="hover:bg-gray-800/30">
                                <td className="p-2.5 text-emerald-400 font-semibold">{token}</td>
                                <td className="p-2.5 text-gray-300 break-all">{orig}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-gray-800/80 rounded-xl bg-[#0b0d13]/50">
                <div className="w-12 h-12 rounded-2xl bg-gray-800/50 flex items-center justify-center text-gray-500 mb-3">
                  <Sparkles className="w-6 h-6 text-gray-600" />
                </div>
                <h3 className="text-sm font-medium text-gray-300 mb-1">Awaiting Text Input</h3>
                <p className="text-xs text-gray-500 max-w-sm">
                  Paste or drag logs on the left and click &quot;Scrub &amp; Copy&quot; or press{" "}
                  <kbd className="px-1 py-0.5 rounded bg-gray-800 text-gray-300 font-mono">⌘/Ctrl+Enter</kbd>
                </p>
              </div>
            )}
          </div>

          {/* Footer with Copy, Download, and Export */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-1.5 overflow-hidden">
              {result && totalReplacements > 0 ? (
                <div className="flex items-center gap-1.5 text-xs text-gray-400 font-mono truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                  <span>{totalReplacements.toLocaleString()} scrubbed</span>
                  <div className="hidden sm:flex items-center gap-1 ml-1">
                    {Object.entries(result.stats || {}).slice(0, 3).map(([k, v]) => (
                      <span key={k} className="px-1.5 py-0.2 rounded text-[10px] bg-gray-800 text-gray-300">
                        {k}:{v}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <span className="text-xs text-gray-500 font-mono">Ready to scrub</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Download Clean Output Button */}
              {result && (
                <button
                  onClick={downloadSanitizedText}
                  title="Download sanitized text (.txt)"
                  className="px-2.5 py-2 rounded-xl border border-gray-700/80 bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white text-xs font-medium transition flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-teal-400" />
                  <span className="hidden sm:inline">Download</span>
                </button>
              )}

              {/* Export Dict Button */}
              {result && Object.keys(result.mapping).length > 0 && (
                <button
                  onClick={exportDictionaryJson}
                  title="Export token mapping dictionary (.json)"
                  className="px-2.5 py-2 rounded-xl border border-gray-700/80 bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white text-xs font-medium transition flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Dict JSON</span>
                </button>
              )}

              {/* Copy Obfuscated Button */}
              <button
                onClick={() => copyToClipboard()}
                disabled={!result}
                className={`px-5 py-2 rounded-xl font-medium text-xs transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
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
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Workspace Height Drag Resize Handle */}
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

// Helper to render interactive highlighted tokens with safety cap for huge texts
function VisualDiff({ result }: { result: ObfuscationResult }) {
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  if (!result || !result.obfuscatedText) return null;

  const tokenRegex = /(\[[A-Z0-9_-]+\])/g;
  const parts = result.obfuscatedText.split(tokenRegex);

  // Guard against massive logs freezing the DOM
  const MAX_RENDER_PARTS = 1500;
  const isCapped = parts.length > MAX_RENDER_PARTS;
  const displayParts = isCapped ? parts.slice(0, MAX_RENDER_PARTS) : parts;

  const handleCopy = (original: string, token: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(original).catch(() => {});
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 1500);
  };

  return (
    <>
      {isCapped && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-amber-950/40 border border-amber-800/60 text-amber-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
          <span>
            Showing first {MAX_RENDER_PARTS.toLocaleString()} tokens of {parts.length.toLocaleString()} to keep the browser smooth. Switch to &quot;Clean Text&quot; view to see the complete log.
          </span>
        </div>
      )}
      {displayParts.map((part, index) => {
        const original = result.mapping[part];
        if (original) {
          let badgeStyle = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/40";
          if (part.startsWith("[IP")) badgeStyle = "bg-teal-500/20 text-teal-300 border-teal-500/40 hover:bg-teal-500/40";
          else if (part.startsWith("[EMAIL")) badgeStyle = "bg-green-500/20 text-green-300 border-green-500/40 hover:bg-green-500/40";
          else if (part.startsWith("[HOST")) badgeStyle = "bg-cyan-500/20 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/40";
          else if (part.startsWith("[USER")) badgeStyle = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/40";
          else if (part.startsWith("[SECRET") || part.startsWith("[PRIVATE_KEY")) badgeStyle = "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/40";
          else if (part.startsWith("[DB_URL") || part.startsWith("[SECRET_URL")) badgeStyle = "bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/40";
          else if (part.startsWith("[UUID")) badgeStyle = "bg-teal-500/20 text-teal-200 border-teal-500/40 hover:bg-teal-500/40";
          else if (part.startsWith("[MAC")) badgeStyle = "bg-emerald-500/20 text-emerald-200 border-emerald-500/40 hover:bg-emerald-500/40";

          return (
            <span
              key={index}
              onClick={(e) => handleCopy(original, part, e)}
              title={`Original: ${original}\nClick to copy original value`}
              className={`inline-block px-1.5 py-0.5 mx-0.5 rounded text-[11px] font-bold border transition-all cursor-pointer relative group ${badgeStyle}`}
            >
              {copiedToken === part ? (
                <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Copied</span>
              ) : (
                part
              )}
            </span>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}
