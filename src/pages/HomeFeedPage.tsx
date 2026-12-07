
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Sidebar } from '../components/layout/Sidebar';
import { CreatePostPrompt } from '../components/feed/CreatePostPrompt';
import { PostCard } from '../components/feed/PostCard';
import { Post } from '../types';
import { api } from '../services/api';
import {
  Loader2,
  CheckCircle2,
  Clock3,
  AlertCircle,
  X,
  FileCheck2,
  Sparkles
} from 'lucide-react';

type SubmissionResult = {
  postId: number;
  status: string;
  message?: string;
  moderation?: {
    decision: string;
    riskLevel?: string;
    confidence?: number;
    reasons?: string[];
    checked?: boolean;
  };
};

export const HomeFeedPage: React.FC = () => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const location = useLocation();
  const navigate = useNavigate();

  const submissionResult = location.state?.postSubmissionResult as
    SubmissionResult | undefined;

  const [showResult, setShowResult] = useState(
    Boolean(submissionResult)
  );

  const fetchPosts = async () => {
    try {
      const data = await api.getPosts();
      setPosts(data);
    } catch (err) {
      console.error('Failed to load posts', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  useEffect(() => {
    if (submissionResult) {
      setShowResult(true);
    }
  }, [submissionResult]);

  const closeResult = () => {
    setShowResult(false);

    navigate('/feed', {
      replace: true,
      state: null
    });
  };

  const isPublished = submissionResult?.status === 'PUBLISHED';

  const isRejectionRecommended =
    submissionResult?.moderation?.decision === 'REJECT_RECOMMENDED';

  const needsAdditionalReview =
    submissionResult?.moderation?.decision === 'HUMAN_REVIEW';

  const resultTitle = isPublished
    ? 'Post Published Successfully!'
    : isRejectionRecommended
      ? 'Post Referred for Rejection'
      : needsAdditionalReview
        ? 'Your Post Needs Additional Review'
        : 'Your Post Is Under Review';

  const resultMessage = isPublished
    ? 'Your post passed our review process and is now visible to the community. Thank you for sharing!'
    : isRejectionRecommended
      ? 'Our moderation system has recommended rejection due to potentially harmful content. A moderator will make the final decision.'
      : needsAdditionalReview
        ? 'Your post requires additional review before it can be published. You will receive a notification once a decision has been made.'
        : 'Your post has been submitted successfully and is awaiting review. We will notify you once it has been reviewed.';

  const reasons = submissionResult?.moderation?.reasons || [];

  const decisionLabel = isPublished
    ? 'Approved for publishing'
    : isRejectionRecommended
      ? 'Rejection recommended - awaiting moderator decision'
      : needsAdditionalReview
        ? 'Additional review required'
        : 'Awaiting review';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <Navbar />

      {/* Animated submission result modal */}
      {showResult && submissionResult && (
        <div
  className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-slate-950/60 backdrop-blur-sm px-3 py-4 sm:px-6 sm:py-6"
          style={{ animation: 'reviewBackdropIn 250ms ease-out' }}
          onClick={closeResult}
        >
          <style>{`
            @keyframes reviewBackdropIn {
              from { opacity: 0; }
              to { opacity: 1; }
            }

            @keyframes reviewModalIn {
              0% {
                opacity: 0;
                transform: translateY(28px) scale(0.94);
              }
              70% {
                transform: translateY(-3px) scale(1.01);
              }
              100% {
                opacity: 1;
                transform: translateY(0) scale(1);
              }
            }

            @keyframes reviewIconIn {
              0% {
                opacity: 0;
                transform: scale(0.4) rotate(-18deg);
              }
              70% {
                transform: scale(1.12) rotate(5deg);
              }
              100% {
                opacity: 1;
                transform: scale(1) rotate(0);
              }
            }

            @keyframes reviewContentIn {
              from {
                opacity: 0;
                transform: translateY(12px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }
          `}</style>

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submission-result-title"
            className="relative my-auto max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl bg-white shadow-2xl"
            style={{ animation: 'reviewModalIn 450ms cubic-bezier(.16,1,.3,1)' }}
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className={`h-2 w-full ${
                isPublished
                  ? 'bg-gradient-to-r from-emerald-400 via-green-500 to-teal-400'
                  : needsAdditionalReview
                    ? 'bg-gradient-to-r from-orange-400 via-amber-500 to-yellow-400'
                    : 'bg-gradient-to-r from-blue-400 via-indigo-500 to-violet-400'
              }`}
            />

            <button
              type="button"
              onClick={closeResult}
              aria-label="Close result"
              className="sticky top-3 z-20 ml-auto -mb-9 mr-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 shadow-sm transition-all duration-200 hover:rotate-90 hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="p-6 sm:p-8">
              <div className="flex flex-col items-center text-center">
                <div
                  className={`mb-4 flex h-20 w-20 items-center justify-center rounded-3xl shadow-lg ${
                    isPublished
                      ? 'bg-emerald-50 text-emerald-600 shadow-emerald-100'
                      : needsAdditionalReview
                        ? 'bg-orange-50 text-orange-600 shadow-orange-100'
                        : 'bg-blue-50 text-blue-600 shadow-blue-100'
                  }`}
                  style={{ animation: 'reviewIconIn 600ms 100ms both' }}
                >
                  {isPublished ? (
                    <CheckCircle2 className="h-11 w-11" />
                  ) : needsAdditionalReview ? (
                    <AlertCircle className="h-11 w-11" />
                  ) : (
                    <Clock3 className="h-11 w-11" />
                  )}
                </div>

                <div
                  className="mb-2 flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600"
                  style={{ animation: 'reviewContentIn 400ms 180ms both' }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Submission Update
                </div>

                <h2
                  id="submission-result-title"
                  className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
                  style={{ animation: 'reviewContentIn 400ms 230ms both' }}
                >
                  {resultTitle}
                </h2>

                <p
                  className="mt-3 max-w-lg text-sm leading-6 text-slate-500"
                  style={{ animation: 'reviewContentIn 400ms 280ms both' }}
                >
                  {resultMessage}
                </p>
              </div>

              <div
                className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2"
                style={{ animation: 'reviewContentIn 450ms 330ms both' }}
              >
                <div
                  className={`rounded-2xl border p-5 ${
                    isPublished
                      ? 'border-emerald-100 bg-emerald-50/70'
                      : isRejectionRecommended
                        ? 'border-red-100 bg-red-50/70'
                        : needsAdditionalReview
                          ? 'border-orange-100 bg-orange-50/70'
                          : 'border-blue-100 bg-blue-50/70'
                  }`}
                >
                  <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <FileCheck2 className="h-4 w-4" />
                    Post Status
                  </div>

                  <p className={`text-lg font-extrabold ${
                    isPublished
                      ? 'text-emerald-700'
                      : isRejectionRecommended
                        ? 'text-red-700'
                        : needsAdditionalReview
                          ? 'text-orange-700'
                          : 'text-blue-700'
                  }`}>
                    {isPublished
                      ? 'Published'
                      : isRejectionRecommended
                        ? 'Rejection Recommended'
                        : needsAdditionalReview
                          ? 'Additional Review'
                          : 'Under Review'}
                  </p>

                  <div className="mt-3 border-t border-black/5 pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Review Outcome
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-700">
                      {decisionLabel}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <FileCheck2 className="h-4 w-4" />
                    Review Details
                  </div>

                  {reasons.length > 0 ? (
                    <ul className="space-y-2">
                      {reasons.map((reason, index) => (
                        <li
                          key={index}
                          className="flex gap-2 text-xs leading-5 text-slate-600"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs leading-5 text-slate-500">
                      {isPublished
                        ? 'Your post is ready and visible to the community.'
                        : 'Your submission is being processed. We’ll let you know when there is an update.'}
                    </p>
                  )}
                </div>
              </div>

              <div
                className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"
                style={{ animation: 'reviewContentIn 450ms 400ms both' }}
              >
                <button
                  type="button"
                  onClick={closeResult}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-50"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={closeResult}
                  className={`rounded-xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl ${
                    isPublished
                      ? 'bg-emerald-600 shadow-emerald-200 hover:bg-emerald-700'
                      : 'bg-blue-600 shadow-blue-200 hover:bg-blue-700'
                  }`}
                >
                  Continue to Feed
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

          <div className="lg:col-span-3">
            <Sidebar />
          </div>

          <div className="lg:col-span-9 space-y-6">
            <CreatePostPrompt />

            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-sm flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <p className="text-xs text-slate-500 font-semibold">
                  Loading universe feed...
                </p>
              </div>
            ) : posts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-sm">
                <p className="text-sm font-bold text-slate-700">
                  No community posts yet.
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Be the first to share a tutorial, question or resource!
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onPostUpdated={fetchPosts}
                  />
                ))}
              </div>
            )}
          </div>

        </div>
      </main>
    </div>
  );
};
