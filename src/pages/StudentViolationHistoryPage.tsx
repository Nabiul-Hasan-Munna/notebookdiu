import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { api } from "../services/api";

interface Violation {
  id: number;
  post_id: number | null;
  violation_type: string;
  severity: "WARNING" | "STRIKE" | "SEVERE";
  reason: string;
  status: "ACTIVE" | "REVERSED";
  created_at: string;
  post_title: string | null;
  appeal_id: number | null;
  appeal_status: "PENDING" | "APPROVED" | "REJECTED" | null;
  appeal_reason: string | null;
  reviewer_note: string | null;
  appeal_created_at: string | null;
}

const StudentViolationHistoryPage: React.FC = () => {
  const [violations, setViolations] = useState<Violation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedViolation, setSelectedViolation] = useState<number | null>(null);
  const [appealReason, setAppealReason] = useState("");
  const [evidence, setEvidence] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadViolations = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      setError("");
      const data = await api.getMyViolations();
      setViolations(data);
    } catch (err: any) {
      setError(err.message || "Failed to load violation history.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadViolations();
  }, [loadViolations]);

  const handleAppealSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    violationId: number,
  ) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const reason = appealReason.trim();
    const proof = evidence.trim();

    if (reason.length < 10 || reason.length > 3000) {
      setError("Appeal reason must be between 10 and 3000 characters.");
      return;
    }

    try {
      setSubmitting(true);

      const result = await api.submitViolationAppeal(
        violationId,
        reason,
        proof || undefined,
      );

      setSuccess(result.message || "Your appeal has been submitted.");
      setSelectedViolation(null);
      setAppealReason("");
      setEvidence("");

      await loadViolations(true);
    } catch (err: any) {
      setError(err.message || "Unable to submit your appeal.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeCount = violations.filter(
    (v) => v.status === "ACTIVE",
  ).length;

  const reversedCount = violations.filter(
    (v) => v.status === "REVERSED",
  ).length;

  const appealCount = violations.filter(
    (v) => Boolean(v.appeal_id),
  ).length;

  const severityClass = (severity: string) => {
    switch (severity) {
      case "WARNING":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "STRIKE":
        return "bg-orange-50 text-orange-700 border-orange-200";
      case "SEVERE":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-slate-50 text-slate-700 border-slate-200";
    }
  };

  const appealStatusClass = (status: string | null) => {
    switch (status) {
      case "APPROVED":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "REJECTED":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "PENDING":
        return "bg-amber-50 text-amber-700 border-amber-200";
      default:
        return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  const formatDate = (date: string) => {
    if (!date) return "Date unavailable";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return date;

    return parsed.toLocaleString();
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">

        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-blue-600">
              <ShieldAlert size={21} />
              <span className="text-xs font-bold uppercase tracking-wider">
                Account & Moderation
              </span>
            </div>

            <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Violation History
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Review your account violations and submit an appeal when eligible.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadViolations(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw
              size={15}
              className={refreshing ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Summary */}
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
              Total Violations
            </p>
            <p className="mt-2 text-3xl font-black text-slate-900">
              {violations.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              All recorded violations
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-600">
              Active Violations
            </p>
            <p className="mt-2 text-3xl font-black text-amber-700">
              {activeCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Currently active
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
              Reversed
            </p>
            <p className="mt-2 text-3xl font-black text-emerald-700">
              {reversedCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Successfully reversed
            </p>
          </div>
        </div>

        {/* Appeal information */}
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <ShieldCheck size={21} className="mt-0.5 shrink-0 text-blue-600" />
          <div>
            <h3 className="text-sm font-bold text-blue-900">
              About violation appeals
            </h3>
            <p className="mt-1 text-xs leading-5 text-blue-800">
              You can submit one appeal for each active violation. Explain
              clearly why you believe the violation should be reconsidered.
              Your appeal will be reviewed by an administrator.
            </p>
            <p className="mt-2 text-xs font-semibold text-blue-700">
              Appeals submitted: {appealCount}
            </p>
          </div>
        </div>

        {/* Loading */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center">
            <Loader2 className="mx-auto mb-3 animate-spin text-blue-600" size={30} />
            <p className="text-sm font-semibold text-slate-500">
              Loading your violation history...
            </p>
          </div>
        ) : violations.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-16 text-center shadow-sm">
            <ShieldCheck size={42} className="mx-auto mb-3 text-emerald-500" />
            <h3 className="text-lg font-bold text-slate-800">
              No violations found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Your account has no recorded violations.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {violations.map((violation) => (
              <div
                key={violation.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="space-y-4 p-5">

                  {/* Violation heading */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        {violation.violation_type.replace(/_/g, " ")}
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        Violation #{violation.id}
                        {" · "}
                        {formatDate(violation.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`rounded-full border px-3 py-1 text-[10px] font-black ${severityClass(violation.severity)}`}
                      >
                        {violation.severity}
                      </span>

                      <span
                        className={`rounded-full border px-3 py-1 text-[10px] font-black ${
                          violation.status === "ACTIVE"
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {violation.status}
                      </span>
                    </div>
                  </div>

                  {/* Related post */}
                  {violation.post_title && (
                    <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                      <FileText size={15} className="shrink-0" />
                      <span>
                        Related post:{" "}
                        <strong>{violation.post_title}</strong>
                      </span>
                    </div>
                  )}

                  {/* Reason */}
                  <div>
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Violation reason
                    </p>
                    <p className="text-sm leading-6 text-slate-700">
                      {violation.reason || "No additional reason provided."}
                    </p>
                  </div>

                  {/* Existing appeal */}
                  {violation.appeal_id ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-800">
                          Appeal submitted
                        </h4>

                        <span
                          className={`rounded-full border px-3 py-1 text-[10px] font-black ${appealStatusClass(violation.appeal_status)}`}
                        >
                          {violation.appeal_status || "SUBMITTED"}
                        </span>
                      </div>

                      {violation.appeal_reason && (
                        <div className="mt-3">
                          <p className="text-[11px] font-bold text-slate-400">
                            Your appeal reason
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                            {violation.appeal_reason}
                          </p>
                        </div>
                      )}

                      {violation.appeal_created_at && (
                        <p className="mt-2 text-xs text-slate-400">
                          Submitted: {formatDate(violation.appeal_created_at)}
                        </p>
                      )}

                      {violation.reviewer_note && (
                        <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3">
                          <p className="text-[11px] font-bold text-blue-700">
                            Reviewer note
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-blue-900">
                            {violation.reviewer_note}
                          </p>
                        </div>
                      )}

                      {violation.appeal_status === "PENDING" && (
                        <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-amber-700">
                          <Clock3 size={14} />
                          Your appeal is waiting for review.
                        </p>
                      )}

                      {violation.appeal_status === "APPROVED" && (
                        <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 size={14} />
                          Your appeal was approved.
                        </p>
                      )}

                      {violation.appeal_status === "REJECTED" && (
                        <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-rose-700">
                          <XCircle size={14} />
                          Your appeal was rejected.
                        </p>
                      )}
                    </div>
                  ) : violation.status === "ACTIVE" ? (
                    <div>
                      {selectedViolation === violation.id ? (
                        <form
                          onSubmit={(e) => handleAppealSubmit(e, violation.id)}
                          className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4"
                        >
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">
                              Submit an appeal
                            </h4>
                            <p className="mt-1 text-xs text-slate-500">
                              Explain why this violation should be reconsidered.
                            </p>
                          </div>

                          <div>
                            <label className="mb-2 block text-xs font-bold text-slate-700">
                              Appeal reason *
                            </label>
                            <textarea
                              value={appealReason}
                              onChange={(e) => setAppealReason(e.target.value)}
                              rows={5}
                              minLength={10}
                              maxLength={3000}
                              required
                              placeholder="Write your explanation here (10–3000 characters)..."
                              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                            <p className="mt-1 text-right text-[11px] text-slate-400">
                              {appealReason.length}/3000 characters
                            </p>
                          </div>

                          <div>
                            <label className="mb-2 block text-xs font-bold text-slate-700">
                              Supporting evidence (optional)
                            </label>
                            <textarea
                              value={evidence}
                              onChange={(e) => setEvidence(e.target.value)}
                              rows={3}
                              placeholder="Add relevant evidence or supporting information..."
                              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={submitting || appealReason.trim().length < 10}
                              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {submitting ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <Send size={15} />
                              )}
                              {submitting ? "Submitting..." : "Submit Appeal"}
                            </button>

                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => {
                                setSelectedViolation(null);
                                setAppealReason("");
                                setEvidence("");
                              }}
                              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setError("");
                            setSuccess("");
                            setSelectedViolation(violation.id);
                            setAppealReason("");
                            setEvidence("");
                          }}
                          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700"
                        >
                          <Send size={14} />
                          Submit Appeal
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs font-medium text-slate-400">
                      This violation is no longer active and cannot be appealed.
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          Your violation and appeal records are visible only to you and authorized administrators.
        </p>
      </div>
    </div>
  );
};

export default StudentViolationHistoryPage;
