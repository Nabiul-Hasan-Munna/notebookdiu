
import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api';
import { AdminReport, ModerationQueueItem } from '../../types';
import {
  Bot, Flag, Search, RefreshCw, Clock3, AlertTriangle,
  CheckCircle2, XCircle, FileText, UserRound, Sparkles,
  Loader2, Trash2, Check, X, ShieldCheck, Eye,
  MessageSquare, ChevronRight, Filter
} from 'lucide-react';


function ModerationAttachmentPreview({
  attachment
}: {
  attachment: {
    id: number;
    name: string;
    type: string | null;
  };
}) {
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let objectUrl = '';

    api.getPostAttachmentPreview(attachment.id)
      .then(blob => {
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      })
      .catch(() => setError('Could not load this image.'));

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id]);

  const isImage =
    attachment.type?.startsWith('image/') ||
    /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(attachment.name);

  if (error) {
    return <p className="text-sm text-red-500">{error}</p>;
  }

  if (!previewUrl) {
    return <p className="text-sm text-gray-500">Loading attachment...</p>;
  }

  if (!isImage) {
    return <p className="text-sm text-gray-600">{attachment.name}</p>;
  }

  return (
    <img
      src={previewUrl}
      alt={attachment.name}
      className="max-h-80 max-w-full rounded-lg border object-contain"
    />
  );
}

type Tab = 'AI' | 'REPORTS';
type RiskFilter = 'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

const riskStyles: Record<string, string> = {
  CRITICAL: 'bg-rose-100 text-rose-700 border-rose-200',
  HIGH: 'bg-orange-100 text-orange-700 border-orange-200',
  MEDIUM: 'bg-amber-100 text-amber-700 border-amber-200',
  LOW: 'bg-emerald-100 text-emerald-700 border-emerald-200'
};

const decisionStyles: Record<string, string> = {
  AI_REJECT: 'bg-rose-50 text-rose-700',
  NEEDS_REVIEW: 'bg-amber-50 text-amber-700',
  AUTO_PUBLISH: 'bg-emerald-50 text-emerald-700'
};

const getReasons = (value: ModerationQueueItem['ai_reasons']): string[] => {
  if (Array.isArray(value)) return value;

  if (!value) return [];

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [String(parsed)];
  } catch {
    return [value];
  }
};

const getTags = (value: ModerationQueueItem['tags']): string[] => {
  if (Array.isArray(value)) return value;

  if (!value) return [];

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [value];
  } catch {
    return value.split(',').map(tag => tag.trim()).filter(Boolean);
  }
};

const formatDate = (date?: string | null) => {
  if (!date) return 'Unknown date';

  const parsed = new Date(date);

  return Number.isNaN(parsed.getTime())
    ? 'Unknown date'
    : parsed.toLocaleString();
};

