"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Search,
  Calendar,
  Copy,
  Check,
  Trash2,
  FileText,
  RotateCcw,
  WrapText,
  HardDrive,
  ChevronDown,
  Layers,
} from "lucide-react";

interface RecordItem {
  id: string;
  title: string | null;
  originalText: string;
  obfuscatedText: string;
  mapping: string;
  stats: string | null;
  createdAt: string;
}

type RecordSummary = Pick<RecordItem, "id" | "title" | "createdAt" | "stats">;
const PAGE_SIZE = 50;

interface HistoryWorkspaceProps {
  onRecordsDeleted?: () => void;
  onDeobfuscateSelect?: (mapping: Record<string, string>) => void;
}

export function HistoryWorkspace({ onDeobfuscateSelect, onRecordsDeleted }: HistoryWorkspaceProps) {
  const [records, setRecords] = useState<RecordSummary[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);
  const [showCleanupMenu, setShowCleanupMenu] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [refreshVersion, setRefreshVersion] = useState(0);
  const [page, setPage] = useState(0);
  const [loadedRecord, setLoadedRecord] = useState<RecordItem | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const fetchRecords = useCallback(async (signal: AbortSignal) => {
    try {
      const res = await fetch(`/api/records?view=summary&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}&q=${encodeURIComponent(searchQuery)}`, { signal });
      const data = await res.json();
      if (signal.aborted) return;
      if (!res.ok) throw new Error(data.error);
      const nextRecords: RecordSummary[] = data.records;
      const lastPage = Math.max(0, Math.ceil(data.totalCount / PAGE_SIZE) - 1);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setRecords(nextRecords);
      setTotalCount(data.totalCount);
      setSelectedRecordId((current) =>
        nextRecords.some((record) => record.id === current) ? current : nextRecords[0]?.id ?? null
      );
    } catch (error) {
      if (!signal.aborted) {
        setStatusMessage("Failed to load records.");
        console.error("Failed to load records", error);
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [page, searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => fetchRecords(controller.signal), 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchRecords, refreshVersion]);

  useEffect(() => {
    if (!selectedRecordId) return;
    const controller = new AbortController();
    setDetailError(null);
    fetch(`/api/records?id=${encodeURIComponent(selectedRecordId)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load this session.");
        const { record } = await response.json();
        if (!controller.signal.aborted) setLoadedRecord(record);
      })
      .catch(() => {
        if (!controller.signal.aborted) setDetailError("Could not load this session.");
      });
    return () => controller.abort();
  }, [selectedRecordId, refreshVersion]);

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm("Are you sure you want to delete this record from history?")) return;
    try {
      const res = await fetch(`/api/records?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      if (selectedRecordId === id) {
        setLoadedRecord(null);
        setSelectedRecordId(null);
      }
      onRecordsDeleted?.();
      setRefreshVersion((version) => version + 1);
    } catch (error) {
      setStatusMessage("Failed to delete record.");
      console.error("Delete failed", error);
    }
  };

  const handlePrune = async (days?: number, all?: boolean) => {
    const promptMsg = all
      ? "Are you sure you want to delete ALL recorded sessions? This will reclaim SQLite disk space immediately."
      : `Delete all sessions older than ${days} days and compact SQLite database?`;

    if (!confirm(promptMsg)) return;

    try {
      const param = all ? "all=true" : `olderThanDays=${days}`;
      const res = await fetch(`/api/records?${param}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage(`Deleted ${data.deleted} records.`);
        onRecordsDeleted?.();
        setTimeout(() => setStatusMessage(null), 3500);
        setLoadedRecord(null);
        setSelectedRecordId(null);
        setRefreshVersion((version) => version + 1);
        setShowCleanupMenu(false);
      } else {
        setStatusMessage("Failed to delete records.");
      }
    } catch (err) {
      setStatusMessage("Failed to delete records.");
      console.error("Pruning failed:", err);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Copy failed:", err);
    }
  };

  const activeRecord = loadedRecord?.id === selectedRecordId ? loadedRecord : null;
  const activeStats: Record<string, number> = activeRecord?.stats ? JSON.parse(activeRecord.stats) : {};
  const activeMapping: Record<string, string> = activeRecord?.mapping ? JSON.parse(activeRecord.mapping) : {};

  return (
    <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      {/* Toast Notification */}
      {statusMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{statusMessage}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Top Bar */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl px-4 py-3 shadow-lg shadow-black/40 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setPage(0);
              setSearchQuery(e.target.value);
            }}
            placeholder="Search sessions by title, token, or text..."
            className="w-full pl-9 pr-3 py-1.5 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500/60"
          />
        </div>

        <div className="flex items-center gap-3 text-xs text-gray-400 flex-wrap justify-end">
          <button
            onClick={() => setWrapLines(!wrapLines)}
            className={`px-2.5 py-1 rounded-lg border text-xs flex items-center gap-1 transition cursor-pointer ${
              wrapLines
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
            <span>Wrap: {wrapLines ? "ON" : "OFF"}</span>
          </button>

          {/* Retention Menu */}
          <div className="relative">
            <button
              onClick={() => setShowCleanupMenu(!showCleanupMenu)}
              className="px-2.5 py-1 rounded-lg bg-gray-800/60 hover:bg-gray-800 border border-gray-700/60 text-gray-300 hover:text-white text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
              <span>Retention &amp; Storage</span>
              <ChevronDown className="w-3 h-3 text-gray-500" />
            </button>

            {showCleanupMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-[#141822] border border-gray-700/90 rounded-xl shadow-2xl p-3 z-50 text-xs space-y-2 animate-fadeIn">
                <div className="font-semibold text-gray-200 pb-1 border-b border-gray-800 flex items-center justify-between">
                  <span>SQLite Retention</span>
                  <span className="text-[10px] text-emerald-400 font-mono">{totalCount} total</span>
                </div>
                <p className="text-[11px] text-gray-400 leading-normal">
                  Purge older sessions to reclaim disk space (auto-compacts SQLite).
                </p>
                <div className="space-y-1 pt-1">
                  <button
                    onClick={() => handlePrune(30)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-800 text-gray-300 hover:text-white flex items-center justify-between cursor-pointer"
                  >
                    <span>Prune older than 30 days</span>
                    <Trash2 className="w-3.5 h-3.5 text-gray-500" />
                  </button>
                  <button
                    onClick={() => handlePrune(7)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-800 text-gray-300 hover:text-white flex items-center justify-between cursor-pointer"
                  >
                    <span>Prune older than 7 days</span>
                    <Trash2 className="w-3.5 h-3.5 text-gray-500" />
                  </button>
                  <button
                    onClick={() => handlePrune(undefined, true)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>Delete All History</span>
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <span className="font-mono text-gray-500 text-xs">
            {totalCount} {totalCount === 1 ? "session" : "sessions"}
          </span>
        </div>
      </div>

      {totalCount > PAGE_SIZE && (
        <nav aria-label="History pages" className="flex items-center justify-end gap-3 text-xs text-gray-300">
          <button type="button" disabled={page === 0} onClick={() => setPage((current) => current - 1)}
            className="px-2 py-1 rounded bg-gray-800 disabled:opacity-40">Previous</button>
          <span>Page {page + 1} of {Math.ceil(totalCount / PAGE_SIZE)}</span>
          <button type="button" disabled={(page + 1) * PAGE_SIZE >= totalCount}
            onClick={() => setPage((current) => current + 1)}
            className="px-2 py-1 rounded bg-gray-800 disabled:opacity-40">Next</button>
        </nav>
      )}

      {/* Master-Detail Split Browser */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center text-gray-500">
          <div className="w-6 h-6 border-2 border-emerald-500/40 border-t-emerald-500 rounded-full animate-spin mb-3" />
          <span className="text-xs">Loading history sessions...</span>
        </div>
      ) : records.length === 0 ? (
        <div className="p-16 text-center rounded-2xl border border-gray-800/80 bg-[#141822] flex flex-col items-center justify-center">
          <FileText className="w-12 h-12 text-gray-600 mb-3" />
          <h3 className="text-sm font-semibold text-gray-300">No scrubbed records found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm">
            {searchQuery
              ? "No records match your search query."
              : "Enable history saving in the Obfuscator to keep a session here."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Master List (Left Column, 4 cols) */}
          <div className="lg:col-span-4 bg-[#141822] border border-gray-800/80 rounded-2xl shadow-xl shadow-black/40 overflow-hidden flex flex-col h-[740px]">
            <div className="px-4 py-3 bg-[#11141c] border-b border-gray-800/80 flex items-center justify-between text-xs font-semibold text-gray-300 flex-shrink-0">
              <span className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                <span>Recorded Sessions</span>
              </span>
              <span className="text-[11px] text-gray-500 font-mono">{records.length} shown</span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-800/60 p-2 space-y-1">
              {records.map((rec) => {
                const isSelected = selectedRecordId === rec.id;
                const statsObj: Record<string, number> = rec.stats ? JSON.parse(rec.stats) : {};
                const dateStr = new Date(rec.createdAt).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });

                return (
                  <div
                    key={rec.id}
                    onClick={() => setSelectedRecordId(rec.id)}
                    className={`p-3 rounded-xl transition cursor-pointer text-left group flex items-start justify-between gap-2 ${
                      isSelected
                        ? "bg-emerald-500/10 border border-emerald-500/30 text-white"
                        : "hover:bg-gray-800/40 border border-transparent text-gray-300"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`font-semibold text-xs truncate ${
                            isSelected ? "text-emerald-300" : "text-gray-200"
                          }`}
                        >
                          {rec.title || "Untitled Snippet"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] text-gray-500 font-mono mb-1.5">
                        <Calendar className="w-3 h-3" />
                        <span>{dateStr}</span>
                      </div>

                      {/* Mini entity tags */}
                      <div className="flex flex-wrap items-center gap-1">
                        {Object.entries(statsObj).slice(0, 3).map(([k, v]) => (
                          <span
                            key={k}
                            className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-gray-800 text-gray-400 border border-gray-700/60"
                          >
                            {k}:{v}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={(e) => handleDelete(rec.id, e)}
                      title="Delete record"
                      className="p-1 rounded text-gray-500 hover:text-rose-400 hover:bg-rose-500/10 transition opacity-0 group-hover:opacity-100 flex-shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detail Pane (Right Column, 8 cols) */}
          <div className="lg:col-span-8 bg-[#141822] border border-gray-800/80 rounded-2xl shadow-xl shadow-black/40 overflow-hidden flex flex-col h-[740px]">
            {activeRecord ? (
              <div className="flex flex-col h-full">
                {/* Header */}
                <div className="h-14 px-5 border-b border-gray-800/80 bg-[#11141c] flex items-center justify-between flex-shrink-0">
                  <div className="min-w-0 flex-1 mr-4">
                    <h3 className="font-semibold text-sm text-gray-200 truncate">
                      {activeRecord.title || "Untitled Snippet"}
                    </h3>
                    <div className="text-[11px] text-gray-500 font-mono truncate">
                      Recorded on {new Date(activeRecord.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => copyText(activeRecord.obfuscatedText)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 cursor-pointer ${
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
                          <span>Copy Scrubbed</span>
                        </>
                      )}
                    </button>

                    {onDeobfuscateSelect && (
                      <button
                        onClick={() => onDeobfuscateSelect(activeMapping)}
                        title="Use dictionary in De-obfuscator"
                        className="px-2.5 py-1.5 rounded-lg bg-gray-800/60 hover:bg-gray-800 text-gray-300 hover:text-white text-xs flex items-center gap-1 transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="hidden sm:inline">De-obfuscate</span>
                      </button>
                    )}

                    <button
                      onClick={(e) => handleDelete(activeRecord.id, e)}
                      title="Delete this record"
                      className="p-1.5 rounded-lg text-gray-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Body: Two Mirrored Inspect Panes */}
                <div className="flex-1 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 min-h-0 bg-[#0e1118]">
                  {/* Original */}
                  <div className="flex flex-col bg-[#141822] border border-gray-800/80 rounded-xl overflow-hidden h-full">
                    <div className="px-3.5 py-2 bg-[#11141c] border-b border-gray-800/80 flex items-center justify-between text-xs flex-shrink-0">
                      <span className="font-semibold text-rose-400">Original (Confidential)</span>
                      <span className="text-[11px] text-gray-500 font-mono">
                        {activeRecord.originalText.length} chars
                      </span>
                    </div>
                    <pre
                      className={`p-3 bg-[#07080b] text-gray-300 font-mono text-xs flex-1 overflow-y-auto select-all ${
                        wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                      }`}
                    >
                      {activeRecord.originalText}
                    </pre>
                  </div>

                  {/* Obfuscated */}
                  <div className="flex flex-col bg-[#141822] border border-gray-800/80 rounded-xl overflow-hidden h-full">
                    <div className="px-3.5 py-2 bg-[#11141c] border-b border-gray-800/80 flex items-center justify-between text-xs flex-shrink-0">
                      <span className="font-semibold text-emerald-400">Obfuscated (Sanitized)</span>
                      <span className="text-[11px] text-gray-500 font-mono">
                        {activeRecord.obfuscatedText.length} chars
                      </span>
                    </div>
                    <pre
                      className={`p-3 bg-[#07080b] text-gray-300 font-mono text-xs flex-1 overflow-y-auto select-all ${
                        wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                      }`}
                    >
                      {activeRecord.obfuscatedText}
                    </pre>
                  </div>
                </div>

                {/* Stored Mapping Dictionary Drawer */}
                <div className="h-44 border-t border-gray-800/80 bg-[#11141c] flex flex-col flex-shrink-0">
                  <div className="px-4 py-2 border-b border-gray-800 text-xs font-semibold text-gray-300 flex items-center justify-between">
                    <span>Stored Mapping Dictionary ({Object.keys(activeMapping).length} tokens)</span>
                    <div className="flex items-center gap-1.5">
                      {Object.entries(activeStats).map(([k, v]) => (
                        <span key={k} className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-gray-800 text-gray-300">
                          {k}: {v}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 bg-[#07080b]">
                    <table className="w-full text-left text-xs font-mono">
                      <tbody className="divide-y divide-gray-800/60">
                        {Object.entries(activeMapping).map(([token, val]) => (
                          <tr key={token} className="hover:bg-gray-800/30">
                            <td className="py-1 px-3 w-1/3 text-emerald-400 font-semibold">{token}</td>
                            <td className="py-1 px-3 w-2/3 text-gray-300 break-all">{val}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-500 p-8">
                <FileText className="w-10 h-10 mb-2 text-gray-600" />
                <span className="text-xs">{detailError ?? (selectedRecordId ? "Loading session…" : "Select a session on the left to inspect")}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
