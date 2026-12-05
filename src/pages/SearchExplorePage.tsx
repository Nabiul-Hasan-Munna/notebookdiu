
import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import {
  Search,
  FileText,
  Video,
  Link2,
  HelpCircle,
  BookOpen,
  Loader2,
  Users,
  UserRound,
  AlertCircle,
  X,
  Clock,
  History,
  Trash2
} from 'lucide-react';
import { Post } from '../types';
import { api } from '../services/api';

type SearchFilter =
  | 'all'
  | 'people'
  | 'pdf'
  | 'video'
  | 'link'
  | 'question'
  | 'notes';

interface SearchUser {
  id: number;
  name: string;
  department: string | null;
  batch: string | null;
  avatar_url: string | null;
}

interface SearchAttachment {
  id?: number;
  name?: string;
  type?: string;
  url?: string;
}

type SearchPost = Post & {
  attachments?: SearchAttachment[];
  attachment?: SearchAttachment | null;
};

const RECENT_SEARCHES_KEY = 'diunotebook_recent_searches';
const MAX_RECENT_SEARCHES = 8;

const FILTERS: { id: SearchFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'people', label: 'People' },
  { id: 'pdf', label: 'PDF' },
  { id: 'video', label: 'Video' },
  { id: 'link', label: 'Link' },
  { id: 'question', label: 'Question' },
  { id: 'notes', label: 'Notes' }
];

const getRecentSearches = (): string[] => {
  try {
    const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = saved ? JSON.parse(saved) : [];

    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is string =>
            typeof item === 'string' && item.trim().length > 0
        )
      : [];
  } catch {
    return [];
  }
};

const saveRecentSearch = (search: string): string[] => {
  const normalized = search.trim();

  if (!normalized) return getRecentSearches();

  const updated = [
    normalized,
    ...getRecentSearches().filter(
      item => item.toLowerCase() !== normalized.toLowerCase()
    )
  ].slice(0, MAX_RECENT_SEARCHES);

  try {
    localStorage.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify(updated)
    );
  } catch (error) {
    console.error('Could not save recent searches:', error);
  }

  return updated;
};

const getAttachments = (post: SearchPost): SearchAttachment[] => {
  if (post.attachments?.length) {
    return post.attachments;
  }

  return post.attachment ? [post.attachment] : [];
};

const isPDF = (attachment: SearchAttachment) => {
  const type = (attachment.type || '').toLowerCase();
  const name = (attachment.name || '').toLowerCase();

  return type.includes('pdf') || name.endsWith('.pdf');
};

const isVideo = (attachment: SearchAttachment) => {
  const type = (attachment.type || '').toLowerCase();
  const name = (attachment.name || '').toLowerCase();

  return (
    type.startsWith('video/') ||
    type === 'video' ||
    /\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(name)
  );
};

const getPostMatchesFilter = (
  post: SearchPost,
  filter: SearchFilter
): boolean => {
  const postType = (post.type || '').toLowerCase();
  const attachments = getAttachments(post);

  switch (filter) {
    case 'pdf':
      return attachments.some(isPDF);

    case 'video':
      return attachments.some(isVideo);

    case 'link':
      return postType === 'link';

    case 'question':
      return postType === 'question';

    case 'notes':
      return ['knowledge', 'resource'].includes(postType);

    default:
      return true;
  }
};

const getBadgeIcon = (type: string) => {
  switch (type.toLowerCase()) {
    case 'video':
      return <Video className="w-5 h-5 text-blue-600" />;

    case 'link':
      return <Link2 className="w-5 h-5 text-emerald-600" />;

    case 'question':
      return <HelpCircle className="w-5 h-5 text-amber-600" />;

    case 'notes':
    case 'knowledge':
    case 'resource':
      return <BookOpen className="w-5 h-5 text-indigo-600" />;

    default:
      return <FileText className="w-5 h-5 text-rose-600" />;
  }
};

export const SearchExplorePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [keyword, setKeyword] = useState(
    searchParams.get('search') || ''
  );

  const [appliedSearch, setAppliedSearch] = useState(
    searchParams.get('search') || ''
  );

  const [activeFilter, setActiveFilter] = useState<SearchFilter>(
    (FILTERS.some(
      filter => filter.id === searchParams.get('type')
    )
      ? searchParams.get('type')
      : 'all') as SearchFilter
  );

  const [results, setResults] = useState<Post[]>([]);
  const [people, setPeople] = useState<SearchUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [recentSearches, setRecentSearches] = useState<string[]>(
    getRecentSearches
  );

  const [showSuggestions, setShowSuggestions] = useState(false);

  const [livePeople, setLivePeople] = useState<SearchUser[]>([]);
