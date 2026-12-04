
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api';
import { AuditLog } from '../../types';
import {
  FileText,
  Shield,
  Loader2,
  Search,
  RefreshCw,
  User,
  Calendar,
  Activity
} from 'lucide-react';

const ACTION_LABELS: Record<string, string> = {
  TEMPORARILY_SUSPEND_USER: 'Temporary Suspension',
  AUTO_EXPIRE_SUSPENSION: 'Temporary Suspension Expired',
  PERMANENTLY_BAN_USER: 'Permanent Ban',
  RESTORE_USER_ACCOUNT: 'Account Restored',
  CHANGE_ROLE: 'Role Changed',
  DELETE_REPORTED_POST: 'Reported Post Deleted',
  RESOLVE_REPORT: 'Report Resolved',
  CREATE_COURSE: 'Course Created',
  UPDATE_COURSE: 'Course Updated',
  DELETE_COURSE: 'Course Deleted'
};

const getActionStyle = (action: string) => {
  if (action.includes('BAN') || action.includes('DELETE')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }

  if (action.includes('SUSPEND')) {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }

  if (action.includes('RESTORE')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }

  return 'bg-blue-50 text-blue-700 border-blue-200';
};

const formatDetails = (details: string | null) => {
  if (!details) return [];

  try {
    const parsed = JSON.parse(details);

    if (typeof parsed === 'object' && parsed !== null) {
      return Object.entries(parsed).map(([key, value]) => ({
        key,
        value: typeof value === 'object'
          ? JSON.stringify(value)
          : String(value ?? '-')
      }));
    }
  } catch {
    return [{ key: 'Details', value: details }];
  }

  return [{ key: 'Details', value: details }];
};

const formatLabel = (value: string) =>
  value
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .trim();

export const AdminAuditPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = await api.getAuditLogs();
      setLogs(data);
    } catch (err) {
      console.error('Failed to load audit logs', err);
      setError('Unable to load audit records. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filteredLogs = useMemo(() => {
    const term = search.toLowerCase().trim();

    if (!term) return logs;

    return logs.filter(log => {
      const details = formatDetails(log.details)
        .map(item => `${item.key} ${item.value}`)
        .join(' ');

      return [
        log.action,
        ACTION_LABELS[log.action] || '',
        log.actor_name,
        log.actor_email,
        log.actor_role,
        log.target_type,
        String(log.target_id),
        details
      ].join(' ').toLowerCase().includes(term);
    });
  }, [logs, search]);

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Shield className="w-6 h-6 text-blue-600" />
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Security & Administration Audit Trail
            </h1>
          </div>

          <p className="text-xs text-slate-500">
            Administrative changes, account restrictions and moderation history.
          </p>
        </div>

        <button
          onClick={fetchLogs}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-500">Total Records</p>
            <FileText className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {logs.length}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-500">Account Restrictions</p>
            <Shield className="w-5 h-5 text-rose-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {logs.filter(log =>
              ['TEMPORARILY_SUSPEND_USER', 'PERMANENTLY_BAN_USER']
                .includes(log.action)
            ).length}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-500">Account Restorations</p>
            <Activity className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {logs.filter(log => log.action === 'RESTORE_USER_ACCOUNT').length}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />

        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search administrator, action, user, reason..."
          className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
        />
      </div>

      {/* Audit Records */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">

        <div className="flex items-center justify-between p-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-500" />
            <h2 className="font-bold text-sm text-slate-800">
              Audit Records
            </h2>
          </div>

          <span className="text-[11px] font-bold text-slate-500">
            {filteredLogs.length} records
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center flex flex-col items-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
            <p className="text-xs text-slate-500 font-semibold">
              Loading security audit records...
            </p>
          </div>
        ) : error ? (
          <div className="p-10 text-center">
            <p className="text-sm text-rose-600 font-semibold">{error}</p>
            <button
              onClick={fetchLogs}
              className="mt-3 text-xs font-bold text-blue-600 hover:underline"
            >
              Try again
            </button>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-9 h-9 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-600">
              No audit records found.
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Try another search term or check back later.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Administrator</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-4 min-w-[250px]">Details</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map(log => {
                  const details = formatDetails(log.details);

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 align-top">

                      <td className="py-4 px-4 text-slate-500 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(log.created_at).toLocaleString()}
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <div className="flex items-start gap-2">
                          <User className="w-4 h-4 text-slate-400 mt-0.5" />
                          <div>
                            <p className="font-bold text-slate-900">
                              {log.actor_name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {log.actor_email}
                            </p>
                            <span className="inline-block mt-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                              {log.actor_role}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-[10px] font-bold border ${getActionStyle(log.action)}`}>
                          {ACTION_LABELS[log.action] || formatLabel(log.action)}
                        </span>
                      </td>

                      <td className="py-4 px-4">
                        <span className="font-bold text-slate-700">
                          {formatLabel(log.target_type)}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-1">
                          ID: #{log.target_id}
                        </p>
                      </td>

                      <td className="py-4 px-4">
                        {details.map((item, index) => (
                          <div key={`${item.key}-${index}`} className="mb-1.5 last:mb-0">
                            <span className="text-[10px] uppercase font-bold text-slate-400">
                              {formatLabel(item.key)}:
                            </span>
                            <span className="ml-1 text-slate-700 break-words">
                              {item.value === 'null' ? '-' : item.value}
                            </span>
                          </div>
                        ))}
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

