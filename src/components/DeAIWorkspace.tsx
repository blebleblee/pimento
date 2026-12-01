"use client";

import { useState, useEffect } from "react";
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
} from "lucide-react";
import { cleanAiResponse } from "@/lib/deai";
import { htmlToMarkdown } from "@/lib/htmlToMarkdown";
import { deobfuscateText } from "@/lib/obfuscator";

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
  mapping: string;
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

  useEffect(() => {
    fetch("/api/records?limit=20")
      .then((res) => res.json())
      .then((data) => {
        if (data.records && data.records.length > 0) {
          setRecentRecords(data.records);
          setSelectedRecordId(data.records[0].id);
        }
      })
      .catch(console.error);
  }, []);

  const handleClean = () => {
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

    if (deobfuscateTokens && selectedRecordId) {
      const found = recentRecords.find((r) => r.id === selectedRecordId);
      if (found?.mapping) {
        try {
          const mapping = JSON.parse(found.mapping);
          cleaned = deobfuscateText(cleaned, mapping);
        } catch (e) {
          console.error("Failed to parse mapping", e);
        }
      }
    }

    setOutputText(cleaned);
  };

  useEffect(() => {
    handleClean();
  }, [inputText, stripMarkdown, stripAiChatter, humanizeTone, stripAiTypography, deobfuscateTokens, selectedRecordId]);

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

  // Intercept paste event to extract rich HTML from Gemini/ChatGPT and convert to clean Markdown
  const handlePasteEvent = (e: React.ClipboardEvent) => {
    const html = e.clipboardData.getData("text/html");
    if (html) {
      const converted = htmlToMarkdown(html);
      if (converted && converted.length > 5) {
        e.preventDefault();
        setInputText(converted);
        return;
      }
    }
    const plain = e.clipboardData.getData("text/plain");
    if (plain) {
      e.preventDefault();
      setInputText(plain);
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

  const paneHeightClass = layoutMode === "stacked" ? "h-[440px]" : "h-[660px]";

  return (
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Controls Toolbar matching Obfuscator */}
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

        {/* Layout Switcher (Exact match with Obfuscator) */}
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
            <span className="hidden sm:inline">Stacked (Up/Down)</span>
          </button>
        </div>
      </div>

      {/* Mirrored Dual Panes: Grid (Split) or Stacked (Up / Down) */}
      <div
        className={
          layoutMode === "stacked"
            ? "flex flex-col gap-6"
            : "grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch"
        }
      >
        {/* Left / Top Pane: Input with View Switcher */}
        <div
          onPaste={handlePasteEvent}
          className={`bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden ${paneHeightClass}`}
        >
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
                onClick={pasteInput}
                title="Paste from clipboard"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[11px]">Paste</span>
              </button>

              <button
                onClick={() => setInputText(SAMPLE_AI_OUTPUT)}
                title="Load sample AI output"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[11px]">Sample</span>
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
            <span>{inputText.length} chars</span>
            <span>{leftView === "preview" ? "Formatted View (Default)" : "Raw Markdown Editor"}</span>
          </div>
        </div>

        {/* Right / Bottom Pane: Human Clean Output (Exact Mirror) */}
        <div
          className={`bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden ${paneHeightClass}`}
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
              {outputText.length} chars • Markdown stripped
            </span>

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
