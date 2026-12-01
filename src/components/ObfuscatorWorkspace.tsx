"use client";

import { useState, useEffect, useRef } from "react";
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
} from "lucide-react";
import { ObfuscationResult } from "@/lib/obfuscator";

interface ObfuscatorWorkspaceProps {
  onRecordSaved?: () => void;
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

export function ObfuscatorWorkspace({ onRecordSaved }: ObfuscatorWorkspaceProps) {
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ObfuscationResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeView, setActiveView] = useState<"text" | "diff" | "mapping">("text");

  // Layout switcher: "split" (side-by-side) or "stacked" (one up, one down)
  const [layoutMode, setLayoutMode] = useState<"split" | "stacked">("split");

  // Word wrap toggles for long lines
  const [wrapInput, setWrapInput] = useState(true);
  const [wrapOutput, setWrapOutput] = useState(true);

  // Scrubber Rule toggles
  const [maskIps, setMaskIps] = useState(true);
  const [maskEmails, setMaskEmails] = useState(true);
  const [maskHostnames, setMaskHostnames] = useState(true);
  const [maskUsers, setMaskUsers] = useState(true);
  const [maskSecrets, setMaskSecrets] = useState(true);
  const [maskDbUrls, setMaskDbUrls] = useState(true);
  const [maskUuids, setMaskUuids] = useState(true);
  const [maskMacs, setMaskMacs] = useState(true);
  const [useCustomTerms, setUseCustomTerms] = useState(true);

