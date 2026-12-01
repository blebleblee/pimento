"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Sparkles,
  Copy,
  Check,
  ClipboardPaste,
  Trash2,
  FileText,
  SlidersHorizontal,
  WrapText,
  Eye,
  Code2,
  Columns,
  Rows,
  Upload,
  Download,
  GripHorizontal,
  RotateCcw,
} from "lucide-react";
import { cleanAiResponse } from "@/lib/deai";
import { htmlToMarkdown } from "@/lib/htmlToMarkdown";
import { deobfuscateText, isTokenMapping } from "@/lib/obfuscator";
import { useResizable } from "@/lib/useResizable";

const SAMPLE_AI_OUTPUT = `Certainly! Here is the summary of the production incident:

### Incident Analysis
**Root Cause:**
The service experienced an unexpected disconnect because **[USER_1]** failed to bind socket on host **[HOST_1]** at port **9200**. In order to resolve this, the pod configuration was rolled back.

* It is worth noting that the authentication token **[SECRET_1]** had expired.
* Furthermore, all incoming traffic from **[IP_1]** was rate-limited.
* Database connection string utilized: postgres://admin:secretPass123@db.internal:5432/main_db.

### Next Steps:
1. Verify permissions for **[EMAIL_1]**.
2. Run \`systemctl restart app-service\` to apply changes.

Hope this helps! Let me know if you have any questions or need further assistance.`;

interface RecordOption {
  id: string;
  title: string | null;
  createdAt: string;
}

