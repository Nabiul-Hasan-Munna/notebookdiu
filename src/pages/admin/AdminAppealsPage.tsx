
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Scale,
  Clock3,
  CheckCircle2,
  XCircle,
  Eye,
  UserRound,
  FileText,
  AlertTriangle,
  Loader2,
  X,
  ShieldCheck,
  MessageSquare,
  GraduationCap
} from 'lucide-react';
import { api } from '../../services/api';

interface Appeal {
  id: number;
  violation_id: number;
  user_id: number;
  appeal_reason: string;
  evidence: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewer_note: string | null;
  created_at: string;
  user_name: string;
  user_email: string;
  student_id: string | null;
  post_id: number | null;
  severity: string;
  violation_reason: string;
  post_title: string | null;
  reviewer_name: string | null;
}

type FilterStatus = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

const statusStyles: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-700 border-amber-200',
  APPROVED: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-100 text-rose-700 border-rose-200'
};

const formatDate = (value?: string | null) => {
  if (!value) return 'Unknown date';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : date.toLocaleString();
};

export const AdminAppealsPage: React.FC = () => {
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('ALL');

  const [selectedAppeal, setSelectedAppeal] =
    useState<Appeal | null>(null);

  const [reviewerNote, setReviewerNote] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const loadAppeals = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError('');

    try {
      const data = await api.getAdminAppeals();
      setAppeals(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load appeals.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAppeals();
  }, [loadAppeals]);

  const filteredAppeals = useMemo(() => {
    const term = search.trim().toLowerCase();

    return appeals.filter(appeal => {
      const matchesStatus =
        filter === 'ALL' || appeal.status === filter;

      const matchesSearch =
        !term ||
        [
          appeal.user_name,
          appeal.user_email,
          appeal.student_id,
          appeal.appeal_reason,
          appeal.post_title,
          String(appeal.id),
          String(appeal.violation_id)
        ].some(value =>
          String(value || '').toLowerCase().includes(term)
        );

      return matchesStatus && matchesSearch;
    });
  }, [appeals, filter, search]);

  const counts = useMemo(() => ({
    total: appeals.length,
    pending: appeals.filter(a => a.status === 'PENDING').length,
    approved: appeals.filter(a => a.status === 'APPROVED').length,
    rejected: appeals.filter(a => a.status === 'REJECTED').length
  }), [appeals]);

  const openDetails = (appeal: Appeal) => {
    setSelectedAppeal(appeal);
    setReviewerNote(appeal.reviewer_note || '');
    setSuccessMessage('');
  };

  const closeDetails = () => {
    if (reviewing) return;

    setSelectedAppeal(null);
    setReviewerNote('');
  };

  const handleReview = async (
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    if (!selectedAppeal || reviewing) return;

    const action = decision === 'APPROVED' ? 'approve' : 'reject';

    const confirmed = window.confirm(
      `Are you sure you want to ${action} appeal #${selectedAppeal.id}?`
    );

    if (!confirmed) return;

    setReviewing(true);
    setError('');

    try {
      const result = await api.reviewAdminAppeal(
        selectedAppeal.id,
        decision,
        reviewerNote.trim()
      );

      setSuccessMessage(
        result.message || `Appeal ${action}d successfully.`
      );

      await loadAppeals();

      setSelectedAppeal(null);
      setReviewerNote('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Review failed.'
      );
    } finally {
      setReviewing(false);
    }
  };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-600 mb-2">
            <Scale className="w-5 h-5" />
            <span className="text-xs font-black uppercase tracking-widest">
              Trust & Safety
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Violation Appeals
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Review student appeals and manage violation decisions.
          </p>
        </div>

        <button
          onClick={() => loadAppeals(true)}
          disabled={refreshing || loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Feedback */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {successMessage}
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          {
            label: 'Total Appeals',
            value: counts.total,
            icon: FileText,
            color: 'text-blue-600',
            bg: 'bg-blue-50'
          },
          {
            label: 'Pending',
            value: counts.pending,
            icon: Clock3,
            color: 'text-amber-600',
            bg: 'bg-amber-50'
          },
          {
            label: 'Approved',
            value: counts.approved,
            icon: CheckCircle2,
            color: 'text-emerald-600',
            bg: 'bg-emerald-50'
          },
          {
            label: 'Rejected',
            value: counts.rejected,
            icon: XCircle,
            color: 'text-rose-600',
            bg: 'bg-rose-50'
          }
        ].map(item => (
          <div
            key={item.label}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5"
          >
            <div className={`w-10 h-10 rounded-xl ${item.bg} ${item.color} flex items-center justify-center mb-3`}>
              <item.icon className="w-5 h-5" />
            </div>

            <p className="text-2xl font-black text-slate-900">
              {item.value}
            </p>

            <p className="text-xs font-bold text-slate-500 mt-1">
              {item.label}
            </p>
          </div>
        ))}
      </div>

      {/* Appeals table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">

        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4">
          <div>
            <h2 className="font-black text-slate-900">
              Appeal Submissions
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Review submitted appeals and their supporting evidence.
            </p>
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />

              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search student, email, appeal ID..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={filter}
              onChange={e => setFilter(e.target.value as FilterStatus)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Appeals</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            <p className="text-sm font-semibold">Loading appeals...</p>
          </div>
        ) : filteredAppeals.length === 0 ? (
          <div className="py-20 text-center">
            <Scale className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-700">
              No appeals found
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              Try changing your search or filter.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[850px]">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-black">Student</th>
                    <th className="px-5 py-4 font-black">Appeal</th>
                    <th className="px-5 py-4 font-black">Violation</th>
                    <th className="px-5 py-4 font-black">Submitted</th>
                    <th className="px-5 py-4 font-black">Status</th>
                    <th className="px-5 py-4 font-black text-right">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredAppeals.map(appeal => (
                    <tr key={appeal.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-bold text-sm text-slate-800">
                          {appeal.user_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {appeal.student_id || appeal.user_email}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-bold text-slate-700">
                          #{appeal.id}
                        </p>
                        <p className="text-xs text-slate-500">
                          Violation #{appeal.violation_id}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-xs font-bold text-slate-700">
                          {appeal.severity}
                        </span>
                        <p className="text-xs text-slate-500 max-w-40 truncate">
                          {appeal.post_title || 'No post title'}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-500">
                        {formatDate(appeal.created_at)}
                      </td>

                      <td className="px-5 py-4">
                        <span className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] font-black ${statusStyles[appeal.status] || ''}`}>
                          {appeal.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => openDetails(appeal)}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold"
                        >
                          <Eye className="w-4 h-4" />
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 text-xs text-slate-500">
              Showing {filteredAppeals.length} of {appeals.length} appeals
            </div>
          </>
        )}
      </div>

      {/* Appeal Details Modal */}
      {selectedAppeal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">

            <div className="sticky top-0 z-10 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-black text-lg text-slate-900">
                  Appeal #{selectedAppeal.id}
                </h2>
                <p className="text-xs text-slate-500">
                  Violation #{selectedAppeal.violation_id}
                </p>
              </div>

              <button
                onClick={closeDetails}
                disabled={reviewing}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">

              {/* Student information */}
              <section>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                  Student Information
                </h3>

                <div className="bg-slate-50 rounded-xl p-4 flex items-start gap-3">
                  <div className="w-10 h-10 bg-blue-100 text-blue-700 rounded-xl flex items-center justify-center">
                    <UserRound className="w-5 h-5" />
                  </div>

                  <div className="min-w-0">
                    <p className="font-bold text-slate-800">
                      {selectedAppeal.user_name}
                    </p>
                    <p className="text-xs text-slate-500 break-all">
                      {selectedAppeal.user_email}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Student ID: {selectedAppeal.student_id || 'N/A'}
                      {' · '}
                      User ID: {selectedAppeal.user_id}
                    </p>
                  </div>
                </div>
              </section>

              {/* Violation information */}
              <section>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                  Original Violation
                </h3>

                <div className="border border-rose-100 bg-rose-50/50 rounded-xl p-4 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <span className="px-2 py-1 rounded-md bg-rose-100 text-rose-700 text-[10px] font-black">
                      {selectedAppeal.severity}
                    </span>
                    <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                      Post #{selectedAppeal.post_id ?? 'N/A'}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-slate-800">
                    {selectedAppeal.post_title || 'No post title'}
                  </p>

                  <p className="text-sm text-slate-600 whitespace-pre-wrap">
                    {selectedAppeal.violation_reason || 'No violation reason provided.'}
                  </p>
                </div>
              </section>

              {/* Appeal reason */}
              <section>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                  Student's Appeal Reason
                </h3>

                <div className="border border-blue-100 bg-blue-50/50 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2 text-blue-700">
                    <MessageSquare className="w-4 h-4" />
                    <span className="text-xs font-bold">Appeal Statement</span>
                  </div>

                  <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {selectedAppeal.appeal_reason}
                  </p>
                </div>
              </section>

              {/* Evidence */}
              <section>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                  Supporting Evidence
                </h3>

                <div className="border border-slate-200 rounded-xl p-4">
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">
                    {selectedAppeal.evidence || 'No additional evidence submitted.'}
                  </p>
                </div>
              </section>

              {/* Review status */}
              <section className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50">
                <div>
                  <p className="text-xs font-bold text-slate-500">
                    Current Appeal Status
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Submitted {formatDate(selectedAppeal.created_at)}
                  </p>
                </div>

                <span className={`px-3 py-1.5 rounded-full border text-[10px] font-black ${statusStyles[selectedAppeal.status] || ''}`}>
                  {selectedAppeal.status}
                </span>
              </section>

              {selectedAppeal.status !== 'PENDING' && (
                <section className="p-4 rounded-xl border border-slate-200">
                  <p className="text-xs font-black text-slate-500 uppercase">
                    Previous Review
                  </p>
                  <p className="text-sm text-slate-700 mt-2">
                    {selectedAppeal.reviewer_note || 'No reviewer note.'}
                  </p>
                  <p className="text-xs text-slate-500 mt-2">
                    Reviewed by: {selectedAppeal.reviewer_name || 'Administrator'}
                  </p>
                </section>
              )}

              {/* Admin review */}
              {selectedAppeal.status === 'PENDING' && (
                <section>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                    Admin Decision
                  </h3>

                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Reviewer Note
                  </label>

                  <textarea
                    value={reviewerNote}
                    onChange={e => setReviewerNote(e.target.value)}
                    disabled={reviewing}
                    rows={4}
                    placeholder="Explain the reason for your decision..."
                    className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none resize-y focus:ring-2 focus:ring-blue-500"
                  />

                  <p className="text-xs text-slate-400 mt-2">
                    This note will be saved in the appeal review record.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                    <button
                      onClick={() => handleReview('APPROVED')}
                      disabled={reviewing}
                      className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {reviewing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      Approve Appeal
                    </button>

                    <button
                      onClick={() => handleReview('REJECTED')}
                      disabled={reviewing}
                      className="flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-600 text-white font-bold text-sm hover:bg-rose-700 disabled:opacity-50"
                    >
                      {reviewing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <XCircle className="w-4 h-4" />
                      )}
                      Reject Appeal
                    </button>
                  </div>
                </section>
              )}

              {selectedAppeal.status !== 'PENDING' && (
                <div className="p-4 bg-slate-50 rounded-xl text-center">
                  <GraduationCap className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-600">
                    This appeal has already been reviewed.
                  </p>
                </div>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
};