  // Optional custom title
  const [title, setTitle] = useState("");
  const [showTitleInput, setShowTitleInput] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleObfuscate = async (autoCopy = false) => {
    if (!inputText.trim()) return;
    setLoading(true);

    try {
      const res = await fetch("/api/obfuscate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: inputText,
          title: title.trim() || undefined,
          config: {
            maskIps,
            maskEmails,
            maskHostnames,
            maskUsers,
            maskSecrets,
            maskDbUrls,
            maskUuids,
            maskMacs,
            useCustomTerms,
          },
          saveRecord: true,
        }),
      });

      const data = await res.json();
      if (res.ok && data.result) {
        setResult(data.result);
        if (autoCopy) {
          await copyToClipboard(data.result.obfuscatedText);
        }
        if (onRecordSaved) onRecordSaved();
      }
    } catch (err) {
      console.error("Obfuscation error:", err);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async (textToCopy?: string) => {
    const text = textToCopy || result?.obfuscatedText;
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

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
  }, [
    inputText,
    maskIps,
    maskEmails,
    maskHostnames,
    maskUsers,
    maskSecrets,
    maskDbUrls,
    maskUuids,
    maskMacs,
    useCustomTerms,
    title,
  ]);

  const totalReplacements = result
    ? Object.values(result.stats || {}).reduce((acc, c) => acc + c, 0)
    : 0;

  const paneHeightClass = layoutMode === "stacked" ? "h-[440px]" : "h-[660px]";

  return (
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Controls Toolbar */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl px-4 py-3 shadow-lg shadow-black/40 flex flex-wrap items-center justify-between gap-3">
        {/* Rules Buttons */}
        <div className="flex flex-wrap items-center gap-2">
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

        {/* Layout Switcher */}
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
        {/* Left / Top Pane: Raw Input */}
        <div
          className={`bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden ${paneHeightClass}`}
        >
          {/* Header */}
          <div className="h-14 px-5 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <h2 className="font-semibold text-sm text-gray-200">Raw Input (Confidential)</h2>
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
                onClick={() => setShowTitleInput(!showTitleInput)}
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
                onClick={pasteFromClipboard}
                title="Paste from clipboard"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[11px]">Paste</span>
              </button>

              <button
                onClick={() => setInputText(SAMPLE_LOG)}
                title="Load realistic sample incident log"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <FileCode className="w-3.5 h-3.5 text-teal-400" />
                <span className="text-[11px]">Sample</span>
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
              placeholder="Paste logs, stack traces, configs, connection strings, or emails here to scrub..."
              className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 placeholder-gray-600 font-mono text-xs leading-relaxed resize-none focus:outline-none focus:ring-1 focus:ring-emerald-500/50 focus:border-emerald-500/60 transition overflow-y-auto ${
                wrapInput ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
              }`}
            />
          </div>

          {/* Footer */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
            <div className="text-xs text-gray-400 font-mono">
              {inputText.length} chars • {inputText.split("\n").filter(Boolean).length} lines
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

        {/* Right / Bottom Pane: Safe Output (Exact Mirror) */}
        <div
          className={`bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden ${paneHeightClass}`}
        >
          {/* Header */}
          <div className="h-14 px-5 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <h2 className="font-semibold text-sm text-gray-200">Safe Output (Sanitized)</h2>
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
                {result ? `${totalReplacements} entities masked` : "Awaiting input"}
              </span>
              <span className="text-[11px] text-gray-500">
                {result ? `${Object.keys(result.mapping).length} unique tokens` : ""}
              </span>
            </div>
          )}

          {/* Output Content Body (Exact matching height) */}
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
                    {renderVisualDiff(result)}
                  </div>
                )}

                {activeView === "mapping" && (
                  <div className="w-full h-full overflow-y-auto rounded-xl border border-gray-800 bg-[#0b0d13]">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-[#141822] text-gray-400 border-b border-gray-800 sticky top-0">
                        <tr>
                          <th className="p-2.5">Synthetic Token</th>
                          <th className="p-2.5">Original Sensitive Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800/60">
                        {Object.entries(result.mapping).map(([token, orig]) => (
                          <tr key={token} className="hover:bg-gray-800/30">
                            <td className="p-2.5 text-emerald-400 font-semibold">{token}</td>
                            <td className="p-2.5 text-gray-300 break-all">{orig}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                  Paste your text on the left and click &quot;Scrub &amp; Copy&quot; or press{" "}
                  <kbd className="px-1 py-0.5 rounded bg-gray-800 text-gray-300 font-mono">⌘/Ctrl+Enter</kbd>
                </p>
              </div>
            )}
          </div>

          {/* Footer (Exact Mirror) */}
          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-1.5 overflow-hidden">
              {result && totalReplacements > 0 ? (
                <div className="flex items-center gap-1.5 text-xs text-gray-400 font-mono truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                  <span>{totalReplacements} scrubbed</span>
                  <div className="hidden sm:flex items-center gap-1">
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
                  <span>Copied to Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-emerald-200" />
                  <span>Copy Obfuscated</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper to render interactive highlighted tokens
function renderVisualDiff(result: ObfuscationResult) {
  if (!result || !result.obfuscatedText) return null;

  const tokenRegex = /(\[[A-Z0-9_-]+\])/g;
  const parts = result.obfuscatedText.split(tokenRegex);

  return parts.map((part, index) => {
    const original = result.mapping[part];
    if (original) {
      let badgeStyle = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
      if (part.startsWith("[IP")) badgeStyle = "bg-teal-500/20 text-teal-300 border-teal-500/40";
      else if (part.startsWith("[EMAIL")) badgeStyle = "bg-green-500/20 text-green-300 border-green-500/40";
      else if (part.startsWith("[HOST")) badgeStyle = "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
      else if (part.startsWith("[USER")) badgeStyle = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
      else if (part.startsWith("[SECRET") || part.startsWith("[PRIVATE_KEY")) badgeStyle = "bg-amber-500/20 text-amber-300 border-amber-500/40";
      else if (part.startsWith("[DB_URL") || part.startsWith("[SECRET_URL")) badgeStyle = "bg-rose-500/20 text-rose-300 border-rose-500/40";
      else if (part.startsWith("[UUID")) badgeStyle = "bg-teal-500/20 text-teal-200 border-teal-500/40";
      else if (part.startsWith("[MAC")) badgeStyle = "bg-emerald-500/20 text-emerald-200 border-emerald-500/40";

      return (
        <span
          key={index}
          title={`Original: ${original}`}
          className={`inline-block px-1.5 py-0.5 mx-0.5 rounded text-[11px] font-bold border transition hover:scale-105 cursor-help ${badgeStyle}`}
        >
          {part}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}