export function DeAIWorkspace() {
  const [inputText, setInputText] = useState("");
  const [outputText, setOutputText] = useState("");
  const [copied, setCopied] = useState(false);

  // Layout switcher matching Obfuscator: "split" or "stacked"
  const [layoutMode, setLayoutMode] = useState<"split" | "stacked">("split");

  // Word wrap toggles for long lines
  const [wrapInput, setWrapInput] = useState(true);
  const [wrapOutput, setWrapOutput] = useState(true);

  // Left pane view defaults to "preview" (rendered MD format)
  const [leftView, setLeftView] = useState<"preview" | "raw">("preview");

  // Settings
  const [stripMarkdown, setStripMarkdown] = useState(true);
  const [stripAiChatter, setStripAiChatter] = useState(true);
  const [humanizeTone, setHumanizeTone] = useState(true);
  const [stripAiTypography, setStripAiTypography] = useState(true);
  const [deobfuscateTokens, setDeobfuscateTokens] = useState(false);

  // Sessions for token de-obfuscation
  const [recentRecords, setRecentRecords] = useState<RecordOption[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string>("");
  const [dictionary, setDictionary] = useState<{ id: string; mapping: Record<string, string> } | null>(null);
  const [dictionaryError, setDictionaryError] = useState(false);

  // Drag and drop state
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    storageKey: "pimento_layout_deai",
  });

  useEffect(() => {
    fetch("/api/records?view=summary&limit=20")
      .then((res) => res.json())
      .then((data) => {
        if (data.records && data.records.length > 0) {
          setRecentRecords(data.records);
          setSelectedRecordId(data.records[0].id);
        }
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    setDictionary(null);
    setDictionaryError(false);
    if (!deobfuscateTokens || !selectedRecordId) return;
    const controller = new AbortController();
    fetch(`/api/records?view=mapping&id=${encodeURIComponent(selectedRecordId)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load dictionary");
        const { record } = await response.json();
        const mapping: unknown = JSON.parse(record.mapping);
        if (!isTokenMapping(mapping)) throw new Error("Invalid dictionary");
        if (!controller.signal.aborted) setDictionary({ id: selectedRecordId, mapping });
      })
      .catch(() => {
        if (!controller.signal.aborted) setDictionaryError(true);
      });
    return () => controller.abort();
  }, [deobfuscateTokens, selectedRecordId]);

  const handleClean = useCallback(() => {
    if (!inputText.trim()) {
      setOutputText("");
      return;
    }

    let cleaned = cleanAiResponse(inputText, {
      stripMarkdown,
      stripAiChatter,
      humanizeTone,
      stripAiTypography,
    });

    if (deobfuscateTokens && dictionary?.id === selectedRecordId) {
      cleaned = deobfuscateText(cleaned, dictionary.mapping);
    }

    setOutputText(cleaned);
  }, [inputText, stripMarkdown, stripAiChatter, humanizeTone, stripAiTypography,
    deobfuscateTokens, selectedRecordId, dictionary]);

  useEffect(() => {
    handleClean();
  }, [handleClean]);

  const copyForEmail = async () => {
    if (!outputText) return;
    try {
      await navigator.clipboard.writeText(outputText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Copy failed:", err);
    }
  };

  const downloadCleanOutput = () => {
    if (!outputText) return;
    const blob = new Blob([outputText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "deai-cleaned-response.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  // Intercept paste event to extract rich HTML from Gemini/ChatGPT and convert to clean Markdown
  const handlePasteEvent = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData("text/html");
    const converted = html ? htmlToMarkdown(html) : "";
    const target = e.target;

    if (target instanceof HTMLTextAreaElement) {
      if (!converted) return;
      e.preventDefault();
      const { selectionStart, selectionEnd } = target;
      const caret = selectionStart + converted.length;
      setInputText(target.value.slice(0, selectionStart) + converted + target.value.slice(selectionEnd));
      requestAnimationFrame(() => target.setSelectionRange(caret, caret));
    } else {
      const pasted = converted || e.clipboardData.getData("text/plain");
      if (!pasted) return;
      e.preventDefault();
      setInputText(pasted);
    }
  };

  const pasteInput = async () => {
    try {
      if (navigator.clipboard.read) {
        try {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            if (item.types.includes("text/html")) {
              const blob = await item.getType("text/html");
              const html = await blob.text();
              const converted = htmlToMarkdown(html);
              if (converted && converted.length > 5) {
                setInputText(converted);
                return;
              }
            }
          }
        } catch (e) {
          console.warn("Direct HTML clipboard read skipped, falling back to readText", e);
        }
      }
      const clip = await navigator.clipboard.readText();
      if (clip) setInputText(clip);
    } catch (err) {
      console.error("Paste failed:", err);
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
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const text = await file.text();
      setInputText(text);
    }
  };

  return (
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Top Controls Toolbar */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl px-4 py-3 shadow-lg shadow-black/40 flex flex-wrap items-center justify-between gap-3">
        {/* Cleaning Rule Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400 mr-1 flex-shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <span>Rules:</span>
          </div>

          <label className="h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition select-none bg-gray-800/80 border-gray-700 text-white shadow-sm">
            <input
              type="checkbox"
              checked={stripMarkdown}
              onChange={(e) => setStripMarkdown(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-700 bg-gray-900 text-emerald-600 focus:ring-emerald-500/40"
            />
            <span className="text-emerald-400">Strip Markdown</span>
          </label>

          <label className="h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition select-none bg-gray-800/80 border-gray-700 text-white shadow-sm">
            <input
              type="checkbox"
              checked={stripAiChatter}
              onChange={(e) => setStripAiChatter(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-700 bg-gray-900 text-emerald-600 focus:ring-emerald-500/40"
            />
            <span className="text-teal-400">Remove AI Fluff</span>
          </label>

          <label className="h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition select-none bg-gray-800/80 border-gray-700 text-white shadow-sm">
            <input
              type="checkbox"
              checked={humanizeTone}
              onChange={(e) => setHumanizeTone(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-700 bg-gray-900 text-emerald-600 focus:ring-emerald-500/40"
            />
            <span className="text-cyan-400">Humanize Phrasing</span>
          </label>

          <label className="h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition select-none bg-gray-800/80 border-gray-700 text-white shadow-sm">
            <input
              type="checkbox"
              checked={stripAiTypography}
              onChange={(e) => setStripAiTypography(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-700 bg-gray-900 text-emerald-600 focus:ring-emerald-500/40"
            />
            <span className="text-teal-300">Clean Dashes (—) &amp; Quotes</span>
          </label>

          <label className="h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition select-none bg-gray-800/80 border-gray-700 text-white shadow-sm">
            <input
              type="checkbox"
              checked={deobfuscateTokens}
              onChange={(e) => setDeobfuscateTokens(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-700 bg-gray-900 text-emerald-600 focus:ring-emerald-500/40"
            />
            <span className={deobfuscateTokens ? "text-amber-400" : "text-gray-400"}>
              De-obfuscate Tokens
            </span>
          </label>

          {recentRecords.length > 0 && (
            <div
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs transition ${
                deobfuscateTokens
                  ? "bg-gray-800/90 border-amber-500/40 text-amber-300"
                  : "bg-gray-900/60 border-gray-800 text-gray-400"
              }`}
            >
              <span className="text-[10px] uppercase font-mono tracking-wider text-gray-500">
                Session:
              </span>
              <select
                value={selectedRecordId}
                onChange={(e) => {
                  setSelectedRecordId(e.target.value);
                  setDeobfuscateTokens(true);
                }}
                className="bg-transparent text-xs text-gray-200 focus:outline-none cursor-pointer max-w-[200px] truncate"
                title="Select recorded session mapping"
              >
                {recentRecords.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[#141822] text-gray-200">
                    {r.title || "Untitled Snippet"}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {deobfuscateTokens && dictionaryError && (
          <p role="alert" className="text-sm text-red-400">Could not load the selected dictionary.</p>
        )}

        {/* Right Side Options & Layout Switcher */}
        <div className="flex items-center gap-2">
          {/* Reset Pane Dimensions */}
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

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.log"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* Dual Panes: Grid (Split) or Stacked */}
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
        {/* Left / Top Pane: Input with View Switcher */}
        <div
          style={{ height: `${paneHeight}px` }}
          className={`bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden relative ${
            layoutMode === "split" ? "w-full lg:w-[calc(var(--split-left)-6px)] lg:flex-none" : "w-full"
          }`}
          onPaste={handlePasteEvent}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Drag & drop visual overlay */}
          {isDraggingFile && (
            <div className="absolute inset-0 z-30 bg-emerald-950/80 border-2 border-dashed border-emerald-400 rounded-2xl flex flex-col items-center justify-center pointer-events-none backdrop-blur-sm animate-fadeIn">
              <Upload className="w-12 h-12 text-emerald-400 animate-bounce mb-2" />
              <p className="text-emerald-200 font-semibold text-sm">Drop file to clean</p>
              <p className="text-emerald-400/80 text-xs">Supports .txt and .md files</p>
            </div>
          )}

          {/* Header */}
          <div className="h-14 px-5 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            {/* View Switcher: Formatted MD by default */}
            <div className="flex items-center gap-1 bg-[#0b0d13] p-1 rounded-lg border border-gray-800/80 text-xs">
              <button
                onClick={() => setLeftView("preview")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  leftView === "preview" ? "bg-emerald-600 text-white" : "text-gray-400 hover:text-white"
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Formatted MD</span>
              </button>
              <button
                onClick={() => setLeftView("raw")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  leftView === "raw" ? "bg-emerald-600 text-white" : "text-gray-400 hover:text-white"
                }`}
              >
                <Code2 className="w-3 h-3" />
                <span>Raw Markdown</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setWrapInput(!wrapInput)}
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
                onClick={() => fileInputRef.current?.click()}
                title="Upload text or markdown file"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-teal-400" />
                <span className="text-[11px] hidden sm:inline">Upload</span>
              </button>

              <button
                onClick={pasteInput}
                title="Paste from clipboard"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[11px] hidden sm:inline">Paste</span>
              </button>

              <button
                onClick={() => setInputText(SAMPLE_AI_OUTPUT)}
                title="Load sample AI output"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[11px] hidden sm:inline">Sample</span>
              </button>

              {inputText && (
                <button
                  onClick={() => {
                    setInputText("");
                    setOutputText("");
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
            {leftView === "preview" ? (
              <div
                tabIndex={0}
                className={`w-full h-full p-4 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 text-xs leading-relaxed overflow-y-auto outline-none focus:border-emerald-500/60 transition ${
                  wrapInput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                }`}
              >
                {inputText ? (
                  renderMarkdownPreview(inputText)
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-gray-800/80 rounded-xl bg-[#0b0d13]/50">
                    <ClipboardPaste className="w-10 h-10 text-emerald-500/40 mb-3" />
                    <h4 className="text-xs font-semibold text-gray-300 mb-1">
                      Paste Formatted Gemini / ChatGPT Response
                    </h4>
                    <p className="text-[11px] text-gray-500 max-w-xs">
                      Press <kbd className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 font-mono">⌘+V</kbd> or click Paste.
                      Rich formatting is automatically preserved.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Paste AI answer containing markdown, bullet points, or 'Certainly! Here is...' fluff..."
                className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 placeholder-gray-600 font-mono text-xs leading-relaxed resize-none focus:outline-none focus:border-emerald-500/60 transition ${
                  wrapInput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                }`}
              />
            )}
          </div>

          {/* Footer */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0 text-xs text-gray-400 font-mono">
            <span>{inputText.length.toLocaleString()} chars</span>
            <span>{leftView === "preview" ? "Formatted View" : "Raw Markdown Editor"}</span>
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

        {/* Right / Bottom Pane: Human Clean Output (Exact Mirror) */}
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
                Human-Like Output (Ready for Email / Ticket)
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setWrapOutput(!wrapOutput)}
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

              {outputText && (
                <button
                  onClick={copyForEmail}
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
                      <span>Copy for Email</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Body */}
          <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#0e1118]">
            {outputText ? (
              <textarea
                value={outputText}
                onChange={(e) => setOutputText(e.target.value)}
                className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 font-sans text-xs leading-relaxed resize-none focus:outline-none focus:border-emerald-500/60 ${
                  wrapOutput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                }`}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-gray-800/80 rounded-xl bg-[#0b0d13]/50">
                <FileText className="w-10 h-10 text-gray-600 mb-2" />
                <h4 className="text-xs font-semibold text-gray-400">Ready to clean AI output</h4>
                <p className="text-[11px] text-gray-500 max-w-xs mt-1">
                  Paste any Gemini or ChatGPT response on the left to instantly strip markdown and robotic fluff.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
            <span className="text-xs text-gray-500 font-mono">
              {outputText.length.toLocaleString()} chars • Cleaned
            </span>

            <div className="flex items-center gap-2">
              {outputText && (
                <button
                  onClick={downloadCleanOutput}
                  title="Download clean text (.txt)"
                  className="px-2.5 py-2 rounded-xl border border-gray-700/80 bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white text-xs font-medium transition flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-teal-400" />
                  <span className="hidden sm:inline">Download</span>
                </button>
              )}

              <button
                onClick={copyForEmail}
                disabled={!outputText}
                className={`px-5 py-2 rounded-xl font-medium text-xs transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  copied
                    ? "bg-teal-600 text-white shadow-teal-950/60 ring-2 ring-teal-400/40"
                    : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/50"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-100" />
                    <span>Copied to Clipboard!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-emerald-200" />
                    <span>Copy for Email</span>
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

// Lightweight, secure markdown visual preview for AI output
function renderMarkdownPreview(md: string) {
  const lines = md.split("\n");
  const renderedElements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBlockLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("```")) {
      if (inCodeBlock) {
        renderedElements.push(
          <pre
            key={`code-${i}`}
            className="my-2 p-3 rounded-lg bg-[#07080b] border border-gray-800 font-mono text-[11px] text-emerald-300 overflow-x-auto"
          >
            {codeBlockLines.join("\n")}
          </pre>
        );
        codeBlockLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBlockLines.push(line);
      continue;
    }

    if (line.startsWith("### ")) {
      renderedElements.push(
        <h3 key={i} className="text-sm font-bold text-emerald-400 mt-3 mb-1">
          {line.replace("### ", "")}
        </h3>
      );
    } else if (line.startsWith("## ")) {
      renderedElements.push(
        <h2 key={i} className="text-base font-bold text-emerald-300 mt-4 mb-1">
          {line.replace("## ", "")}
        </h2>
      );
    } else if (line.startsWith("# ")) {
      renderedElements.push(
        <h1 key={i} className="text-lg font-extrabold text-white mt-4 mb-2">
          {line.replace("# ", "")}
        </h1>
      );
    } else if (line.startsWith("* ") || line.startsWith("- ")) {
      renderedElements.push(
        <li key={i} className="ml-4 list-disc text-gray-300 my-0.5">
          {renderFormattedInline(line.slice(2))}
        </li>
      );
    } else if (line.trim() === "") {
      renderedElements.push(<div key={i} className="h-2" />);
    } else {
      renderedElements.push(
        <p key={i} className="text-gray-300 my-1">
          {renderFormattedInline(line)}
        </p>
      );
    }
  }

  return <div>{renderedElements}</div>;
}

function renderFormattedInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);

  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 mx-0.5 rounded bg-gray-800 text-teal-300 font-mono text-[11px] border border-gray-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}
