import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Navbar } from "../components/layout/Navbar";
import { createSCIFingerprints } from "../utils/sciFingerprint";
import { api } from "../services/api";
import {
  BookOpen,
  FolderDown,
  HelpCircle,
  Code,
  Link2,
  Image,
  X,
  Bold,
  Italic,
  Strikethrough,
  Code2,
  List,
  ListOrdered,
  Link as LinkIcon,
  Paperclip,
  Upload,
  FileText,
  Trash2,
} from "lucide-react";

const MAX_FILES = 10;

const ALLOWED_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "jpg",
  "jpeg",
  "png",
  "webp",
];

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const PostComposerPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [type, setType] = useState(searchParams.get("type") || "Knowledge");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [department, setDepartment] = useState("Software Engineering");
  const [courseCode, setCourseCode] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<any>(null);
  const [duplicateCheckKey, setDuplicateCheckKey] = useState<string | null>(
    null,
  );

  type ContentReview = {
    decision: string;
    riskLevel: string;
    confidence: number;
    reasons: string[];
    checked: boolean;
  };

  const [reviewPreview, setReviewPreview] = useState<ContentReview | null>(
    null,
  );

  const [reviewSnapshot, setReviewSnapshot] = useState<string | null>(null);

  const getReviewSnapshot = () =>
    JSON.stringify({
      title: title.trim(),
      content: content.trim(),
      type,
      courseCode,
      tags,
      files: files.map((file) => ({
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
      })),
    });

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && tagInput.trim()) {
      e.preventDefault();

      if (!tags.includes(tagInput.trim())) {
        setTags([...tags, tagInput.trim()]);
      }

      setTagInput("");
    }
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);

    if (!selectedFiles.length) return;

    const invalidFiles = selectedFiles.filter((file) => {
      const extension = file.name.split(".").pop()?.toLowerCase();
      return !extension || !ALLOWED_EXTENSIONS.includes(extension);
    });

    if (invalidFiles.length) {
      setError(
        `Unsupported file format: ${invalidFiles.map((f) => f.name).join(", ")}`,
      );
      e.target.value = "";
      return;
    }

    if (files.length + selectedFiles.length > MAX_FILES) {
      setError(`You can upload a maximum of ${MAX_FILES} files.`);
      e.target.value = "";
      return;
    }

    setError(null);
    setFiles((previous) => [...previous, ...selectedFiles]);

    // Allow selecting the same file again after removing it.
    e.target.value = "";
  };

  const handleRemoveFile = (index: number) => {
    setFiles((previous) => previous.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim() || !content.trim()) {
      setError("Please provide title and content for your post.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      // STEP 1: Existing SCI duplicate detection.
      const fingerprints = await createSCIFingerprints(
        title.trim(),
        content.trim(),
        files,
      );

      const currentCheckKey = JSON.stringify(fingerprints);

      const alreadyConfirmed =
        duplicateWarning?.isDuplicate && duplicateCheckKey === currentCheckKey;

      if (!alreadyConfirmed) {
        const duplicateResult = await api.checkDuplicateContent(
          fingerprints,
          undefined,
          title.trim(),
          content.trim(),
          files,
        );

        if (duplicateResult.isDuplicate) {
          setDuplicateWarning(duplicateResult);
          setDuplicateCheckKey(currentCheckKey);
          return;
        }

        setDuplicateWarning(null);
        setDuplicateCheckKey(null);
      }

      const currentSnapshot = getReviewSnapshot();

      // STEP 2: Generate a fresh review preview.
      if (!reviewPreview || reviewSnapshot !== currentSnapshot) {
        const result = await api.createPost({
          title: title.trim(),
          content: content.trim(),
          type,
          courseCode,
          tags,
          files,
          moderationPreview: true,
        });

        if (!result.moderation) {
          throw new Error("Unable to retrieve the content review result.");
        }

        setReviewPreview(result.moderation);
        setReviewSnapshot(currentSnapshot);

        return;
      }

      // STEP 3: Confirm and submit.
      const result = await api.createPost({
        title: title.trim(),
        content: content.trim(),
        type,
        courseCode,
        tags,
        files,
        moderationConfirmation: {
          decision: reviewPreview.decision,
          riskLevel: reviewPreview.riskLevel,
          checked: reviewPreview.checked,
        },
      });

      // STEP 4: The review result changed.
      if (result.moderationChanged && result.moderation) {
        setReviewPreview(result.moderation);
        setReviewSnapshot(currentSnapshot);
        setError(
          "The review result has been updated. Please review it and confirm again.",
        );
        return;
      }

      // STEP 5: Successful submission.
      if (!result.postId) {
        throw new Error("Post submission could not be completed.");
      }

      setReviewPreview(null);
      setReviewSnapshot(null);

      navigate("/feed", {
        state: {
          postSubmissionResult: result,
        },
      });
    } catch (err: any) {
      setError(err.message || "Failed to submit post.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xl overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Create a Post</h2>

            <button
              type="button"
              onClick={() => navigate("/feed")}
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6">
            {/* Contribution Type */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Contribution Type
              </label>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {[
                  { name: "Knowledge", icon: BookOpen },
                  { name: "Resource", icon: FolderDown },
                  { name: "Question", icon: HelpCircle },
                  { name: "Project", icon: Code },
                  { name: "Link", icon: Link2 },
                  { name: "Media", icon: Image },
                ].map((item) => {
                  const Icon = item.icon;
                  const selected = type === item.name;

                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setType(item.name)}
                      className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all text-xs font-semibold ${
                        selected
                          ? "border-2 border-blue-600 bg-blue-50/70 text-blue-700"
                          : "border-slate-200 hover:border-slate-300 text-slate-600"
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 mb-1 ${selected ? "text-blue-600" : "text-slate-400"}`}
                      />
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>

             {/* Topic */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Topic
              </label>

              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter your post title..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <p className="text-xs text-slate-500 italic">
              Share your knowledge, explanation, tutorial or idea...
            </p>

            {/* Content Editor */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
              <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex items-center gap-1.5 text-slate-600 text-xs">
                <button
                  type="button"
                  className="p-1.5 rounded hover:bg-slate-200 font-bold"
                  title="Bold"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1.5 rounded hover:bg-slate-200 italic"
                  title="Italic"
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1.5 rounded hover:bg-slate-200 line-through"
                  title="Strikethrough"
                >
                  <Strikethrough className="w-3.5 h-3.5" />
                </button>
                <span className="w-px h-4 bg-slate-300 mx-1" />
                <button
                  type="button"
                  className="p-1.5 rounded hover:bg-slate-200"
                  title="Code"
                >
                  <Code2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1.5 rounded hover:bg-slate-200"
                  title="Bullet List"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1.5 rounded hover:bg-slate-200"
                  title="Numbered List"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1.5 rounded hover:bg-slate-200"
                  title="Link"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <textarea
                rows={5}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your knowledge post, insights, code explanations or tips here..."
                className="w-full p-4 text-xs text-slate-800 placeholder-slate-400 focus:outline-none resize-none leading-relaxed"
              />
            </div>

            {/* Department & Course */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Department
                </label>

                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  <option value="Software Engineering">
                    Software Engineering
                  </option>
                  <option value="Computer Science & Engineering">
                    Computer Science & Engineering
                  </option>
                  <option value="Electrical & Electronic Engineering">
                    Electrical & Electronic Engineering
                  </option>
                </select>
              </div>
            </div>

           

            {/* Tags */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Tags
              </label>

              <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-white">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="text-blue-500 hover:text-blue-800"
                    >
                      ×
                    </button>
                  </span>
                ))}

                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleAddTag}
                  placeholder="Type tag & press Enter..."
                  className="text-xs outline-none flex-1 min-w-[120px]"
                />
              </div>
            </div>

            {/* Multiple File Upload */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-slate-700">
                  Attach Files
                </label>
                <span className="text-xs text-slate-400">
                  {files.length}/{MAX_FILES} files
                </span>
              </div>

              <label
                className={`flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-2xl cursor-pointer transition-colors ${
                  files.length >= MAX_FILES
                    ? "border-slate-200 bg-slate-100 cursor-not-allowed"
                    : "border-blue-200 bg-blue-50/40 hover:bg-blue-50 hover:border-blue-400"
                }`}
              >
                <Upload className="w-8 h-8 text-blue-500 mb-3" />

                <span className="text-sm font-bold text-slate-700">
                  Click to select files
                </span>

                <span className="text-xs text-slate-500 mt-1">
                  PDF, DOC, DOCX, PPT, PPTX, JPG, PNG, WEBP
                </span>

                <span className="text-xs text-slate-400 mt-1">
                  Select multiple files (maximum 10)
                </span>

                <input
                  type="file"
                  multiple
                  disabled={files.length >= MAX_FILES || submitting}
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {/* Selected File List */}
              {files.length > 0 && (
                <div className="mt-4 space-y-2">
                  <h4 className="text-xs font-bold text-slate-600">
                    Selected Files
                  </h4>

                  {files.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white"
                    >
                      <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-blue-600" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-slate-400">
                          {formatFileSize(file.size)}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleRemoveFile(index)}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-50"
                        title="Remove file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Content Review Preview */}
            {reviewPreview && (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-blue-700" />
                  </div>

                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-900">
                      Content Review Result
                    </h3>

                    <p className="mt-1 text-xs text-slate-600">
                      Your contribution has completed its initial content
                      review.
                    </p>

                    <div className="mt-4 rounded-xl bg-white border border-blue-100 p-4">
                      {reviewPreview.decision === "AUTO_PUBLISH" ? (
                        <>
                          <span className="text-xs font-bold text-green-700">
                            READY FOR PUBLICATION
                          </span>
                          <p className="mt-1 text-xs text-slate-600">
                            Your post has passed the initial review and is ready
                            for submission.
                          </p>
                        </>
                      ) : reviewPreview.decision === "HUMAN_REVIEW" ? (
                        <>
                          <span className="text-xs font-bold text-amber-700">
                            ADDITIONAL REVIEW REQUIRED
                          </span>
                          <p className="mt-1 text-xs text-slate-600">
                            Your post will be submitted for further review by a
                            moderator.
                          </p>
                        </>
                      ) : (
                        <>
                          <span className="text-xs font-bold text-orange-700">
                            FURTHER REVIEW REQUIRED
                          </span>
                          <p className="mt-1 text-xs text-slate-600">
                            Your post requires additional moderator assessment
                            before a final decision.
                          </p>
                        </>
                      )}
                    </div>

                    {reviewSnapshot !== getReviewSnapshot() && (
                      <p className="mt-3 text-xs font-semibold text-amber-700">
                        Your post has changed since the previous review. A new
                        review will be required.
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

            {/* SCI Duplicate Warning */}

            {/* SCI Duplicate Warning */}
            {duplicateWarning?.isDuplicate && (
              <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="text-2xl">⚠️</div>

                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-amber-900">
                      Potential Duplicate Content Detected
                    </h3>

                    <p className="mt-1 text-xs text-amber-800">
                      SCI found {duplicateWarning.duplicateCount} existing
                      matching post(s). Review the results before publishing.
                    </p>

                    <div className="mt-3 space-y-2">
                      {duplicateWarning.duplicatePosts.map((post: any) => {
                        const isExact = post.matchType === "EXACT";
                        const similarity = Number(post.similarity ?? 0);

                        return (
                          <div
                            key={post.id}
                            className="rounded-xl border border-amber-200 bg-white p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-800">
                                {post.title || "Untitled post"}
                              </p>

                              <span
                                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                  isExact
                                    ? "bg-red-100 text-red-700"
                                    : "bg-orange-100 text-orange-700"
                                }`}
                              >
                                {isExact ? "EXACT MATCH" : "SIMILAR MATCH"}
                              </span>
                            </div>

                            <p className="mt-1 text-xs text-slate-500">
                              By {post.author?.name || "Unknown author"}
                              {" · "}
                              Post #{post.id}
                            </p>

                            <a
                              href={post.url || `/post/${post.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                            >
                              View Original Post
                              <span>↗</span>
                            </a>

                            <div className="mt-3">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-600">
                                  Similarity
                                </span>

                                <span className="font-bold text-slate-800">
                                  {similarity}%
                                </span>
                              </div>

                              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    isExact ? "bg-red-500" : "bg-orange-500"
                                  }`}
                                  style={{
                                    width: `${Math.min(100, Math.max(0, similarity))}%`,
                                  }}
                                />
                              </div>
                            </div>

                            <div className="mt-2 flex flex-wrap gap-1">
                              {(post.matchedTypes || []).map(
                                (matchedType: string) => (
                                  <span
                                    key={matchedType}
                                    className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800"
                                  >
                                    {matchedType === "TEXT"
                                      ? "Matching Text"
                                      : "Matching File"}
                                  </span>
                                ),
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <p className="mt-3 text-xs font-medium text-amber-900">
                      If this is your own original work or an intentional
                      reference, you can still continue publishing.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Actions */}npm run dev
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => navigate("/feed")}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="px-7 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md disabled:opacity-50"
              >
                {submitting
                  ? "Processing..."
                  : reviewPreview && reviewSnapshot === getReviewSnapshot()
                    ? "Confirm Submission"
                    : reviewPreview
                      ? "Review Updated Content"
                      : duplicateWarning?.isDuplicate
                        ? "Continue to Content Review"
                        : "Review & Continue"}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
