"use client";

import { useState, useEffect, useRef } from "react";
import {
  Plus,
  Trash2,
  BookOpen,
  AlertCircle,
  Sparkles,
  Download,
  Upload,
  Check,
} from "lucide-react";
import { parseBulkTerms, exportTermsToJson } from "@/lib/termsHelper";

interface CustomTermItem {
  id: string;
  term: string;
  replacement: string | null;
  category: string;
  createdAt: string;
}

interface TermsWorkspaceProps {
  isActive?: boolean;
}

export function TermsWorkspace({ isActive }: TermsWorkspaceProps = {}) {
  const [terms, setTerms] = useState<CustomTermItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [term, setTerm] = useState("");
  const [replacement, setReplacement] = useState("");
  const [category, setCategory] = useState("CLIENT");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Bulk import state
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkInput, setBulkInput] = useState("");
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  const fetchTerms = async () => {
    try {
      const res = await fetch("/api/terms");
      const data = await res.json();
      if (res.ok && data.terms) {
        setTerms(data.terms);
      }
    } catch (err) {
      console.error("Failed to load terms:", err);
    } finally {
      setLoading(false);
    }
  };

  // Load once on mount, then refresh whenever the tab becomes active again.
  const hasLoadedRef = useRef(false);
  useEffect(() => {
    if (hasLoadedRef.current && !isActive) return;
    hasLoadedRef.current = true;
    void fetchTerms();
  }, [isActive]);

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim()) return;

    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const res = await fetch("/api/terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term: term.trim(),
          replacement: replacement.trim() || undefined,
          category,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add term");
      } else {
        setTerm("");
        setReplacement("");
        setSuccessMessage("Term added successfully.");
        setTimeout(() => setSuccessMessage(null), 3000);
        await fetchTerms();
      }
    } catch {
      setError("Network error while adding term");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkImport = async () => {
    const parsed = parseBulkTerms(bulkInput);
    if (parsed.length === 0) {
      setError("No valid terms detected in bulk input. Provide CSV or JSON format.");
      return;
    }

    setBulkSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const res = await fetch("/api/terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bulk: parsed }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to import terms");
      } else {
        setBulkInput("");
        setShowBulkImport(false);
        setSuccessMessage(`Successfully imported ${data.count} custom term(s).`);
        setTimeout(() => setSuccessMessage(null), 4000);
        await fetchTerms();
      }
    } catch {
      setError("Network error while importing bulk terms");
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleBulkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const text = await file.text();
      setBulkInput(text);
      setShowBulkImport(true);
    }
  };

  const handleExportJson = () => {
    if (terms.length === 0) return;
    const json = exportTermsToJson(terms);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "custom-terms.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteTerm = async (id: string) => {
    try {
      const res = await fetch(`/api/terms?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setTerms((prev) => prev.filter((t) => t.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete term:", err);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Hidden file input for bulk upload */}
      <input
        ref={bulkFileInputRef}
        type="file"
        accept=".json,.csv,.txt"
        className="hidden"
        onChange={handleBulkFileUpload}
      />

      {/* Introduction Card */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-5 shadow-lg shadow-black/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0 text-emerald-400">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-gray-200">Custom Terms &amp; Entity Dictionary</h2>
            <p className="text-xs text-gray-400 mt-1 leading-relaxed">
              Define sensitive customer names, partner companies, internal codenames, or specific
              proprietary identifiers that should always be automatically scrubbed when processing logs.
            </p>
          </div>
        </div>

        {/* Action Buttons: Import / Export */}
        <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-center">
          <button
            onClick={() => setShowBulkImport((prev) => !prev)}
            title="Import terms from CSV or JSON"
            className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition flex items-center gap-1.5 cursor-pointer ${
              showBulkImport
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "border-gray-800 bg-[#0b0d13] text-gray-300 hover:text-white hover:border-gray-700"
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>

          <button
            onClick={handleExportJson}
            disabled={terms.length === 0}
            title="Export all terms as JSON"
            className="px-3 py-1.5 rounded-xl border border-gray-800 bg-[#0b0d13] text-gray-300 hover:text-white hover:border-gray-700 text-xs font-medium transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 flex-shrink-0 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Bulk Import Drawer */}
      {showBulkImport && (
        <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-5 shadow-xl space-y-3 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-semibold text-gray-200 uppercase tracking-wider">
                Bulk Import Custom Terms (CSV or JSON)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => bulkFileInputRef.current?.click()}
                className="text-xs text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
              >
                Choose file (.json, .csv)
              </button>
              <button
                type="button"
                onClick={() => setShowBulkImport(false)}
                className="text-xs text-gray-400 hover:text-white underline cursor-pointer ml-2"
              >
                Cancel
              </button>
            </div>
          </div>

          <p className="text-[11px] text-gray-400 leading-relaxed">
            Paste a JSON array (e.g. <code className="text-gray-300">[&#123;&quot;term&quot;: &quot;Acme Corp&quot;, &quot;replacement&quot;: &quot;[CLIENT_1]&quot;, &quot;category&quot;: &quot;CLIENT&quot;&#125;]</code>)
            or CSV lines (e.g. <code className="text-gray-300">&quot;Acme Corp&quot;, &quot;[CLIENT_1]&quot;, &quot;CLIENT&quot;</code>).
          </p>

          <textarea
            value={bulkInput}
            onChange={(e) => setBulkInput(e.target.value)}
            rows={5}
            placeholder={`Acme Corp, [CLIENT_1], CLIENT\nProject Titan, [PROJECT_TITAN], PROJECT\nConfidential Entity`}
            className="w-full p-3 bg-[#0b0d13] border border-gray-800 rounded-xl text-gray-200 font-mono text-xs focus:outline-none focus:border-emerald-500/60 leading-relaxed"
          />

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-gray-500 font-mono">
              {parseBulkTerms(bulkInput).length} term(s) detected
            </span>
            <button
              onClick={handleBulkImport}
              disabled={bulkSubmitting || parseBulkTerms(bulkInput).length === 0}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs shadow-md transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{bulkSubmitting ? "Importing..." : "Import Terms"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Add Term Form */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-5 shadow-lg shadow-black/40">
        <form onSubmit={handleAddTerm} className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>Add Single Protected Keyword</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-gray-400 mb-1">
                Word or Phrase to Mask *
              </label>
              <input
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="e.g. Acme Corp or Project Titan"
                required
                className="w-full px-3 py-2 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500/60 font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-400 mb-1">
                Custom Token Replacement (Optional)
              </label>
              <input
                type="text"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="e.g. [CLIENT_NAME] (or leave blank)"
                className="w-full px-3 py-2 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-emerald-500/60 font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-400 mb-1">
                Category
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0b0d13] border border-gray-800 rounded-xl text-xs text-gray-200 focus:outline-none focus:border-emerald-500/60 cursor-pointer"
                >
                  <option value="CLIENT">Client Name</option>
                  <option value="PROJECT">Project / Codename</option>
                  <option value="INTERNAL">Internal Infra</option>
                  <option value="CUSTOM">Custom Entity</option>
                </select>

                <button
                  type="submit"
                  disabled={submitting || !term.trim()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs shadow-md transition flex items-center gap-1.5 disabled:opacity-50 flex-shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* Terms Table */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl shadow-lg shadow-black/40 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-800/80 bg-[#11141c] flex items-center justify-between">
          <h3 className="font-semibold text-sm text-gray-200">
            Active Dictionary Rules ({terms.length})
          </h3>
          <span className="text-xs text-gray-500">Auto-applied during every scrub</span>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <div className="w-5 h-5 border-2 border-emerald-500/40 border-t-emerald-500 rounded-full animate-spin" />
          </div>
        ) : terms.length === 0 ? (
          <div className="p-10 text-center text-gray-500 text-xs">
            No custom terms defined yet. Add keywords above or use Bulk Import to automatically mask them in all inputs.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#0e1118] text-gray-400 border-b border-gray-800/80">
                <tr>
                  <th className="py-3 px-5">Target Term</th>
                  <th className="py-3 px-5">Replacement Token</th>
                  <th className="py-3 px-5">Category</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {terms.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-800/30 transition">
                    <td className="py-3 px-5 text-emerald-300 font-semibold">{t.term}</td>
                    <td className="py-3 px-5 text-emerald-400">
                      {t.replacement || <span className="text-gray-500 italic">[Auto-Assigned]</span>}
                    </td>
                    <td className="py-3 px-5">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-gray-800 text-gray-300 border border-gray-700">
                        {t.category}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        onClick={() => handleDeleteTerm(t.id)}
                        className="p-1 text-gray-500 hover:text-rose-400 rounded transition cursor-pointer"
                        title="Delete term"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
