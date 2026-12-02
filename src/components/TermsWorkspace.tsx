"use client";

import { useState, useEffect } from "react";
import { Plus, Trash2, BookOpen, AlertCircle, Sparkles } from "lucide-react";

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
  const [submitting, setSubmitting] = useState(false);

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

  useEffect(() => {
    fetchTerms();
  }, []);

  useEffect(() => {
    if (isActive) {
      fetchTerms();
    }
  }, [isActive]);

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim()) return;

    setSubmitting(true);
    setError(null);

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
        await fetchTerms();
      }
    } catch {
      setError("Network error while adding term");
    } finally {
      setSubmitting(false);
    }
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
      {/* Introduction Card */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-5 shadow-lg shadow-black/40">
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
      </div>

      {/* Add Term Form */}
      <div className="bg-[#141822] border border-gray-800/80 rounded-2xl p-5 shadow-lg shadow-black/40">
        <form onSubmit={handleAddTerm} className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>Add New Protected Keyword</span>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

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
            No custom terms defined yet. Add keywords above to automatically mask them in all inputs.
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
                        className="p-1 text-gray-500 hover:text-emerald-400 rounded transition cursor-pointer"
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