export const AdminModerationPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('AI');

  const [queue, setQueue] = useState<ModerationQueueItem[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  const [selectedPost, setSelectedPost] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(null), 3000);
  };

  const loadData = async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError(null);

    const [queueResult, reportResult] = await Promise.allSettled([
      api.getAdminModerationQueue(),
      api.getAdminReports()
    ]);

    if (queueResult.status === 'fulfilled') {
      const posts = queueResult.value.posts || [];
      setQueue(posts);

      setSelectedPost(current =>
        current && posts.some(post => post.post_id === current)
          ? current
          : posts[0]?.post_id ?? null
      );
    } else {
      setError(queueResult.reason?.message || 'Failed to load AI moderation queue.');
    }

    if (reportResult.status === 'fulfilled') {
      setReports(reportResult.value);
    } else {
      console.error('Failed to load reports:', reportResult.reason);
    }

    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filteredQueue = useMemo(() => {
    return queue.filter(post => {
      const term = search.toLowerCase();

      const matchesSearch =
        !term ||
        post.title?.toLowerCase().includes(term) ||
        post.content?.toLowerCase().includes(term) ||
        post.author_name?.toLowerCase().includes(term) ||
        String(post.post_id).includes(term);

      const matchesRisk =
        riskFilter === 'ALL' || post.risk_level === riskFilter;

      return matchesSearch && matchesRisk;
    });
  }, [queue, search, riskFilter]);

  const selected = queue.find(
    post => post.post_id === selectedPost
  );

  const stats = useMemo(() => ({
    pending: queue.length,
    critical: queue.filter(p => p.risk_level === 'CRITICAL').length,
    high: queue.filter(p => p.risk_level === 'HIGH').length,
    reports: reports.filter(r => r.status === 'PENDING').length
  }), [queue, reports]);

  const handleReview = async (action: 'APPROVE' | 'REJECT') => {
    if (!selected) return;

    const message = action === 'APPROVE'
      ? 'Approve this post and publish it?'
      : 'Reject this post and hide it?';

    if (!window.confirm(message)) return;

    setActionLoading(selected.post_id);

    try {
      const result = await api.reviewModerationPost(
        selected.post_id,
        action,
        notes
      );

      setQueue(current =>
        current.filter(post => post.post_id !== selected.post_id)
      );

      setSelectedPost(null);
      setNotes('');

      showToast(
        action === 'APPROVE'
          ? `Post published! ${result.pointsAwarded > 0
              ? `+${result.pointsAwarded} Knowledge Points awarded.`
              : 'Reward already recorded.'}`
          : 'Post rejected and hidden.'
      );
    } catch (err: any) {
      showToast(err.message || 'Moderation action failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReportAction = async (
    reportId: number,
    status: 'RESOLVED' | 'DISMISSED',
    action?: 'DELETE_POST'
  ) => {
    try {
      await api.resolveReport(reportId, status, action);

      setReports(current =>
        current.map(report =>
          report.id === reportId
            ? { ...report, status }
            : report
        )
      );

      showToast(
        action === 'DELETE_POST'
          ? 'Post deleted and report resolved.'
          : `Report marked as ${status}.`
      );
    } catch (err: any) {
      showToast(err.message || 'Report action failed.');
    }
  };

  const pendingReports = reports.filter(
    report => report.status === 'PENDING'
  );

  return (
    <div className="space-y-6 pb-10">

      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-sm font-semibold px-5 py-3 rounded-xl shadow-2xl">
          {toastMessage}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 bg-blue-100 rounded-xl">
              <ShieldCheck className="w-6 h-6 text-blue-700" />
            </div>
            <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
              DIUNOTEBOOK Administration
            </span>
          </div>

          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Moderation Center
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            AI-assisted content governance and community safety.
          </p>
        </div>

        <button
          onClick={() => void loadData(true)}
          disabled={refreshing}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Queue
        </button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Pending Review"
          value={stats.pending}
          icon={<Clock3 />}
          color="blue"
        />
        <StatCard
          label="Critical Risk"
          value={stats.critical}
          icon={<AlertTriangle />}
          color="rose"
        />
        <StatCard
          label="High Risk"
          value={stats.high}
          icon={<ShieldCheck />}
          color="orange"
        />
        <StatCard
          label="Pending Reports"
          value={stats.reports}
          icon={<Flag />}
          color="amber"
        />
      </div>

      {/* Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('AI')}
          className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-colors ${
            activeTab === 'AI'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Bot className="w-4 h-4" />
          AI Review Queue
          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-xs">
            {stats.pending}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('REPORTS')}
          className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-colors ${
            activeTab === 'REPORTS'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Flag className="w-4 h-4" />
          User Reports
          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs">
            {stats.reports}
          </span>
        </button>
      </div>

      {/* AI REVIEW TAB */}
      {activeTab === 'AI' && (
        <div className="space-y-4">

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />

              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search posts, authors or post ID..."
                className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />

              <select
                value={riskFilter}
                onChange={e => setRiskFilter(e.target.value as RiskFilter)}
                className="pl-10 pr-8 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium outline-none"
              >
                <option value="ALL">All Risk Levels</option>
                <option value="CRITICAL">Critical Risk</option>
                <option value="HIGH">High Risk</option>
                <option value="MEDIUM">Medium Risk</option>
                <option value="LOW">Low Risk</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700 flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                onClick={() => void loadData(true)}
                className="font-bold underline"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
              <p className="text-sm text-slate-500 mt-3">
                Loading AI moderation queue...
              </p>
            </div>
          ) : !error && filteredQueue.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-14 text-center">
              <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-4">
                {queue.length === 0 ? 'All Clear!' : 'No Matching Posts'}
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                {queue.length === 0
                  ? 'There are no posts waiting for human moderation.'
                  : 'Try changing your search or risk filter.'}
              </p>
            </div>
          ) : !error && (
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">

              {/* Queue List */}
              <div className="xl:col-span-2 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800">
                    Review Requests
                  </h3>
                  <span className="text-xs text-slate-400">
                    {filteredQueue.length} posts
                  </span>
                </div>

                {filteredQueue.map(post => (
                  <button
                    key={post.post_id}
                    onClick={() => {
                      setSelectedPost(post.post_id);
                      setNotes('');
                    }}
                    className={`w-full text-left bg-white border rounded-2xl p-4 transition-all ${
                      selectedPost === post.post_id
                        ? 'border-blue-400 ring-2 ring-blue-50 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className={`text-[10px] font-black px-2 py-1 rounded-lg border ${
                        riskStyles[post.risk_level] || riskStyles.LOW
                      }`}>
                        {post.risk_level || 'UNKNOWN'} RISK
                      </span>

                      <span className="text-[10px] text-slate-400">
                        #{post.post_id}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 line-clamp-2">
                      {post.title}
                    </h4>

                    <p className="text-xs text-slate-500 mt-2">
                      {post.author_name} · {post.type}
                    </p>

                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
                      <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${
                        decisionStyles[post.ai_decision] || 'bg-slate-100 text-slate-600'
                      }`}>
                        {post.ai_decision?.replace(/_/g, ' ')}
                      </span>

                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>

              {/* Selected Post Detail */}
              <div className="xl:col-span-3">
                {selected ? (
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">

                    <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Eye className="w-4 h-4 text-blue-600" />
                        <h3 className="font-bold text-slate-900">
                          Post Review
                        </h3>
                      </div>

                      <span className="text-xs text-slate-400">
                        ID #{selected.post_id}
                      </span>
                    </div>

                    <div className="p-5 space-y-5">

                      {/* AI Analysis */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-4">
                          <Sparkles className="w-5 h-5 text-blue-600" />
                          <h4 className="font-bold text-slate-900">
                            AI Moderation Analysis
                          </h4>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <div>
                            <p className="text-[10px] uppercase font-bold text-slate-400">
                              Decision
                            </p>
                            <p className="text-xs font-bold mt-1 text-slate-800">
                              {selected.ai_decision?.replace(/_/g, ' ')}
                            </p>
                          </div>

                          <div>
                            <p className="text-[10px] uppercase font-bold text-slate-400">
                              Risk Level
                            </p>
                            <span className={`inline-block mt-1 text-xs font-bold px-2 py-1 rounded-md ${
                              riskStyles[selected.risk_level] || riskStyles.LOW
                            }`}>
                              {selected.risk_level}
                            </span>
                          </div>

                          <div>
                            <p className="text-[10px] uppercase font-bold text-slate-400">
                              Confidence
                            </p>
                            <p className="text-xs font-bold mt-1 text-slate-800">
                              {selected.confidence != null
                                ? `${(Number(selected.confidence) <= 1
                                    ? Number(selected.confidence) * 100
                                    : Number(selected.confidence)).toFixed(1)}%`
                                : 'N/A'}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4">
                          <p className="text-[10px] uppercase font-bold text-slate-400 mb-2">
                            AI Reasons
                          </p>

                          {getReasons(selected.ai_reasons).length > 0 ? (
                            <ul className="space-y-2">
                              {getReasons(selected.ai_reasons).map((reason, index) => (
                                <li
                                  key={index}
                                  className="flex items-start gap-2 text-xs text-slate-700"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                  {reason}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs text-slate-400">
                              No explanation provided by AI.
                            </p>
                          )}
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap justify-between gap-2 text-[10px] text-slate-400">
                          <span>Model: {selected.ai_model || 'Unknown'}</span>
                          <span>Checked: {formatDate(selected.ai_checked_at)}</span>
                        </div>
                      </div>

                      {/* Author */}
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mb-3">
                          Submitted By
                        </p>

                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                            <UserRound className="w-5 h-5 text-blue-700" />
                          </div>

                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {selected.author_name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {selected.author_email}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              Student ID: {selected.author_student_id || 'N/A'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Post Content */}
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-[10px] font-bold text-slate-400 uppercase">
                            Submitted Content
                          </p>
                          <span className="text-[10px] text-slate-400">
                            {selected.type}
                          </span>
                        </div>

                        <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                          <h2 className="text-base font-bold text-slate-900">
                            {selected.title}
                          </h2>

                          <p className="text-sm text-slate-600 leading-7 whitespace-pre-wrap break-words">
                            {selected.content}
                          </p>

                          {getTags(selected.tags).length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-2">
                              {getTags(selected.tags).map((tag, index) => (
                                <span
                                  key={index}
                                  className="text-[10px] font-semibold px-2 py-1 bg-slate-100 text-slate-600 rounded-md"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                                            {/* Post Attachments */}
                      {selected.attachments?.length > 0 && (
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-3">
                            Uploaded Attachments ({selected.attachments.length})
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {selected.attachments.map(attachment => (
                              <div
                                key={attachment.id}
                                className="border border-slate-200 rounded-xl p-3 space-y-2"
                              >
                                <ModerationAttachmentPreview
                                  attachment={attachment}
                                />

                                <p className="text-xs text-slate-600 break-all">
                                  {attachment.name}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Review Notes */}
                      <div>
                        <label className="text-xs font-bold text-slate-700 flex items-center gap-2 mb-2">
                          <MessageSquare className="w-4 h-4" />
                          Moderator Notes
                        </label>

                        <textarea
                          value={notes}
                          onChange={e => setNotes(e.target.value)}
                          rows={3}
                          maxLength={2000}
                          placeholder="Explain your decision (optional)..."
                          className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 resize-y"
                        />
                        <p className="text-[10px] text-slate-400 text-right mt-1">
                          {notes.length}/2000
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-slate-100">
                        <button
                          onClick={() => void handleReview('REJECT')}
                          disabled={actionLoading !== null}
                          className="flex-1 flex justify-center items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-bold hover:bg-rose-100 disabled:opacity-50"
                        >
                          {actionLoading === selected.post_id
                            ? <Loader2 className="w-4 h-4 animate-spin" />
                            : <XCircle className="w-4 h-4" />}
                          Reject & Hide
                        </button>

                        <button
                          onClick={() => void handleReview('APPROVE')}
                          disabled={actionLoading !== null}
                          className="flex-1 flex justify-center items-center gap-2 px-4 py-3 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-50"
                        >
                          {actionLoading === selected.post_id
                            ? <Loader2 className="w-4 h-4 animate-spin" />
                            : <CheckCircle2 className="w-4 h-4" />}
                          Approve & Publish
                        </button>
                      </div>

                      <p className="text-[10px] text-slate-400 text-center">
                        Approval publishes the post and awards +10 Knowledge Points if the reward has not already been recorded.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm text-slate-500 mt-3">
                      Select a post to review its AI analysis.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* USER REPORTS TAB */}
      {activeTab === 'REPORTS' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-bold text-slate-900">
              Community Reports
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Review content reported by the UniverseDIU community.
            </p>
          </div>

          {loading ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
            </div>
          ) : reports.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
              <p className="font-bold text-slate-800 mt-3">
                No Community Reports
              </p>
            </div>
          ) : (
            reports.map(report => (
              <div
                key={report.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Flag className="w-4 h-4 text-rose-500" />
                    <span className="text-sm font-bold text-slate-800">
                      {report.reason}
                    </span>
                  </div>

                  <span className={`text-[10px] font-bold px-3 py-1 rounded-full ${
                    report.status === 'PENDING'
                      ? 'bg-amber-50 text-amber-700'
                      : report.status === 'RESOLVED'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {report.status}
                  </span>
                </div>

                <div className="text-xs text-slate-500">
                  Reported by <strong>{report.reporter_name}</strong> ({report.reporter_email})
                </div>

                <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                  <h4 className="text-sm font-bold text-slate-900">
                    {report.post_title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-2 leading-6">
                    {report.post_content}
                  </p>
                </div>

                {report.status === 'PENDING' && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      onClick={() => void handleReportAction(report.id, 'DISMISSED')}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Dismiss
                    </button>

                    <button
                      onClick={() => void handleReportAction(report.id, 'RESOLVED')}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Keep Post
                    </button>

                    <button
                      onClick={() => {
                        if (window.confirm('Delete this reported post permanently?')) {
                          void handleReportAction(
                            report.id,
                            'RESOLVED',
                            'DELETE_POST'
                          );
                        }
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Post
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

// Statistics card
const StatCard = ({
  label,
  value,
  icon,
  color
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}) => {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600',
    rose: 'bg-rose-50 text-rose-600',
    orange: 'bg-orange-50 text-orange-600',
    amber: 'bg-amber-50 text-amber-600'
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${colors[color]}`}>
        {icon}
      </div>

      <p className="text-2xl font-black text-slate-900 mt-3">
        {value}
      </p>

      <p className="text-xs font-semibold text-slate-500 mt-1">
        {label}
      </p>
    </div>
  );
};
