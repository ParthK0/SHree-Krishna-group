import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import { apiGet } from '../../lib/apiClient';
import { useToast } from '../../lib/useToast';
import type { AuditLogEntry } from '../../types/admin.types';

export const AdminAuditTab: React.FC = () => {
  const toast = useToast();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const limit = 30;

  const loadLogs = useCallback(async (p: number) => {
    setLoading(true);
    const res = await apiGet<AuditLogEntry[]>(`/api/account/admin/audit-logs?page=${p}&limit=${limit}`);
    setLoading(false);
    if (!res.ok) {
      toast.error('Audit logs error', res.message || 'Could not load audit trail.');
      return;
    }
    setLogs(Array.isArray(res.data) ? res.data : []);
    setTotal(res.pagination?.total ?? 0);
  }, [toast]);

  useEffect(() => {
    void loadLogs(page);
  }, [page, loadLogs]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="bg-white rounded-3xl border border-[#071F35]/10 overflow-hidden shadow-sm">
      <div className="p-5 border-b border-[#071F35]/10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-[#071F35]" />
          <h3 className="font-['Syne'] font-bold text-[#071F35] text-base">
            Administrative Audit Trail
          </h3>
        </div>
        <span className="text-xs text-[#4A5568]">{total} recorded actions</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F3F0EA] border-b border-[#071F35]/10 text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Admin</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Entity</th>
              <th className="py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#071F35]/10 text-xs">
            {loading && logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[#4A5568]">
                  Loading audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[#4A5568]">
                  No administrative audit logs recorded yet. Run migration 002_platform_upgrade.sql if not applied.
                </td>
              </tr>
            ) : (
              logs.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#F3F0EA]/40">
                  <td className="py-3 px-4 font-['JetBrains_Mono'] text-[#4A5568] whitespace-nowrap">
                    {new Date(entry.created_at).toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 font-semibold text-[#071F35]">
                    {entry.admin_email || entry.admin_id || 'System'}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full bg-[#ECE6DD] text-[#071F35] font-mono text-[11px] font-semibold">
                      {entry.action}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#4A5568]">
                    {entry.entity_type}: {entry.entity_id}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[#4A5568] max-w-xs truncate">
                    {entry.after_data ? JSON.stringify(entry.after_data) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="p-4 border-t border-[#071F35]/10 flex items-center justify-between text-xs">
          <span className="text-[#4A5568]">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-[#071F35]/15 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-[#071F35]/15 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

