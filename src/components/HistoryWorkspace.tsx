"use client";

import { useState, useEffect, useCallback } from "react";
import { usePersistedState } from "@/lib/usePersistedState";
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
  Columns,
  Table,
  ShieldCheck,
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
  isActive?: boolean;
}

export function HistoryWorkspace({
  onDeobfuscateSelect,
  onRecordsDeleted,
  isActive,
}: HistoryWorkspaceProps) {
  const [records, setRecords] = useState<RecordSummary[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  // The previous record stays visible while the next one loads; nothing shows without a selection.
  const [lastLoadedRecord, setLoadedRecord] = useState<RecordItem | null>(null);
  const loadedRecord = selectedRecordId ? lastLoadedRecord : null;
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = usePersistedState<boolean>("pimento_pref_wrap_history", true);
  const [detailView, setDetailView] = usePersistedState<"safe" | "compare" | "mapping">(
    "pimento_pref_history_detail_view",
    "safe"
  );
  const [showCleanupMenu, setShowCleanupMenu] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  // Load errors are tied to the record they happened for, so a new selection starts clean.
  const [detailFailure, setDetailFailure] = useState<{ id: string; message: string } | null>(null);
  const detailError = detailFailure && detailFailure.id === selectedRecordId ? detailFailure.message : null;

  const fetchRecords = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(
          `/api/records?view=summary&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}&q=${encodeURIComponent(
            searchQuery
          )}`,
          { signal }
        );
        const data = await res.json();
        if (signal?.aborted) return;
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
        if (!signal?.aborted) {
          setStatusMessage("Failed to load records.");
          console.error("Failed to load records", error);
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, searchQuery]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => fetchRecords(controller.signal), 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchRecords, refreshVersion, isActive]);

  useEffect(() => {
    if (!selectedRecordId) return;
    const controller = new AbortController();
    fetch(`/api/records?id=${encodeURIComponent(selectedRecordId)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load this session.");
        const { record } = await response.json();
        if (!controller.signal.aborted) {
          setLoadedRecord(record);
          setDetailFailure(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDetailFailure({ id: selectedRecordId, message: "Could not load this session." });
        }
      });
    return () => controller.abort();
  }, [selectedRecordId, refreshVersion]);

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm("Are you sure you want to delete this record from history?")) return;
    try {
      const res = await fetch(`/api/records?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setRefreshVersion((v) => v + 1);
        if (onRecordsDeleted) onRecordsDeleted();
      }
    } catch (err) {
      console.error("Delete failed:", err);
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
        setStatusMessage(`Pruned ${data.deleted} records & compacted SQLite database.`);
        setTimeout(() => setStatusMessage(null), 3500);
        setRefreshVersion((v) => v + 1);
        setShowCleanupMenu(false);
        if (onRecordsDeleted) onRecordsDeleted();
      }
    } catch (err) {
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

  const activeStats: Record<string, number> = loadedRecord?.stats ? JSON.parse(loadedRecord.stats) : {};
  const activeMapping: Record<string, string> = loadedRecord?.mapping ? JSON.parse(loadedRecord.mapping) : {};

  return (
    <div className="w-full h-full flex flex-col min-h-0 space-y-3">
      {/* Toast Notification */}
      {statusMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs flex items-center justify-between shadow-lg animate-fadeIn flex-shrink-0">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{statusMessage}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Main Master-Detail Flex Layout (fills full height and width) */}
      <div className="flex-1 flex flex-col md:flex-row items-stretch gap-4 min-h-0 overflow-hidden">
        {/* Left Column: Master Sessions List (Dedicated width, full height) */}
        <div className="w-full md:w-80 lg:w-96 flex flex-col bg-[#11141c] border border-gray-800 rounded-2xl overflow-hidden flex-shrink-0">
          {/* Search & Actions Header */}
          <div className="p-3 border-b border-gray-800/80 bg-[#0e1118] space-y-2 flex-shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setPage(0);
                  setSearchQuery(e.target.value);
                }}
                placeholder="Search by title or token..."
                className="w-full pl-8 pr-3 py-1.5 bg-[#07080b] border border-gray-800 rounded-xl text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500/60 font-sans"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-gray-400 pt-0.5">
              <span className="text-[11px] font-mono text-gray-500">
                {totalCount} {totalCount === 1 ? "record" : "records"}
              </span>

              {/* Retention Menu */}
              <div className="relative">
                <button
                  onClick={() => setShowCleanupMenu(!showCleanupMenu)}
                  className="px-2 py-1 rounded-lg bg-gray-800/60 hover:bg-gray-800 border border-gray-700/60 text-gray-300 hover:text-white text-[11px] flex items-center gap-1 transition cursor-pointer"
                >
                  <HardDrive className="w-3 h-3 text-emerald-400" />
                  <span>Retention</span>
                  <ChevronDown className="w-3 h-3 text-gray-500" />
                </button>

                {showCleanupMenu && (
                  <div className="absolute right-0 mt-2 w-56 bg-[#141822] border border-gray-700 rounded-xl shadow-2xl p-2.5 z-50 text-xs space-y-1.5 animate-fadeIn">
                    <div className="font-semibold text-gray-200 pb-1 border-b border-gray-800 flex items-center justify-between text-[11px]">
                      <span>Database Cleanup</span>
                      <span className="text-[10px] text-emerald-400 font-mono">{totalCount} total</span>
                    </div>
                    <button
                      onClick={() => handlePrune(30)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-gray-800 text-gray-300 hover:text-white flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span>Older than 30d</span>
                      <Trash2 className="w-3 h-3 text-gray-500" />
                    </button>
                    <button
                      onClick={() => handlePrune(7)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-gray-800 text-gray-300 hover:text-white flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span>Older than 7d</span>
                      <Trash2 className="w-3 h-3 text-gray-500" />
                    </button>
                    <button
                      onClick={() => handlePrune(undefined, true)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span>Delete All</span>
                      <Trash2 className="w-3 h-3 text-rose-400" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {totalCount > PAGE_SIZE && (
              <div className="flex items-center justify-between pt-1 text-[11px] text-gray-400 border-t border-gray-800/60">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((current) => current - 1)}
                  className="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span>
                  {page + 1} / {Math.ceil(totalCount / PAGE_SIZE)}
                </span>
                <button
                  type="button"
                  disabled={(page + 1) * PAGE_SIZE >= totalCount}
                  onClick={() => setPage((current) => current + 1)}
                  className="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {/* Session Cards List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1 divide-y divide-gray-800/40">
            {loading ? (
              <div className="py-12 text-center text-gray-500 text-xs flex flex-col items-center">
                <div className="w-5 h-5 border-2 border-emerald-500/40 border-t-emerald-500 rounded-full animate-spin mb-2" />
                <span>Loading sessions...</span>
              </div>
            ) : records.length === 0 ? (
              <div className="py-12 text-center text-gray-500 text-xs p-4">
                <FileText className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                <p className="font-semibold text-gray-400">No scrubbed records found</p>
                <p className="text-[11px] text-gray-600 mt-1">
                  {searchQuery ? "Try another search query" : "Scrubbed sessions appear here"}
                </p>
              </div>
            ) : (
              records.map((rec) => {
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
                        ? "bg-emerald-500/10 border border-emerald-500/30 text-white shadow-sm"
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
                          {rec.title || "Scrub Session"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-mono mb-1.5">
                        <Calendar className="w-3 h-3 text-gray-600" />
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
                      title="Delete this record"
                      className="p-1 rounded text-gray-500 hover:text-rose-400 hover:bg-rose-500/10 transition sm:opacity-0 sm:group-hover:opacity-100 flex-shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Spacious Detail Inspector (Expands to fill remaining width & height) */}
        <div className="flex-1 bg-[#11141c] border border-gray-800 rounded-2xl overflow-hidden flex flex-col min-w-0 min-h-0">
          {loadedRecord ? (
            <div className="flex flex-col h-full min-h-0">
              {/* Detail Header */}
              <div className="p-3 sm:px-5 border-b border-gray-800/80 bg-[#0e1118] flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-gray-100 truncate">
                      {loadedRecord.title || "Scrub Session"}
                    </h3>
                    <span className="text-[10px] text-gray-500 font-mono hidden sm:inline">
                      {new Date(loadedRecord.createdAt).toLocaleString()}
                    </span>
                  </div>

                  {/* Stats chips */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {Object.entries(activeStats).map(([k, v]) => (
                      <span
                        key={k}
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                      >
                        {k}: {v}
                      </span>
                    ))}
                    {Object.keys(activeStats).length === 0 && (
                      <span className="text-[10px] text-gray-500">No entities sanitized</span>
                    )}
                  </div>
                </div>

                {/* View Switcher & Action Controls */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {/* Detail Mode Switcher */}
                  <div className="flex items-center bg-[#07080b] p-1 rounded-xl border border-gray-800 text-xs">
                    <button
                      onClick={() => setDetailView("safe")}
                      title="Sanitized safe text"
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                        detailView === "safe"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-gray-400 hover:text-white"
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Safe Output</span>
                    </button>
                    <button
                      onClick={() => setDetailView("compare")}
                      title="Side-by-side original vs sanitized"
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                        detailView === "compare"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-gray-400 hover:text-white"
                      }`}
                    >
                      <Columns className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Compare</span>
                    </button>
                    <button
                      onClick={() => setDetailView("mapping")}
                      title="Token dictionary table"
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                        detailView === "mapping"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-gray-400 hover:text-white"
                      }`}
                    >
                      <Table className="w-3.5 h-3.5" />
                      <span>Tokens ({Object.keys(activeMapping).length})</span>
                    </button>
                  </div>

                  {/* Word Wrap Toggle */}
                  <button
                    onClick={() => setWrapLines((prev) => !prev)}
                    title={wrapLines ? "Disable Word Wrap" : "Enable Word Wrap"}
                    className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition cursor-pointer ${
                      wrapLines
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-gray-800/60 border-gray-700/60 text-gray-400 hover:text-white"
                    }`}
                  >
                    <WrapText className="w-3.5 h-3.5" />
                  </button>

                  {/* Copy Button */}
                  <button
                    onClick={() => copyText(loadedRecord.obfuscatedText)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium shadow-md transition flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  {/* Send to De-obfuscator */}
                  {onDeobfuscateSelect && (
                    <button
                      onClick={() => onDeobfuscateSelect(activeMapping)}
                      title="Open in De-obfuscator workspace"
                      className="px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs font-medium transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-teal-400" />
                      <span className="hidden sm:inline">De-obfuscate</span>
                    </button>
                  )}

                  {/* Delete Record Button */}
                  <button
                    onClick={(e) => handleDelete(loadedRecord.id, e)}
                    title="Delete active record"
                    className="p-1.5 rounded-xl border border-gray-800 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/30 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Detail Content Area */}
              <div className="flex-1 p-3 sm:p-4 min-h-0 overflow-hidden bg-[#07080b]">
                {/* 1. Full-Width Safe Output View */}
                {detailView === "safe" && (
                  <div className="h-full flex flex-col bg-[#0c0e14] border border-gray-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-2 border-b border-gray-800 bg-[#121620] flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Sanitized Text (Safe for LLM &amp; Jira)
                      </span>
                      <span className="text-[11px] font-mono text-gray-500">
                        {loadedRecord.obfuscatedText.length.toLocaleString()} characters
                      </span>
                    </div>
                    <pre
                      className={`p-4 text-gray-200 font-mono text-xs flex-1 overflow-y-auto select-all leading-relaxed ${
                        wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                      }`}
                    >
                      {loadedRecord.obfuscatedText}
                    </pre>
                  </div>
                )}

                {/* 2. Side-by-Side Compare View */}
                {detailView === "compare" && (
                  <div className="h-full grid grid-cols-1 md:grid-cols-2 gap-3 min-h-0">
                    <div className="flex flex-col bg-[#0c0e14] border border-gray-800 rounded-xl overflow-hidden h-full">
                      <div className="px-3.5 py-2 bg-[#16121a] border-b border-gray-800 flex items-center justify-between text-xs">
                        <span className="font-semibold text-rose-400">Original (Confidential)</span>
                        <span className="text-[11px] text-gray-500 font-mono">
                          {loadedRecord.originalText.length.toLocaleString()} chars
                        </span>
                      </div>
                      <pre
                        className={`p-3.5 text-gray-300 font-mono text-xs flex-1 overflow-y-auto select-all leading-relaxed ${
                          wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                        }`}
                      >
                        {loadedRecord.originalText}
                      </pre>
                    </div>

                    <div className="flex flex-col bg-[#0c0e14] border border-gray-800 rounded-xl overflow-hidden h-full">
                      <div className="px-3.5 py-2 bg-[#121620] border-b border-gray-800 flex items-center justify-between text-xs">
                        <span className="font-semibold text-emerald-400">Sanitized (Safe)</span>
                        <span className="text-[11px] text-gray-500 font-mono">
                          {loadedRecord.obfuscatedText.length.toLocaleString()} chars
                        </span>
                      </div>
                      <pre
                        className={`p-3.5 text-gray-300 font-mono text-xs flex-1 overflow-y-auto select-all leading-relaxed ${
                          wrapLines ? "whitespace-pre-wrap break-all break-words" : "whitespace-pre overflow-x-auto"
                        }`}
                      >
                        {loadedRecord.obfuscatedText}
                      </pre>
                    </div>
                  </div>
                )}

                {/* 3. Dedicated Token Dictionary Table View */}
                {detailView === "mapping" && (
                  <div className="h-full flex flex-col bg-[#0c0e14] border border-gray-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-gray-800 bg-[#121620] flex items-center justify-between text-xs">
                      <span className="font-semibold text-teal-300 flex items-center gap-1.5">
                        <Table className="w-3.5 h-3.5" />
                        Session Dictionary Mapping Table
                      </span>
                      <span className="text-[11px] font-mono text-emerald-400">
                        {Object.keys(activeMapping).length} unique tokens mapped
                      </span>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4">
                      {Object.keys(activeMapping).length === 0 ? (
                        <div className="py-12 text-center text-gray-500 text-xs">
                          No token replacements in this session.
                        </div>
                      ) : (
                        <table className="w-full border-collapse border-spacing-0 text-left text-xs font-mono">
                          <thead>
                            <tr className="bg-[#161a24] border-b border-gray-700 text-gray-200">
                              <th className="px-4 py-2.5 border-r border-gray-800 font-semibold w-1/3">
                                Obfuscated Synthetic Token
                              </th>
                              <th className="px-4 py-2.5 font-semibold w-2/3">
                                Original Confidential Value
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-800/80">
                            {Object.entries(activeMapping).map(([token, val], idx) => (
                              <tr
                                key={token}
                                className={idx % 2 === 0 ? "bg-[#0c0e14] hover:bg-gray-800/20" : "bg-[#0e1118] hover:bg-gray-800/20"}
                              >
                                <td className="px-4 py-2.5 border-r border-gray-800/60 font-semibold text-emerald-400">
                                  {token}
                                </td>
                                <td className="px-4 py-2.5 text-gray-300 break-all select-all">
                                  {val}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-gray-500 p-8">
              <Layers className="w-10 h-10 mb-2 text-gray-600" />
              <span className="text-xs">
                {detailError ?? (selectedRecordId ? "Loading session..." : "Select a session on the left to inspect")}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
