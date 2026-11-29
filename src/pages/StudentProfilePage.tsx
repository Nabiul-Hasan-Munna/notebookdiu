
import React, { useCallback, useEffect, useState } from 'react';
import { PostCard } from '../components/feed/PostCard';
import { useParams, Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { User, Post } from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  ThumbsUp,
  MessageSquare,
  Bookmark,
  Share2,
  Star,
  Loader2,
  FileText
} from 'lucide-react';

type ProfileTab = 'posts' | 'resources' | 'saved' | 'answers';

interface SavedProfileItem {
  id: number;
  title: string;
  author: string;
  type: string;
  tags: string[];
  createdAt: string;
}

interface ProfileAnswer {
  id: number;
  content: string;
  post_id: number;
  post_title: string;
  helpful_count: number;
  created_at: string;
}

export const StudentProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user: currentUser } = useAuth();

  const [profileUser, setProfileUser] = useState<User | null>(null);
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [savedItems, setSavedItems] = useState<SavedProfileItem[]>([]);
  const [answers, setAnswers] = useState<ProfileAnswer[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [loading, setLoading] = useState(true);
  const [savedLoading, setSavedLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isOwnProfile =
    !!currentUser &&
    !!profileUser &&
    Number(currentUser.id) === Number(profileUser.id);

 const showToast = useCallback((msg: string) => {
  setToastMessage(msg);
  window.setTimeout(() => setToastMessage(null), 2500);
}, []);

const fetchProfile = useCallback(async () => {
  if (!currentUser) return;

  setLoading(true);

  try {
    const identifier =
      id === 'me' || !id
        ? currentUser.id
        : id;

    const data = await api.getUserProfile(identifier);

    setProfileUser(data.user);
    setUserPosts(data.posts || []);
    setAnswers(data.answers || []);
  } catch (err) {
    console.error('Failed to load profile:', err);
    showToast('Could not load student profile.');
  } finally {
    setLoading(false);
  }
}, [id, currentUser, showToast]);

useEffect(() => {
  void fetchProfile();
}, [fetchProfile]);

  // Load saved items only for the logged-in user's own profile.
  const loadSavedItems = async () => {
    if (!isOwnProfile) return;

    setSavedLoading(true);

    try {
      const data = await api.getSavedResources();

      setSavedItems(
        (data || []).map((item: any) => ({
          id: Number(item.id),
          title: item.title || 'Untitled post',
          author: item.author || 'Unknown author',
          type: item.type || 'Post',
          tags: Array.isArray(item.tags) ? item.tags : [],
          createdAt: item.createdAt || ''
        }))
      );
    } catch (err) {
      console.error('Failed to load saved items:', err);
      showToast('Could not load saved posts.');
    } finally {
      setSavedLoading(false);
    }
  };

  useEffect(() => {
    if (isOwnProfile) {
      loadSavedItems();
    } else {
      setSavedItems([]);
    }
  }, [isOwnProfile]);

  // Posts and Resources have separate feeds.
  const displayedPosts = userPosts.filter(post => {
    if (activeTab === 'resources') {
      return post.type === 'Resource';
    }

    if (activeTab === 'posts') {
      return post.type !== 'Resource';
    }

    return false;
  });

  const formatDate = (date: string) => {
    if (!date) return 'Date unavailable';

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return 'Date unavailable';
    }

    return parsed.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  const handleHelpful = async (postId: number) => {
    try {
      const result = await api.toggleHelpful(postId);

      setUserPosts(previous =>
        previous.map(post =>
          post.id === postId
            ? { ...post, helpfulCount: result.helpfulCount }
            : post
        )
      );

      showToast(result.hasLiked ? 'Marked helpful!' : 'Unliked.');
    } catch (err: any) {
      showToast(err.message || 'Could not update helpful status.');
    }
  };

  const handleSave = async (postId: number) => {
    try {
      const result = await api.toggleSave(postId);
      showToast(result.message || 'Bookmark updated.');
    } catch (err: any) {
      showToast(err.message || 'Could not save post.');
    }
  };

  const handleShare = async (postId: number) => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/post/${postId}`
      );
      showToast('Link copied!');
    } catch {
      showToast('Could not copy link.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {toastMessage && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-2xl">
            {toastMessage}
          </div>
        )}

        {loading || !profileUser ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center shadow-sm flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <p className="text-xs text-slate-500 font-semibold">
              Loading student profile...
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">

            {/* Campus Cover Photo */}
            <div className="h-48 md:h-64 w-full relative overflow-hidden bg-slate-900">
              <img
                src="https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=1600&auto=format&fit=crop&q=80"
                alt="DIU Campus Cover"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            </div>

            {/* Profile Info Header */}
            <div className="px-6 md:px-8 pb-6 relative">
              <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between -mt-16 sm:-mt-20 gap-4 mb-6">
                <div className="flex items-end gap-4">
                  <img
                    src={
                      profileUser.avatar_url ||
                      'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=240&auto=format&fit=crop&q=80'
                    }
                    alt={profileUser.name}
                    className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl object-cover ring-4 ring-white shadow-xl bg-white"
                  />

                  <div className="space-y-1 mb-1">
                    <h1 className="text-2xl font-black text-slate-900">
                      {profileUser.name}
                    </h1>

                    <p className="text-xs font-semibold text-slate-600">
                      {profileUser.department} • Batch {profileUser.batch}
                    </p>

                    <p className="text-xs text-slate-400">
                      DIU Email:{' '}
                      <span className="text-blue-600 font-mono">
                        {profileUser.email}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Knowledge Points */}
                <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 rounded-2xl px-5 py-3 flex items-center gap-3 shadow-sm">
                  <Star className="w-6 h-6 text-amber-500 fill-amber-500" />

                  <div>
                    <p className="text-[10px] uppercase font-bold text-amber-800 tracking-wider">
                      Knowledge Points
                    </p>

                    <h3 className="text-xl font-black text-amber-900">
                      {Number(profileUser.knowledge_points || 0).toLocaleString()}
                    </h3>
                  </div>
                </div>
              </div>

              {/* Dynamic Stats */}
              <div className="grid grid-cols-4 gap-2 py-4 border-y border-slate-100 text-center text-xs">
                <div>
                  <span className="block text-xl font-bold text-slate-900">
                    {profileUser.stats?.posts ?? 0}
                  </span>
                  <span className="text-slate-500 font-medium">Posts</span>
                </div>

                <div>
                  <span className="block text-xl font-bold text-slate-900">
                    {profileUser.stats?.resources ?? 0}
                  </span>
                  <span className="text-slate-500 font-medium">Resources</span>
                </div>

                <div>
                  <span className="block text-xl font-bold text-slate-900">
                    {profileUser.stats?.answers ?? 0}
                  </span>
                  <span className="text-slate-500 font-medium">Answers</span>
                </div>

                <div>
                  <span className="block text-xl font-bold text-blue-600">
                    {profileUser.stats?.helpful ?? 0}
                  </span>
                  <span className="text-slate-500 font-medium">Helpful</span>
                </div>
              </div>

              {/* Profile Navigation Tabs */}
              <div className="flex items-center gap-8 pt-4 border-b border-slate-100 text-xs font-bold text-slate-500 overflow-x-auto">
                {(['posts', 'resources'] as ProfileTab[]).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`pb-3 transition-colors capitalize whitespace-nowrap ${
                      activeTab === tab
                        ? 'text-blue-600 border-b-2 border-blue-600'
                        : 'hover:text-slate-800'
                    }`}
                  >
                    {tab}
                  </button>
                ))}

                {isOwnProfile && (
                  <button
                    onClick={() => setActiveTab('saved')}
                    className={`pb-3 transition-colors whitespace-nowrap ${
                      activeTab === 'saved'
                        ? 'text-blue-600 border-b-2 border-blue-600'
                        : 'hover:text-slate-800'
                    }`}
                  >
                    Saved
                  </button>
                )}

                <button
                  onClick={() => setActiveTab('answers')}
                  className={`pb-3 transition-colors whitespace-nowrap ${
                    activeTab === 'answers'
                      ? 'text-blue-600 border-b-2 border-blue-600'
                      : 'hover:text-slate-800'
                  }`}
                >
                  Answers
                </button>
              </div>

              {/* Posts / Resources */}
              {activeTab === 'posts' || activeTab === 'resources' ? (
                <div className="pt-6 space-y-4">
                  {displayedPosts.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No {activeTab} available yet.
                    </div>
                  ) : (
                    displayedPosts.map(post => (
  <PostCard
    key={post.id}
    post={post}
    onPostUpdated={fetchProfile}
  />
))
                  )}
                </div>
              ) : null}

              {/* Saved Posts */}
              {activeTab === 'saved' && isOwnProfile && (
                <div className="pt-6 space-y-3">
                  {savedLoading ? (
                    <div className="py-10 text-center">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
                      <p className="text-xs text-slate-400 mt-2">
                        Loading saved posts...
                      </p>
                    </div>
                  ) : savedItems.length === 0 ? (
                    <div className="py-10 text-center">
                      <Bookmark className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs text-slate-400">
                        You haven't saved any posts yet.
                      </p>
                      <Link
                        to="/"
                        className="inline-block mt-3 text-xs font-bold text-blue-600 hover:underline"
                      >
                        Explore community
                      </Link>
                    </div>
                  ) : (
                    savedItems.map(item => (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <FileText className="w-5 h-5 text-blue-500 shrink-0 mt-1" />

                          <div className="min-w-0">
                            <Link
                              to={`/post/${item.id}`}
                              className="font-bold text-sm text-slate-900 hover:text-blue-600"
                            >
                              {item.title}
                            </Link>

                            <p className="text-xs text-slate-400 mt-1">
                              {item.author} • {item.type}
                            </p>

                            {item.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {item.tags.map((tag, index) => (
                                  <span
                                    key={`${tag}-${index}`}
                                    className="text-[10px] text-slate-500 bg-slate-100 rounded px-2 py-0.5"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={async () => {
                            try {
                              await api.toggleSave(item.id);
                              setSavedItems(previous =>
                                previous.filter(saved => saved.id !== item.id)
                              );
                              showToast('Removed from saved posts.');
                            } catch (err: any) {
                              showToast(err.message || 'Could not remove bookmark.');
                            }
                          }}
                          className="text-xs font-semibold text-rose-500 hover:text-rose-700 shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Answers */}
              {activeTab === 'answers' && (
                <div className="pt-6 space-y-3">
                  {answers.length === 0 ? (
                    <div className="py-10 text-center">
                      <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs text-slate-400">
                        No answers or replies available yet.
                      </p>
                    </div>
                  ) : (
                    answers.map(answer => (
                      <div
                        key={answer.id}
                        className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-2"
                      >
                        <p className="text-sm text-slate-700 whitespace-pre-wrap">
                          {answer.content}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="text-[10px] text-slate-400">
                            {formatDate(String(answer.created_at || ''))}
                            {' • '}
                            {answer.helpful_count || 0} Helpful
                          </div>

                          <Link
                            to={`/post/${answer.post_id}`}
                            className="text-xs font-semibold text-blue-600 hover:underline"
                          >
                            View: {answer.post_title || 'Original post'}
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

            </div>
          </div>
        )}
      </main>
    </div>
  );
};
