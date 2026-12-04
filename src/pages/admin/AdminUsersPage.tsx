
import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { User } from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  Search,
  Shield,
  Ban,
  CheckCircle,
  Loader2,
  History,
  X,
  AlertTriangle,
  Clock
} from 'lucide-react';

interface Violation {
  id: number;
  user_id: number;
  post_id: number;
  violation_type: string;
  severity: 'WARNING' | 'STRIKE' | 'SEVERE';
  reason: string;
  status: 'ACTIVE' | 'REVERSED';
  created_at: string;
  post_title?: string;
  reviewer_name?: string;
}

interface Appeal {
  id: number;
  violation_id: number;
  user_id: number;
  appeal_reason: string;
  evidence?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewer_note?: string;
  created_at: string;
  reviewed_at?: string;
  reviewer_name?: string;
}

export const AdminUsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await api.getAdminUsers({
        search,
        role: roleFilter || undefined
      });
      setUsers(data);
    } catch (err: any) {
      showToast(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [roleFilter]);

  const handleRoleChange = async (userId: number, newRole: string) => {
    try {
      await api.updateUserRole(userId, newRole);
      setUsers(prev =>
        prev.map(u =>
          u.id === userId ? { ...u, role: newRole as any } : u
        )
      );
      showToast(`User role updated to ${newRole}!`);
    } catch (err: any) {
      showToast(err.message || 'Failed to update role');
    }
  };


const handleStatusToggle = async (target: User) => {
  if (target.status === 'ACTIVE') {
    const daysInput = window.prompt(
      'Suspension duration in days: 1, 3, 7 or 30'
    );

    if (daysInput === null) return;

    const days = Number(daysInput);

    if (![1, 3, 7, 30].includes(days)) {
      showToast('Choose 1, 3, 7 or 30 days.');
      return;
    }

    const reason = window.prompt('Enter suspension reason:');

    if (!reason?.trim()) {
      showToast('Restriction reason is required.');
      return;
    }

    try {
      await api.updateUserStatus(
        target.id, 'SUSPENDED', days, reason.trim()
      );

      showToast(`Account suspended for ${days} days.`);
      await loadUsers();
    } catch (err: any) {
      showToast(err.message || 'Failed to suspend account');
    }

    return;
  }

  const confirmed = window.confirm(
    `Reactivate ${target.name}'s account?`
  );

  if (!confirmed) return;

  try {
    await api.updateUserStatus(target.id, 'ACTIVE');

    showToast('Account successfully reactivated.');
    await loadUsers();
  } catch (err: any) {
    showToast(err.message || 'Failed to reactivate account');
  }
};

const handlePermanentBan = async (target: User) => {
  const confirmed = window.confirm(
    `Permanently ban ${target.name}? This cannot expire automatically.`
  );

  if (!confirmed) return;

  const reason = window.prompt('Enter permanent ban reason:');

  if (!reason?.trim()) {
    showToast('Ban reason is required.');
    return;
  }

  try {
    await api.updateUserStatus(
      target.id, 'BANNED', undefined, reason.trim()
    );

    showToast('Account permanently banned.');
    await loadUsers();
  } catch (err: any) {
    showToast(err.message || 'Failed to ban account');
  }
};


 const openViolationHistory = async (target: User) => {
  setSelectedUser(target);
  setViolations([]);
  setAppeals([]);
  setHistoryLoading(true);

  try {
    const data = await api.getUserViolations(target.id);
    setViolations(data.violations || []);
    setAppeals(data.appeals || []);
  } catch (err: any) {
    showToast(err.message || 'Failed to load moderation history');
  } finally {
    setHistoryLoading(false);
  }
};
  const severityStyle = (severity: string) => {
    switch (severity) {
      case 'WARNING':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'STRIKE':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'SEVERE':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[70] bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-2xl">
          {toastMessage}
        </div>
      )}

      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          User Management
        </h1>
        <p className="text-xs text-slate-500">
          Manage student accounts, role permissions, violations, and access statuses
        </p>
      </div>

      {/* Search and filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && loadUsers()}
            placeholder="Search by name, ID or email..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white outline-none focus:border-blue-600"
          >
            <option value="">All Roles</option>
            <option value="STUDENT">Student</option>
            <option value="MODERATOR">Moderator</option>
            <option value="ADMIN">Admin</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>

          <button
            onClick={loadUsers}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold"
          >
            Filter
          </button>
        </div>
      </div>

      {/* Users table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <p className="text-xs text-slate-500 font-semibold">
              Loading users directory...
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                <tr>
                  <th className="py-3 px-4">Student / User</th>
                  <th className="py-3 px-4">Student ID</th>
                  <th className="py-3 px-4">Department & Batch</th>
                  <th className="py-3 px-4">Knowledge Pts</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {users.map(u => (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={u.avatar_url || '/default-avatar.svg'}
                          alt={u.name}
                          className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200"
                        />
                        <div>
                          <p className="font-bold text-slate-900">{u.name}</p>
                          <p className="text-[11px] text-slate-400 font-mono">{u.email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-700">
                      {u.student_id || u.studentId || 'N/A'}
                    </td>

                    <td className="py-3.5 px-4 text-slate-600">
                      {u.department} • Batch {u.batch}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-amber-600">
                      ★ {u.knowledge_points || 0}
                    </td>

                    <td className="py-3.5 px-4">
                      <select
                        value={u.role}
                        disabled={
                          u.role === 'SUPER_ADMIN' &&
                          currentUser?.role !== 'SUPER_ADMIN'
                        }
                        onChange={e => handleRoleChange(u.id, e.target.value)}
                        className={`text-xs font-bold px-2 py-1 rounded-lg border outline-none ${
                          u.role === 'ADMIN' || u.role === 'SUPER_ADMIN'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : u.role === 'MODERATOR'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <option value="STUDENT">STUDENT</option>
                        <option value="MODERATOR">MODERATOR</option>
                        <option value="ADMIN">ADMIN</option>
                        {currentUser?.role === 'SUPER_ADMIN' && (
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        )}
                      </select>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        u.status === 'ACTIVE'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : u.status === 'BANNED'
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {u.status}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openViolationHistory(u)}
                          title="View violation history"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
                        >
                          <History className="w-3.5 h-3.5" />
                          History
                        </button>

                        
{u.status === 'ACTIVE' ? (
  <>
    <button
      onClick={() => handleStatusToggle(u)}
      disabled={
        Number(currentUser?.id) === Number(u.id) ||
        (u.role === 'SUPER_ADMIN' &&
          currentUser?.role !== 'SUPER_ADMIN')
      }
      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <span className="inline-flex items-center gap-1">
        <Ban className="w-3 h-3" />
        Suspend
      </span>
    </button>

    <button
      onClick={() => handlePermanentBan(u)}
      disabled={
        Number(currentUser?.id) === Number(u.id) ||
        (u.role === 'SUPER_ADMIN' &&
          currentUser?.role !== 'SUPER_ADMIN')
      }
      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-100 text-rose-800 hover:bg-rose-200 border border-rose-300 disabled:opacity-40"
    >
      <span className="inline-flex items-center gap-1">
        <Ban className="w-3 h-3" />
        Permanent Ban
      </span>
    </button>
  </>
) : (
  <button
    onClick={() => handleStatusToggle(u)}
    disabled={
      u.role === 'SUPER_ADMIN' &&
      currentUser?.role !== 'SUPER_ADMIN'
    }
    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-40 disabled:cursor-not-allowed"
  >
    <span className="inline-flex items-center gap-1">
      <CheckCircle className="w-3 h-3" />
      Reactivate
    </span>
  </button>
)}

                      </div>
                    </td>
                  </tr>
                ))}

                {users.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Violation history modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl max-h-[85vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  Violation History
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedUser.name} • {selectedUser.email}
                </p>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
                aria-label="Close violation history"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              {historyLoading ? (
                <div className="py-12 flex flex-col items-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <p className="text-xs font-semibold">Loading violation history...</p>
                </div>
              ) : violations.length === 0 ? (
                <div className="py-12 text-center">
                  <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
                  <p className="font-bold text-slate-800">No violations found</p>
                  <p className="text-xs text-slate-500 mt-1">
                    This user has no recorded violations.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
  {[
    { label: 'WARNING', count: violations.filter(v => v.severity === 'WARNING').length },
    { label: 'STRIKE', count: violations.filter(v => v.severity === 'STRIKE').length },
    { label: 'SEVERE', count: violations.filter(v => v.severity === 'SEVERE').length },
    { label: 'REVERSED', count: violations.filter(v => v.status === 'REVERSED').length }
  ].map(item => (
    <div key={item.label} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
      <p className="text-[10px] font-bold text-slate-400">{item.label}</p>
      <p className="text-xl font-black text-slate-900">{item.count}</p>
    </div>
  ))}
</div>

                  {violations.map(v => (
                    <div
                      key={v.id}
                      className="border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-1 rounded-full border text-[10px] font-black ${severityStyle(v.severity)}`}>
                            {v.severity}
                          </span>
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            v.status === 'ACTIVE'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {v.status}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(v.created_at).toLocaleString()}
                        </span>
                      </div>

                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          {v.violation_type.replace(/_/g, ' ')}
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          {v.reason || 'No reason provided.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span>Post ID: {v.post_id}</span>
                        {v.post_title && (
                          <span className="text-slate-500">
                            {v.post_title}
                          </span>
                        )}
                        {v.reviewer_name && (
                          <span>Reviewed by {v.reviewer_name}</span>
                        )}

                                              {appeals.filter(a => Number(a.violation_id) === Number(v.id)).map(appeal => (
                        <div key={appeal.id} className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-indigo-900">
                              Appeal #{appeal.id}
                            </p>
                            <span className={`px-2 py-1 rounded-full text-[10px] font-black ${
                              appeal.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-700'
                                : appeal.status === 'REJECTED'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}>
                              {appeal.status}
                            </span>
                          </div>

                          <div>
                            <p className="text-[10px] font-bold text-slate-500">Student's Appeal Reason</p>
                            <p className="text-xs text-slate-700 mt-1">{appeal.appeal_reason}</p>
                          </div>

                          {appeal.evidence && (
                            <div>
                              <p className="text-[10px] font-bold text-slate-500">Evidence</p>
                              <p className="text-xs text-slate-700 mt-1">{appeal.evidence}</p>
                            </div>
                          )}

                          {appeal.reviewer_note && (
                            <div>
                              <p className="text-[10px] font-bold text-slate-500">Reviewer's Note</p>
                              <p className="text-xs text-slate-700 mt-1">{appeal.reviewer_note}</p>
                            </div>
                          )}

                          <div className="flex flex-wrap justify-between gap-2 text-[10px] text-slate-500">
                            <span>Submitted: {new Date(appeal.created_at).toLocaleString()}</span>
                            {appeal.reviewer_name && <span>Reviewed by: {appeal.reviewer_name}</span>}
                          </div>

                          {appeal.reviewed_at && (
                            <p className="text-[10px] text-slate-500">
                              Reviewed: {new Date(appeal.reviewed_at).toLocaleString()}
                            </p>
                          )}
                        </div>
                      ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
