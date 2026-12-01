"use client";

import { useState, useEffect } from "react";
import { RotateCcw, Copy, Check, ClipboardPaste, Sparkles, FileText, CheckCircle2, WrapText } from "lucide-react";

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
  const [selectedRecordId, setSelectedRecordId] = useState<string>("");
  const [customMappingJson, setCustomMappingJson] = useState("");
  const [restoredText, setRestoredText] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);

  useEffect(() => {
    fetch("/api/records?limit=20")
      .then((res) => res.json())
      .then((data) => {
        if (data.records) {
          setRecentRecords(data.records);
          if (data.records.length > 0 && !initialMapping) {
            setSelectedRecordId(data.records[0].id);
          }
        }
      })
      .catch(console.error);
  }, [initialMapping]);

  useEffect(() => {
    if (initialMapping && Object.keys(initialMapping).length > 0) {
      setCustomMappingJson(JSON.stringify(initialMapping, null, 2));
      setSelectedRecordId("custom");
    }
  }, [initialMapping]);

  const handleDeobfuscate = async () => {
    if (!inputText.trim()) return;
    setLoading(true);

    try {
      let mappingToUse: Record<string, string> = {};

      if (selectedRecordId === "custom") {
        if (customMappingJson.trim()) {
          mappingToUse = JSON.parse(customMappingJson);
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
      }
    } catch (err) {
      console.error("De-obfuscation error:", err);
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
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Description */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-5 shadow-lg shadow-black/40">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0 text-emerald-400">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-gray-200">Reverse De-obfuscator</h2>
            <p className="text-xs text-gray-400 mt-1 leading-relaxed">
              When an AI model or Jira teammate replies with solutions referring to synthetic tokens
              (e.g., <code className="text-emerald-400">[IP_1]</code>, <code className="text-emerald-400">[USER_1]</code>),
              paste the text here to automatically translate everything back into the real values.
            </p>
          </div>
        </div>
      </div>

      {/* Mapping Selection Bar */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-4 shadow-lg shadow-black/40 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
          <span>Target Session Dictionary:</span>
        </div>

        <div className="flex items-center gap-3 flex-1 max-w-xl">
          <select
            value={selectedRecordId}
            onChange={(e) => setSelectedRecordId(e.target.value)}
            className="w-full px-3 py-1.5 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-emerald-500/60 cursor-pointer"
          >
            {recentRecords.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title || "Untitled Snippet"} — {new Date(r.createdAt).toLocaleDateString()}
              </option>
            ))}
            <option value="custom">Manual / Custom JSON Dictionary</option>
          </select>
        </div>
      </div>

      {selectedRecordId === "custom" && (
        <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-4 shadow-lg shadow-black/40">
          <label className="block text-xs font-medium text-gray-400 mb-2 font-mono">
            Custom JSON Mapping: {`{ "[TOKEN]": "Original Value" }`}
          </label>
          <textarea
            value={customMappingJson}
            onChange={(e) => setCustomMappingJson(e.target.value)}
            rows={4}
            placeholder='{ "[IP_1]": "192.168.1.100", "[USER_1]": "johndoe" }'
            className="w-full p-3 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs font-mono text-gray-300 placeholder-gray-600 focus:outline-none focus:border-emerald-500/60"
          />
        </div>
      )}

      {/* Mirrored Dual Panes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Input Text containing tokens */}
        <div className="bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden h-[620px]">
          <div className="h-14 px-5 py-3 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <h3 className="font-semibold text-sm text-gray-200">
              Obfuscated Input (from AI or Jira)
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setWrapLines(!wrapLines)}
                className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition cursor-pointer ${
                  wrapLines
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
                }`}
              >
                <WrapText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[10px]">Wrap</span>
              </button>

              <button
                onClick={async () => {
                  const clip = await navigator.clipboard.readText();
                  if (clip) setInputText(clip);
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-700/60 transition cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                <span>Paste</span>
              </button>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col min-h-0 bg-[#0e1118]">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="e.g. The root cause is that [USER_1] cannot access host [HOST_1] on [IP_1]..."
              className={`w-full h-full p-3.5 bg-[#0b0d13] border border-gray-800/90 rounded-xl text-gray-200 placeholder-gray-600 font-mono text-xs leading-relaxed resize-none focus:outline-none focus:border-emerald-500/60 transition ${
                wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
              }`}
            />
          </div>

          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
            <span className="text-xs text-gray-400 font-mono">{inputText.length} chars</span>
            <button
              onClick={handleDeobfuscate}
              disabled={loading || !inputText.trim()}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-xs shadow-md transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>De-obfuscate to Original</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Restored Text (Exact Mirror) */}
        <div className="bg-[#141822] border border-gray-800/80 rounded-2xl flex flex-col shadow-xl shadow-black/40 overflow-hidden h-[620px]">
          <div className="h-14 px-5 py-3 border-b border-gray-800/80 flex items-center justify-between bg-[#11141c] flex-shrink-0">
            <h3 className="font-semibold text-sm text-gray-200">
              Restored Result (Real Names &amp; IPs)
            </h3>
            {restoredText && (
              <span className="flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Decoded
              </span>
            )}
          </div>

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

          <div className="h-14 px-5 border-t border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
            <span className="text-xs text-gray-500 font-mono">
              {restoredText ? `${restoredText.length} chars` : "Awaiting input"}
            </span>

            <button
              onClick={copyRestored}
              disabled={!restoredText}
              className={`px-5 py-2 rounded-xl font-medium text-xs transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                copied
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-600 hover:bg-emerald-500 text-white"
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Copied to Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Restored Text</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
