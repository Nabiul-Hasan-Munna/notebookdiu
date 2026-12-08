import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { api } from '../services/api';
import { createSCIFingerprints } from '../utils/sciFingerprint';
import {
  ArrowLeft,
  Send,
  X,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  BookOpen,
  Tag,
  ShieldCheck,
} from 'lucide-react';

type QuestionReview = {
  decision: string;
  riskLevel: string;
  confidence: number;
  reasons: string[];
  checked: boolean;
};

export const AskQuestionPage: React.FC = () => {
  const navigate = useNavigate();

  const [question, setQuestion] = useState('');
  const [details, setDetails] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [duplicateWarning, setDuplicateWarning] = useState<any>(null);
  const [duplicateCheckKey, setDuplicateCheckKey] = useState<string | null>(null);

  const [reviewPreview, setReviewPreview] =
    useState<QuestionReview | null>(null);

  const [reviewSnapshot, setReviewSnapshot] =
    useState<string | null>(null);

  const getReviewSnapshot = () =>
    JSON.stringify({
      question: question.trim(),
      details: details.trim(),
      courseCode,
      tags,
    });

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !tagInput.trim()) return;

    e.preventDefault();

    const newTag = tagInput.trim();

    if (!tags.some((tag) => tag.toLowerCase() === newTag.toLowerCase())) {
      setTags((previous) => [...previous, newTag]);
    }

    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((previous) => previous.filter((tag) => tag !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!question.trim()) {
      setError('Please enter your question.');
      return;
    }

    if (question.trim().length < 10) {
      setError('Please provide a more descriptive question.');
      return;
    }

    if (submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const title = question.trim();
      const content = details.trim() || title;
      const currentSnapshot = getReviewSnapshot();

      // STEP 1: SCI duplicate detection.
      const fingerprints = await createSCIFingerprints(
        title,
        content,
        [],
      );

      const currentCheckKey = JSON.stringify(fingerprints);

      const alreadyConfirmed =
        duplicateWarning?.isDuplicate &&
        duplicateCheckKey === currentCheckKey;

      if (!alreadyConfirmed) {
        const duplicateResult = await api.checkDuplicateContent(
          fingerprints,
          undefined,
          title,
          content,
          [],
        );

        if (duplicateResult.isDuplicate) {
          setDuplicateWarning(duplicateResult);
          setDuplicateCheckKey(currentCheckKey);
          return;
        }

        setDuplicateWarning(null);
        setDuplicateCheckKey(null);
      }

      // STEP 2: Generate a fresh review preview.
      if (
        !reviewPreview ||
        reviewSnapshot !== currentSnapshot
      ) {
        const result = await api.createPost({
          title,
          content,
          type: 'Question',
          courseCode,
          tags,
          moderationPreview: true,
        });

        if (!result.moderation) {
          throw new Error(
            'Unable to retrieve the content review result.',
          );
        }

        setReviewPreview(result.moderation);
        setReviewSnapshot(currentSnapshot);

        return;
      }

      // STEP 3: Confirm and submit.
      const result = await api.createPost({
        title,
        content,
        type: 'Question',
        courseCode,
        tags,
        moderationConfirmation: {
          decision: reviewPreview.decision,
          riskLevel: reviewPreview.riskLevel,
          checked: reviewPreview.checked,
        },
      });

      // STEP 4: Review result changed.
      if (result.moderationChanged && result.moderation) {
        setReviewPreview(result.moderation);
        setReviewSnapshot(currentSnapshot);

        setError(
          'The review result has been updated. Please review it and confirm again.',
        );

        return;
      }

      // STEP 5: Verify successful submission.
      if (!result.postId) {
        throw new Error(
          'Question submission could not be completed.',
        );
      }

      setReviewPreview(null);
      setReviewSnapshot(null);
      setDuplicateWarning(null);
      setDuplicateCheckKey(null);

      navigate('/feed', {
        state: {
          postSubmissionResult: result,
        },
      });
    } catch (err: any) {
      setError(err.message || 'Failed to submit question.');
    } finally {
      setSubmitting(false);
    }
  };

  const isReviewCurrent =
    reviewPreview !== null &&
    reviewSnapshot === getReviewSnapshot();

  const getDecisionLabel = (decision: string) => {
    switch (decision) {
      case 'AUTO_PUBLISH':
        return 'READY FOR PUBLICATION';
      case 'HUMAN_REVIEW':
        return 'ADDITIONAL REVIEW REQUIRED';
      case 'REJECT_RECOMMENDED':
        return 'FURTHER REVIEW REQUIRED';
      default:
        return 'REVIEW COMPLETED';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <Navbar />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-5">

        <Link
          to="/feed"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Feed
        </Link>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">

          <div className="p-6 md:p-8 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-blue-600" />
              </div>

              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  Ask a Question
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Get help from fellow DIU students and seniors.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6">

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Question title */}
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Your Question *
              </label>

              <input
                type="text"
                required
                maxLength={200}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="What would you like to know?"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 text-sm text-slate-800 outline-none transition-all"
              />

              <p className="text-right text-[11px] text-slate-400 mt-1">
                {question.length}/200
              </p>
            </div>

            {/* Details */}
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Additional Details
              </label>

              <textarea
                rows={7}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Explain your problem, what you have tried, or include relevant code..."
                className="w-full p-4 rounded-xl border border-slate-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 text-sm text-slate-800 outline-none resize-y leading-relaxed"
              />

              <p className="text-[11px] text-slate-400 mt-1">
                Include enough context so other students can understand your problem.
              </p>
            </div>

            {/* Course */}
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Related Course
              </label>

              <select
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 outline-none focus:border-blue-600"
              >
                <option value="">General Question / No Course</option>
                <option value="SE-322">SE-322 - Web Application Lab</option>
                <option value="SE-213">SE-213 - OOP</option>
                <option value="CSE-311">CSE-311 - DBMS</option>
                <option value="MAT-111">MAT-111 - Calculus</option>
              </select>

              <p className="text-[11px] text-slate-400 mt-1">
                Select a course if your question is course-related.
              </p>
            </div>

            {/* Tags */}
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                Topics / Tags
              </label>

              <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl border border-slate-200 bg-white">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold"
                  >
                    #{tag}

                    <button
                      type="button"
                      aria-label={`Remove ${tag}`}
                      onClick={() => handleRemoveTag(tag)}
                      className="text-blue-400 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}

                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleAddTag}
                  placeholder="Add a tag and press Enter..."
                  className="text-sm text-slate-700 outline-none flex-1 min-w-[150px] py-1"
                />
              </div>
            </div>

            {/* Duplicate warning */}
            {duplicateWarning?.isDuplicate && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />

                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-amber-900">
                      Potential Duplicate Question
                    </h3>

                    <p className="text-xs text-amber-800 mt-1">
                      Similar content already exists. Check the original questions before continuing.
                    </p>

                    <div className="mt-3 space-y-2">
                      {duplicateWarning.duplicatePosts?.map(
                        (post: any) => (
                          <div
                            key={post.id}
                            className="bg-white border border-amber-100 rounded-lg p-3"
                          >
                            <p className="text-xs font-bold text-slate-800">
                              {post.title}
                            </p>

                            <p className="text-[11px] text-slate-500 mt-1">
                              By {post.author?.name || 'Student'}
                              {' · '}
                              {post.similarity}% similarity
                            </p>

                            <Link
                              to={post.url || `/post/${post.id}`}
                              className="inline-block mt-2 text-xs font-bold text-blue-600 hover:underline"
                            >
                              View Original Question
                            </Link>
                          </div>
                        ),
                      )}
                    </div>

                    <p className="text-xs text-amber-800 mt-3">
                      If this is a genuinely different question, submit again to continue.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Content review preview */}
            {reviewPreview && (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-blue-700" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-slate-900">
                      Content Review Result
                    </h3>

                    <p className="mt-1 text-xs text-slate-600">
                      Your question has completed its initial content review.
                    </p>

                    <div className="mt-4 rounded-xl bg-white border border-blue-100 p-4">
                      <span className={`text-xs font-bold ${
                        reviewPreview.decision === 'AUTO_PUBLISH'
                          ? 'text-green-700'
                          : reviewPreview.decision === 'HUMAN_REVIEW'
                            ? 'text-amber-700'
                            : 'text-orange-700'
                      }`}>
                        {getDecisionLabel(reviewPreview.decision)}
                      </span>

                      <p className="mt-2 text-xs text-slate-600">
                        Risk level: {reviewPreview.riskLevel}
                      </p>

                      {reviewPreview.reasons?.length > 0 && (
                        <div className="mt-3 space-y-1">
                          {reviewPreview.reasons.map((reason, index) => (
                            <p
                              key={index}
                              className="text-xs text-slate-600"
                            >
                              • {reason}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>

                    {!isReviewCurrent && (
                      <p className="mt-3 text-xs font-semibold text-amber-700">
                        Your question has changed. A new content review is required.
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setReviewPreview(null);
                        setReviewSnapshot(null);
                        setError(null);
                      }}
                      className="mt-3 text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      Cancel confirmation
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md shadow-blue-500/20 text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing...
                </>
              ) : reviewPreview && isReviewCurrent ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm & Post Question
                </>
              ) : reviewPreview ? (
                <>
                  <FileText className="w-4 h-4" />
                  Review Updated Question
                </>
              ) : duplicateWarning?.isDuplicate ? (
                <>
                  <Send className="w-4 h-4" />
                  Continue to Content Review
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Review & Continue
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-slate-400">
              Your question will follow the platform's existing content review process.
            </p>

          </form>
        </div>
      </main>
    </div>
  );
};
