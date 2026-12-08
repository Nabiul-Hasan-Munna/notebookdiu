import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Navbar } from "../components/layout/Navbar";
import { Course } from "../types";
import { api } from "../services/api";
import {
  BookOpen,
  FileText,
  MessageSquare,
  Users,
  ChevronRight,
  Loader2,
  GraduationCap,
} from "lucide-react";

type ResourceReview = {
  decision: string;
  riskLevel: string;
  confidence: number;
  reasons: string[];
  checked: boolean;
};

export const CoursePage: React.FC = () => {
  const { code = "SE-322" } = useParams<{ code: string }>();

  const [course, setCourse] = useState<Course | null>(null);
  const [resources, setResources] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<
    "overview" | "resources" | "discussions" | "members"
  >("overview");
  const [loading, setLoading] = useState(true);
  const [courseError, setCourseError] = useState("");
  const [enrolled, setEnrolled] = useState(false);
  const [enrollmentLoading, setEnrollmentLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [resourceTitle, setResourceTitle] = useState("");
  const [resourceContent, setResourceContent] = useState("");
  const [resourceCategory, setResourceCategory] = useState("Notes");
  const [resourceFiles, setResourceFiles] = useState<File[]>([]);
  const [uploadingResource, setUploadingResource] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [discussions, setDiscussions] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [discussionTitle, setDiscussionTitle] = useState("");
  const [discussionContent, setDiscussionContent] = useState("");
  const [postingDiscussion, setPostingDiscussion] = useState(false);
  const [discussionMessage, setDiscussionMessage] = useState("");
  const [resourceReviewPreview, setResourceReviewPreview] =
    useState<ResourceReview | null>(null);

  const [resourceReviewSnapshot, setResourceReviewSnapshot] = useState<
    string | null
  >(null);
  const [discussionLoading, setDiscussionLoading] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [expandedDiscussionId, setExpandedDiscussionId] = useState<
    number | null
  >(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<number, any[]>>(
    {},
  );
  const [commentInputs, setCommentInputs] = useState<Record<number, string>>(
    {},
  );
  const [replyingTo, setReplyingTo] = useState<{
    postId: number;
    commentId: number;
  } | null>(null);
  const [commentLoading, setCommentLoading] = useState<number | null>(null);

  const loadCourse = async () => {
    setLoading(true);
    setCourseError("");

    try {
      const data = await api.getCourseByCode(code);

      setCourse(data.course);
      setResources(data.resources || []);
      setEnrolled(Boolean(data.enrolled));
    } catch (err: any) {
      console.error("Failed to load course", err);
      setCourse(null);
      setResources([]);
      setEnrolled(false);
      setCourseError(err.message || "Failed to load course.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourse();
  }, [code]);

  const handleEnrollment = async () => {
    if (!course || enrollmentLoading) return;

    setEnrollmentLoading(true);
    setMessage("");

    try {
      if (enrolled) {
        await api.unenrollFromCourse(course.id);
        setMessage("You have successfully unenrolled from this course.");
      } else {
        await api.enrollInCourse(course.id);
        setMessage("You have successfully enrolled in this course.");
      }

      await loadCourse();
    } catch (err: any) {
      setMessage(err.message || "Something went wrong.");
    } finally {
      setEnrollmentLoading(false);
    }
  };

  const getResourceReviewSnapshot = () =>
    JSON.stringify({
      title: resourceTitle.trim(),
      content: resourceContent.trim(),
      type: "Resource",
      courseCode: course?.code || code,
      tags: [resourceCategory],
      files: resourceFiles.map((file) => ({
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
      })),
    });

  const handleResourceUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!course || !enrolled || uploadingResource) return;

    if (!resourceTitle.trim() || !resourceContent.trim()) {
      setUploadMessage("Please enter a title and description.");
      return;
    }

    if (resourceFiles.length === 0) {
      setUploadMessage("Please select at least one file.");
      return;
    }

    setUploadingResource(true);
    setUploadMessage("");

    try {
      const currentSnapshot = getResourceReviewSnapshot();

      // STEP 1: Generate a fresh content review preview.
      if (
        !resourceReviewPreview ||
        resourceReviewSnapshot !== currentSnapshot
      ) {
        const result = await api.createPost({
          title: resourceTitle.trim(),
          content: resourceContent.trim(),
          type: "Resource",
          courseCode: course.code,
          tags: [resourceCategory],
          files: resourceFiles,
          moderationPreview: true,
        });

        if (!result.moderation) {
          throw new Error("Unable to retrieve the content review result.");
        }

        setResourceReviewPreview(result.moderation);
        setResourceReviewSnapshot(currentSnapshot);

        setUploadMessage(
          "Content review completed. Please review the result and confirm.",
        );

        return;
      }

      // STEP 2: Confirm and upload.
      const result = await api.createPost({
        title: resourceTitle.trim(),
        content: resourceContent.trim(),
        type: "Resource",
        courseCode: course.code,
        tags: [resourceCategory],
        files: resourceFiles,
        moderationConfirmation: {
          decision: resourceReviewPreview.decision,
          riskLevel: resourceReviewPreview.riskLevel,
          checked: resourceReviewPreview.checked,
        },
      });

      // STEP 3: Review result changed.
      if (result.moderationChanged && result.moderation) {
        setResourceReviewPreview(result.moderation);
        setResourceReviewSnapshot(currentSnapshot);

        setUploadMessage(
          "The review result has been updated. Please review and confirm again.",
        );

        return;
      }

      // STEP 4: Verify successful submission.
      if (!result.postId) {
        throw new Error("Resource submission could not be completed.");
      }

      // STEP 5: Reset and refresh.
      setResourceReviewPreview(null);
      setResourceReviewSnapshot(null);

      setResourceTitle("");
      setResourceContent("");
      setResourceCategory("Notes");
      setResourceFiles([]);

      setUploadMessage("Resource uploaded successfully!");

      await loadCourse();
      setActiveTab("resources");
    } catch (err: any) {
      setUploadMessage(err.message || "Resource upload failed.");
    } finally {
      setUploadingResource(false);
    }
  };

  const loadDiscussions = async () => {
    setDiscussionLoading(true);
    try {
      const data = await api.getCourseDiscussions(code);
      setDiscussions(data);
    } catch (err: any) {
      setDiscussionMessage(err.message || "Failed to load discussions.");
    } finally {
      setDiscussionLoading(false);
    }
  };

  const loadMembers = async () => {
    setMembersLoading(true);
    try {
      const data = await api.getCourseMembers(code);
      setMembers(data);
    } catch (err: any) {
      setDiscussionMessage(err.message || "Failed to load course members.");
    } finally {
      setMembersLoading(false);
    }
  };

  const handleCreateDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();

    if (
      !discussionTitle.trim() ||
      !discussionContent.trim() ||
      postingDiscussion
    ) {
      return;
    }

    setPostingDiscussion(true);
    setDiscussionMessage("");

    try {
      await api.createPost({
        title: discussionTitle.trim(),
        content: discussionContent.trim(),
        type: "Discussion",
        courseCode: code,
      });

      setDiscussionTitle("");
      setDiscussionContent("");
      setDiscussionMessage("Discussion published successfully.");
      await loadDiscussions();
    } catch (err: any) {
      setDiscussionMessage(err.message || "Failed to publish discussion.");
    } finally {
      setPostingDiscussion(false);
    }
  };

  const loadPostComments = async (postId: number) => {
    try {
      const data = await api.getComments(postId);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: data,
      }));
    } catch (err: any) {
      setDiscussionMessage(err.message || "Failed to load comments.");
    }
  };

  const toggleDiscussionComments = async (postId: number) => {
    if (expandedDiscussionId === postId) {
      setExpandedDiscussionId(null);
      setReplyingTo(null);
      return;
    }

    setExpandedDiscussionId(postId);
    setReplyingTo(null);
    await loadPostComments(postId);
  };

  const handleAddComment = async (postId: number) => {
    const content = commentInputs[postId]?.trim();

    if (!content || commentLoading === postId) return;

    setCommentLoading(postId);

    try {
      const parentId =
        replyingTo?.postId === postId ? replyingTo.commentId : undefined;

      await api.addComment(postId, content, parentId);

      setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
      setReplyingTo(null);
      await loadPostComments(postId);
      await loadDiscussions();
    } catch (err: any) {
      setDiscussionMessage(err.message || "Failed to add comment.");
    } finally {
      setCommentLoading(null);
    }
  };

  useEffect(() => {
    if (!enrolled) return;

    if (activeTab === "discussions") {
      loadDiscussions();
    }

    if (activeTab === "members") {
      loadMembers();
    }
  }, [activeTab, enrolled, code]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <nav className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <Link to="/feed" className="hover:text-blue-600">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to="/courses" className="hover:text-blue-600">
            Courses
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-slate-900 font-bold">{code}</span>
        </nav>

        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-sm flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <p className="text-xs text-slate-500 font-semibold">
              Loading course details...
            </p>
          </div>
        ) : courseError || !course ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Unable to load course
            </h2>

            <p className="text-sm text-slate-500 mt-2">
              {courseError || "Course not found."}
            </p>

            <Link
              to="/courses"
              className="inline-block mt-5 px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold"
            >
              Back to Courses
            </Link>
          </div>
        ) : (
          <>
            <div className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 text-xs font-bold mb-2">
                  COURSE CODE: {course.code}
                </div>
                <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                  {course.name}
                </h1>
                <p className="text-xs md:text-sm text-slate-500 mt-1">
                  Department:{" "}
                  <span className="font-semibold text-slate-700">
                    {course.department_name || "Not specified"}
                  </span>{" "}
                  • Semester:{" "}
                  <span className="font-semibold text-slate-700">
                    {course.semester || "Not specified"}
                  </span>
                </p>
              </div>

              <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 p-1 flex items-center justify-center text-white shadow-lg shrink-0">
                <div className="w-full h-full bg-slate-900/20 rounded-[14px] flex items-center justify-center text-2xl font-mono font-bold">
                  &lt;/&gt;
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {enrolled ? "You are enrolled" : "Join this course"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {enrolled
                      ? "You can access this course through My Courses."
                      : "Enroll to become a member of this course."}
                  </p>
                </div>
              </div>

              <button
                onClick={handleEnrollment}
                disabled={enrollmentLoading}
                className={`px-6 py-3 rounded-xl text-xs font-bold transition-colors disabled:opacity-60 ${
                  enrolled
                    ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                    : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                {enrollmentLoading
                  ? "Please wait..."
                  : enrolled
                    ? "Unenroll from Course"
                    : "Enroll in Course"}
              </button>
            </div>

            {message && (
              <p className="text-sm text-slate-600 px-1">{message}</p>
            )}

            <div className="border-b border-slate-200 flex items-center gap-8 text-xs font-bold text-slate-500 overflow-x-auto">
              {(
                [
                  ["overview", BookOpen, "Overview"],
                  ["resources", FileText, `Resources (${resources.length})`],
                  ["discussions", MessageSquare, "Discussions"],
                  ["members", Users, "Members"],
                ] as const
              ).map(([tab, Icon, label]) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`pb-3 flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    activeTab === tab
                      ? "text-blue-600 border-b-2 border-blue-600"
                      : "hover:text-slate-800"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-6">
                {activeTab === "overview" && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <h3 className="font-bold text-sm text-slate-900">
                      Course Description
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {course.description ||
                        "No course description has been added yet."}
                    </p>
                  </div>
                )}

                {activeTab === "resources" && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Course Materials
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Share notes, slides, assignments and study resources.
                      </p>
                    </div>

                    {enrolled && (
                      <form
                        onSubmit={handleResourceUpload}
                        className="border border-slate-200 rounded-xl p-4 space-y-3"
                      >
                        <h4 className="font-bold text-sm text-slate-800">
                          Upload Learning Material
                        </h4>

                        <input
                          type="text"
                          placeholder="Material title"
                          value={resourceTitle}
                          onChange={(e) => setResourceTitle(e.target.value)}
                          className="w-full border rounded-lg p-3 text-sm"
                          required
                        />

                        <textarea
                          placeholder="Describe this material..."
                          value={resourceContent}
                          onChange={(e) => setResourceContent(e.target.value)}
                          className="w-full border rounded-lg p-3 text-sm"
                          rows={3}
                          required
                        />

                        <select
                          value={resourceCategory}
                          onChange={(e) => setResourceCategory(e.target.value)}
                          className="w-full border rounded-lg p-3 text-sm"
                        >
                          <option value="Notes">Notes</option>
                          <option value="Slides">Slides</option>
                          <option value="Assignments">Assignments</option>
                          <option value="Books">Books</option>
                          <option value="Others">Others</option>
                        </select>

                        <input
                          type="file"
                          multiple
                          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm"
                          onChange={(e) =>
                            setResourceFiles(Array.from(e.target.files || []))
                          }
                          className="w-full text-xs"
                        />

                        {resourceFiles.length > 0 && (
                          <p className="text-xs text-slate-500">
                            {resourceFiles.length} file(s) selected
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={uploadingResource}
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-3 text-xs font-bold disabled:opacity-50"
                        >
                          {uploadingResource
                            ? "Processing..."
                            : resourceReviewPreview &&
                                resourceReviewSnapshot ===
                                  getResourceReviewSnapshot()
                              ? "Confirm & Upload"
                              : resourceReviewPreview
                                ? "Review Updated Material"
                                : "Review & Continue"}
                        </button>

                        {uploadMessage && (
                          <p className="text-xs text-slate-600">
                            {uploadMessage}
                          </p>
                        )}
                      </form>
                    )}

                    {resourceReviewPreview && (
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
                              Your learning material has completed its initial
                              content review.
                            </p>

                            <div className="mt-4 rounded-xl bg-white border border-blue-100 p-4">
                              {resourceReviewPreview.decision ===
                              "AUTO_PUBLISH" ? (
                                <>
                                  <span className="text-xs font-bold text-green-700">
                                    READY FOR PUBLICATION
                                  </span>

                                  <p className="mt-1 text-xs text-slate-600">
                                    Your resource has passed the initial review.
                                  </p>
                                </>
                              ) : resourceReviewPreview.decision ===
                                "HUMAN_REVIEW" ? (
                                <>
                                  <span className="text-xs font-bold text-amber-700">
                                    ADDITIONAL REVIEW REQUIRED
                                  </span>

                                  <p className="mt-1 text-xs text-slate-600">
                                    Your resource will require further moderator
                                    review.
                                  </p>
                                </>
                              ) : (
                                <>
                                  <span className="text-xs font-bold text-orange-700">
                                    FURTHER REVIEW REQUIRED
                                  </span>

                                  <p className="mt-1 text-xs text-slate-600">
                                    Your resource requires additional
                                    assessment.
                                  </p>
                                </>
                              )}

                              <div className="mt-3 text-xs text-slate-600 space-y-1">
                                <p>
                                  Risk level: {resourceReviewPreview.riskLevel}
                                </p>

                                {resourceReviewPreview.reasons?.map(
                                  (reason, index) => (
                                    <p key={index}>• {reason}</p>
                                  ),
                                )}
                              </div>
                            </div>

                            {resourceReviewSnapshot !==
                              getResourceReviewSnapshot() && (
                              <p className="mt-3 text-xs font-semibold text-amber-700">
                                Your resource has changed since the previous
                                review. A new review is required.
                              </p>
                            )}

                            <button
                              type="button"
                              disabled={uploadingResource}
                              onClick={() => {
                                setResourceReviewPreview(null);
                                setResourceReviewSnapshot(null);
                                setUploadMessage("");
                              }}
                              className="mt-3 text-xs font-semibold text-slate-600 hover:text-slate-900"
                            >
                              Cancel confirmation
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {!enrolled && (
                      <p className="text-xs text-slate-500">
                        Enroll in this course to upload learning materials.
                      </p>
                    )}

                    <div className="space-y-3">
                      <h4 className="font-bold text-sm text-slate-800">
                        Shared Materials ({resources.length})
                      </h4>

                      {resources.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No materials have been shared yet.
                        </p>
                      ) : (
                        resources.map((item) => (
                          <Link
                            key={item.id}
                            to={`/post/${item.id}`}
                            className="block p-4 rounded-xl border border-slate-100 hover:bg-slate-50"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <h4 className="text-sm font-bold text-slate-800">
                                  {item.title}
                                </h4>

                                <p className="text-xs text-slate-500 mt-1">
                                  {item.author} ·{" "}
                                  {new Date(
                                    item.createdAt,
                                  ).toLocaleDateString()}
                                </p>

                                <p className="text-xs text-blue-600 mt-2">
                                  {item.attachments?.length || 0} attachment(s)
                                </p>
                              </div>

                              <span className="text-xs font-semibold text-blue-600">
                                Open →
                              </span>
                            </div>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "discussions" && (
                  <div className="space-y-5">
                    {enrolled && (
                      <form
                        onSubmit={handleCreateDiscussion}
                        className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
                      >
                        <h3 className="font-bold text-sm text-slate-900">
                          Start a Course Discussion
                        </h3>

                        <input
                          type="text"
                          value={discussionTitle}
                          onChange={(e) => setDiscussionTitle(e.target.value)}
                          placeholder="Discussion title"
                          className="w-full border border-slate-200 rounded-lg p-3 text-sm"
                          required
                        />

                        <textarea
                          value={discussionContent}
                          onChange={(e) => setDiscussionContent(e.target.value)}
                          placeholder="Share your question, idea or topic..."
                          rows={4}
                          className="w-full border border-slate-200 rounded-lg p-3 text-sm"
                          required
                        />

                        <button
                          type="submit"
                          disabled={postingDiscussion}
                          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-xs font-bold disabled:opacity-50"
                        >
                          {postingDiscussion
                            ? "Publishing..."
                            : "Publish Discussion"}
                        </button>

                        {discussionMessage && (
                          <p className="text-xs text-slate-600">
                            {discussionMessage}
                          </p>
                        )}
                      </form>
                    )}

                    {!enrolled && (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6">
                        <p className="text-sm text-slate-600">
                          Enroll in this course to participate in discussions.
                        </p>
                      </div>
                    )}

                    {discussionLoading ? (
                      <div className="bg-white rounded-2xl border p-6 text-center text-sm text-slate-500">
                        Loading discussions...
                      </div>
                    ) : discussions.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6">
                        <p className="text-sm text-slate-500">
                          No discussions have been started yet.
                        </p>
                      </div>
                    ) : (
                      discussions.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
                        >
                          <div>
                            <h3 className="font-bold text-base text-slate-900">
                              {item.title}
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              {item.author_name || "Student"}
                              {item.author_department
                                ? ` · ${item.author_department}`
                                : ""}
                              {" · "}
                              {item.created_at
                                ? new Date(item.created_at).toLocaleDateString()
                                : ""}
                            </p>
                          </div>

                          <p className="text-sm text-slate-700 whitespace-pre-wrap">
                            {item.content}
                          </p>

                          <button
                            type="button"
                            onClick={() => toggleDiscussionComments(item.id)}
                            className="text-xs font-bold text-blue-600 hover:text-blue-800"
                          >
                            <MessageSquare className="w-4 h-4 inline mr-1" />
                            {item.comments_count || 0} Comments
                            {expandedDiscussionId === item.id
                              ? " · Hide"
                              : " · View"}
                          </button>

                          {expandedDiscussionId === item.id && (
                            <div className="border-t border-slate-100 pt-4 space-y-3">
                              {(commentsByPost[item.id] || []).map(
                                (comment: any) => (
                                  <div
                                    key={comment.id}
                                    className={`rounded-lg bg-slate-50 p-3 ${
                                      comment.parent_comment_id ? "ml-6" : ""
                                    }`}
                                  >
                                    <p className="text-xs font-bold text-slate-800">
                                      {comment.author_name ||
                                        comment.name ||
                                        "Student"}
                                    </p>
                                    <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">
                                      {comment.content}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReplyingTo({
                                          postId: item.id,
                                          commentId: comment.id,
                                        })
                                      }
                                      className="text-xs text-blue-600 font-semibold mt-2"
                                    >
                                      Reply
                                    </button>
                                  </div>
                                ),
                              )}

                              {replyingTo?.postId === item.id && (
                                <p className="text-xs text-blue-600">
                                  Replying to a comment
                                  <button
                                    type="button"
                                    onClick={() => setReplyingTo(null)}
                                    className="ml-2 underline"
                                  >
                                    Cancel
                                  </button>
                                </p>
                              )}

                              <textarea
                                value={commentInputs[item.id] || ""}
                                onChange={(e) =>
                                  setCommentInputs((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  replyingTo?.postId === item.id
                                    ? "Write your reply..."
                                    : "Write a comment..."
                                }
                                rows={2}
                                className="w-full border border-slate-200 rounded-lg p-3 text-sm"
                              />

                              <button
                                type="button"
                                onClick={() => handleAddComment(item.id)}
                                disabled={commentLoading === item.id}
                                className="bg-blue-600 text-white rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-50"
                              >
                                {commentLoading === item.id
                                  ? "Sending..."
                                  : "Send"}
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === "members" && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">
                          Course Members
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                          Students enrolled in {course.code}
                        </p>
                      </div>

                      <span className="bg-blue-50 text-blue-700 px-3 py-1 rounded-full text-xs font-bold">
                        {members.length} Members
                      </span>
                    </div>

                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search members..."
                      className="w-full border border-slate-200 rounded-lg p-3 text-sm"
                    />

                    {membersLoading ? (
                      <p className="text-sm text-slate-500 text-center py-6">
                        Loading members...
                      </p>
                    ) : members.filter((member) =>
                        `${member.name || ""} ${member.department || ""} ${member.batch || ""}`
                          .toLowerCase()
                          .includes(memberSearch.toLowerCase()),
                      ).length === 0 ? (
                      <p className="text-sm text-slate-500 text-center py-6">
                        No members found.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {members
                          .filter((member) =>
                            `${member.name || ""} ${member.department || ""} ${member.batch || ""}`
                              .toLowerCase()
                              .includes(memberSearch.toLowerCase()),
                          )
                          .map((member) => (
                            <div
                              key={member.id}
                              className="flex items-center gap-3 py-4"
                            >
                              {member.avatar_url ? (
                                <img
                                  src={
                                    member.avatar_url || "/default-avatar.svg"
                                  }
                                  alt={member.name}
                                  className="w-10 h-10 rounded-full object-cover"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                                  {(member.name || "S").charAt(0).toUpperCase()}
                                </div>
                              )}

                              <div>
                                <p className="text-sm font-bold text-slate-800">
                                  {member.name || "Student"}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {[member.department, member.batch]
                                    .filter(Boolean)
                                    .join(" · ") || "Student"}
                                </p>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 space-y-2">
                  <h4 className="font-bold text-xs text-blue-900">
                    Have a Question About {course.code}?
                  </h4>
                  <p className="text-[11px] text-blue-700 leading-relaxed">
                    Ask fellow students taking this course or share lab solution
                    approaches.
                  </p>
                  <Link
                    to="/ask"
                    className="block text-center w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs mt-1"
                  >
                    Ask Question in {course.code}
                  </Link>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