const [livePosts, setLivePosts] = useState<SearchPost[]>([]);
const [suggestionLoading, setSuggestionLoading] = useState(false);

  // Suggestions are drawn from the user's recent searches.
  const suggestions = recentSearches
    .filter(item => {
      const query = keyword.trim().toLowerCase();

      return (
        query.length === 0 ||
        item.toLowerCase().includes(query)
      );
    })
    .slice(0, 5);


    // Live search suggestions with debounce.

  // Live search suggestions with debounce.
  useEffect(() => {
    const query = keyword.trim();

    if (query.length < 2) {
      setLivePeople([]);
      setLivePosts([]);
      setSuggestionLoading(false);
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      setSuggestionLoading(true);

      // People and posts search independently.
      const [peopleResult, postsResult] = await Promise.allSettled([
        api.searchUsers(query),
        api.getPosts({ search: query })
      ]);

      if (cancelled) return;

      if (peopleResult.status === 'fulfilled') {
        setLivePeople(peopleResult.value.slice(0, 4));
      } else {
        console.error('People suggestions failed:', peopleResult.reason);
        setLivePeople([]);
      }

      if (postsResult.status === 'fulfilled') {
        setLivePosts(
          (postsResult.value as SearchPost[])
            .filter(post => !post.status || post.status === 'PUBLISHED')
            .slice(0, 4)
        );
      } else {
        console.error('Post suggestions failed:', postsResult.reason);
        setLivePosts([]);
      }

      setSuggestionLoading(false);
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [keyword]);




  // Keep the page synchronized with Navbar search and browser URL.
  useEffect(() => {
    const urlKeyword = searchParams.get('search') || '';
    const urlFilter = searchParams.get('type') || 'all';

    setKeyword(urlKeyword);
    setAppliedSearch(urlKeyword);

    setActiveFilter(
      FILTERS.some(filter => filter.id === urlFilter)
        ? (urlFilter as SearchFilter)
        : 'all'
    );
  }, [searchParams]);

  // Fetch students or posts according to the selected filter.
  useEffect(() => {
    let cancelled = false;

    const fetchResults = async () => {
      const search = appliedSearch.trim();

      setError('');
      setResults([]);
      setPeople([]);

      if (search.length < 2) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        if (activeFilter === 'people') {
          const users = await api.searchUsers(search);

          if (!cancelled) {
            setPeople(users);
          }

          return;
        }

        let serverType: string | undefined;

        if (activeFilter === 'link') {
          serverType = 'Link';
        } else if (activeFilter === 'question') {
          serverType = 'Question';
        }

        const posts = await api.getPosts({
          search,
          type: serverType
        });

        if (!cancelled) {
          const filteredPosts = (posts as SearchPost[]).filter(
            post => {
              // Never show moderation-restricted posts.
              if (post.status && post.status !== 'PUBLISHED') {
                return false;
              }

              return getPostMatchesFilter(post, activeFilter);
            }
          );

          setResults(filteredPosts);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Explore search failed:', err);

          setError(
            err instanceof Error
              ? err.message
              : 'Something went wrong. Please try again.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchResults();

    return () => {
      cancelled = true;
    };
  }, [appliedSearch, activeFilter]);

  const updateURL = (
    search: string,
    filter: SearchFilter
  ) => {
    const params = new URLSearchParams(searchParams);

    if (search.trim()) {
      params.set('search', search.trim());
    } else {
      params.delete('search');
    }

    if (filter === 'all') {
      params.delete('type');
    } else {
      params.set('type', filter);
    }

    setSearchParams(params);
  };

  const handleSearchSubmit = (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    const search = keyword.trim();

    if (search.length < 2) return;

    setAppliedSearch(search);
    setRecentSearches(saveRecentSearch(search));
    setShowSuggestions(false);
    updateURL(search, activeFilter);
  };

  const handleSuggestionClick = (search: string) => {
    setKeyword(search);
    setAppliedSearch(search);
    setRecentSearches(saveRecentSearch(search));
    setShowSuggestions(false);
    updateURL(search, activeFilter);
  };

  const handleFilterChange = (filter: SearchFilter) => {
    setActiveFilter(filter);
    setShowSuggestions(false);
    updateURL(keyword, filter);
  };

  const handleClearSearch = () => {
    setKeyword('');
    setAppliedSearch('');
    setResults([]);
    setPeople([]);
    setError('');
    setShowSuggestions(false);

    const params = new URLSearchParams(searchParams);
    params.delete('search');
    setSearchParams(params);
  };

  const handleClearRecentSearches = () => {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch (error) {
      console.error('Could not clear recent searches:', error);
    }

    setRecentSearches([]);
  };

  const resultCount =
    activeFilter === 'people' ? people.length : results.length;

  const resultLabel =
    activeFilter === 'people'
      ? resultCount === 1
        ? 'student found'
        : 'students found'
      : resultCount === 1
        ? 'result found'
        : 'results found';

  const getDisplayType = (post: SearchPost) => {
    if (activeFilter === 'pdf') return 'PDF';
    if (activeFilter === 'video') return 'Video';
    if (activeFilter === 'notes') return 'Notes';

    return post.type || 'Resource';
  };

  const getEmptyStateMessage = () => {
    switch (activeFilter) {
      case 'people':
        return {
          title: 'No students found',
          description:
            'Try a different student name, department or batch.'
        };

      case 'pdf':
        return {
          title: 'No PDF resources found',
          description:
            'Try another keyword or search in All to discover more resources.'
        };

      case 'video':
        return {
          title: 'No videos found',
          description:
            'There are no matching video attachments for this keyword.'
        };

      case 'link':
        return {
          title: 'No links found',
          description:
            'Try another keyword or explore all available posts.'
        };

      case 'question':
        return {
          title: 'No questions found',
          description:
            'Try searching with a different topic or keyword.'
        };

      case 'notes':
        return {
          title: 'No notes found',
          description:
            'Try another keyword to discover study notes and resources.'
        };

      default:
        return {
          title: 'No results found',
          description:
            'We could not find anything matching your search. Try a different keyword.'
        };
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* Search Header */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-5">

          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Explore Search
            </h1>

            <p className="text-xs text-slate-500 mt-1">
              Discover DIU students, knowledge and resources.
            </p>
          </div>

          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                <Search className="w-5 h-5" />
              </div>

              <input
                type="search"
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                onFocus={() => setShowSuggestions(true)}
                placeholder="Search students, topics, resources or keywords..."
                maxLength={50}
                autoComplete="off"
                className="w-full pl-11 pr-28 py-3 rounded-2xl border border-slate-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 text-sm text-slate-800 transition-all outline-none font-medium"
              />

              {keyword.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  title="Clear search"
                  className="absolute right-20 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              <button
                type="submit"
                disabled={keyword.trim().length < 2}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Search
              </button>
            </div>

            {/* Search Suggestions */}
          {/* Live Search Suggestions */}
{showSuggestions &&
  (keyword.trim().length >= 2 || suggestions.length > 0) && (
    <div className="absolute z-30 top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">

      {keyword.trim().length >= 2 ? (
        <>
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">
              Live Suggestions
            </span>

            {suggestionLoading && (
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            )}
          </div>

          {!suggestionLoading && (
            <>
              {livePeople.map(person => (
                <Link
                  key={`user-${person.id}`}
                  to={`/profile/${person.id}`}
                  onClick={() => setShowSuggestions(false)}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
                >
                  <div className="w-9 h-9 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center">
                    {person.avatar_url ? (
                      <img
                        src={person.avatar_url}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UserRound className="w-5 h-5 text-slate-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {person.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {person.department || 'DIU Student'}
                      {person.batch ? ` • Batch ${person.batch}` : ''}
                    </p>
                  </div>

                  <Users className="w-4 h-4 text-slate-400" />
                </Link>
              ))}

              {livePosts.map(post => (
                <Link
                  key={`post-${post.id}`}
                  to={`/post/${post.id}`}
                  onClick={() => setShowSuggestions(false)}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-blue-600" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {post.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {post.author.name} • {post.type || 'Post'}
                    </p>
                  </div>
                </Link>
              ))}

              {livePeople.length === 0 && livePosts.length === 0 && (
                <div className="px-4 py-6 text-center">
                  <Search className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs text-slate-500">
                    No suggestions found.
                  </p>
                </div>
              )}

              <button
                type="submit"
                className="w-full px-4 py-3 border-t border-slate-100 text-xs font-bold text-blue-600 hover:bg-blue-50"
              >
                See all search results →
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
            <span className="text-xs font-bold text-slate-500">
              <History className="w-4 h-4 inline mr-2" />
              Recent Searches
            </span>

            <button
              type="button"
              onClick={handleClearRecentSearches}
              className="text-[11px] font-semibold text-red-500"
            >
              Clear history
            </button>
          </div>

          {suggestions.map((suggestion, index) => (
            <button
              key={`${suggestion}-${index}`}
              type="button"
              onClick={() => handleSuggestionClick(suggestion)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
            >
              <Clock className="w-4 h-4 text-slate-400" />
              <span className="text-sm text-slate-700">
                {suggestion}
              </span>
            </button>
          ))}
        </>
      )}
    </div>
  )}
          </form>

          {/* Search Filters */}
          <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-slate-100">
            {FILTERS.map(filter => {
              const isActive = activeFilter === filter.id;

              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => handleFilterChange(filter.id)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search Status and Result Count */}
        <div className="flex items-center justify-between px-1 gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-800">
              {activeFilter === 'people'
                ? 'Students'
                : 'Search Results'}
            </h2>

            <p className="text-xs text-slate-500 mt-1 truncate">
              {appliedSearch
                ? `Results for "${appliedSearch}"`
                : 'Enter at least 2 characters to search.'}
            </p>
          </div>

          {!loading &&
            !error &&
            appliedSearch.trim().length >= 2 && (
              <span className="shrink-0 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-100 rounded-full text-xs font-bold">
                {resultCount} {resultLabel}
              </span>
            )}
        </div>

        {/* Loading */}
        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />

            <p className="text-xs text-slate-500 font-semibold">
              Searching...
            </p>
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="bg-white rounded-2xl border border-red-200 p-6 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />

            <div className="flex-1">
              <p className="text-sm font-semibold text-red-600">
                Search failed
              </p>

              <p className="text-xs text-red-500 mt-1">
                {error}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setAppliedSearch('');
                setAppliedSearch(keyword.trim());
              }}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              Retry
            </button>
          </div>
        )}

        {/* Initial State */}
        {!loading &&
          !error &&
          appliedSearch.trim().length < 2 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center mx-auto mb-4">
                <Search className="w-7 h-7 text-blue-500" />
              </div>

              <h3 className="text-sm font-bold text-slate-800">
                Start exploring
              </h3>

              <p className="text-xs text-slate-500 mt-2">
                Search for students, study materials, questions or resources.
              </p>

              <p className="text-[11px] text-slate-400 mt-2">
                Enter at least 2 characters to get started.
              </p>
            </div>
          )}

        {/* People Results */}
        {!loading &&
          !error &&
          appliedSearch.trim().length >= 2 &&
          activeFilter === 'people' && (
            people.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                  <Users className="w-7 h-7 text-slate-400" />
                </div>

                <h3 className="text-sm font-bold text-slate-800">
                  {getEmptyStateMessage().title}
                </h3>

                <p className="text-xs text-slate-500 mt-2">
                  {getEmptyStateMessage().description}
                </p>

                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="mt-5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors"
                >
                  Try another search
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {people.map(person => (
                  <Link
                    key={person.id}
                    to={`/profile/${person.id}`}
                    className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all flex items-center gap-4 group"
                  >
                    <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                      {person.avatar_url ? (
                        <img
                          src={person.avatar_url}
                          alt={person.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserRound className="w-6 h-6 text-slate-400" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                        {person.name}
                      </h3>

                      <p className="text-xs text-slate-500 mt-1">
                        {person.department || 'DIU Student'}
                        {person.batch
                          ? ` • Batch ${person.batch}`
                          : ''}
                      </p>
                    </div>

                    <span className="text-xs font-semibold text-blue-600 shrink-0">
                      View Profile →
                    </span>
                  </Link>
                ))}
              </div>
            )
          )}

        {/* Post Results */}
        {!loading &&
          !error &&
          appliedSearch.trim().length >= 2 &&
          activeFilter !== 'people' && (
            results.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                  {getBadgeIcon(activeFilter)}
                </div>

                <h3 className="text-sm font-bold text-slate-800">
                  {getEmptyStateMessage().title}
                </h3>

                <p className="text-xs text-slate-500 mt-2 max-w-md mx-auto">
                  {getEmptyStateMessage().description}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
                  <button
                    type="button"
                    onClick={() => handleFilterChange('all')}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors"
                  >
                    Search All
                  </button>

                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
                  >
                    Clear Search
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {results.map(item => {
                  const post = item as SearchPost;
                  const displayType = getDisplayType(post);

                  return (
                    <Link
                      key={item.id}
                      to={`/post/${item.id}`}
                      className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all flex items-center justify-between gap-4 group"
                    >
                      <div className="flex items-start gap-3.5 flex-1 min-w-0">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border bg-slate-50 border-slate-200">
                          {getBadgeIcon(
                            activeFilter === 'pdf' ||
                            activeFilter === 'video'
                              ? activeFilter
                              : displayType
                          )}
                        </div>

                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-800 text-sm group-hover:text-blue-600 transition-colors truncate">
                            {item.title}
                          </h4>

                          <p className="text-xs text-slate-500 mt-1">
                            {item.author.name}
                            {' • '}
                            {new Date(item.createdAt).toLocaleDateString()}
                          </p>

                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {(item.tags || []).map((tag, index) => (
                              <span
                                key={`${tag}-${index}`}
                                className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-medium"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <span className="px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider border bg-blue-50 text-blue-600 border-blue-200 shrink-0">
                        {displayType}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )
          )}
      </main>
    </div>
  );
};
