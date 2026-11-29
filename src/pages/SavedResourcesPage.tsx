
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { api } from '../services/api';
import {
  FileText,
  Video,
  Link2,
  X,
  Download,
  Loader2,
  Bookmark,
  Search,
  RefreshCw,
  AlertCircle,
  FolderOpen,
  ExternalLink
} from 'lucide-react';

interface SavedAttachment {
  id: number;
  name: string;
  size?: string | number;
  type?: string;
  url?: string;
}

interface SavedItem {
  id: number;
  title: string;
  author: string;
  type: string;
  fileType?: string;
  fileName?: string;
  fileSize?: string;
  attachments: SavedAttachment[];
  tags: string[];
  createdAt: string;
}

type FilterType = 'All' | 'PDF' | 'Video' | 'Link' | 'Notes';

const FILTERS: FilterType[] = ['All', 'PDF', 'Video', 'Link', 'Notes'];

const getCategory = (item: SavedItem): FilterType => {
  const postType = (item.type || '').toLowerCase();

  if (postType.includes('link')) return 'Link';

  const attachments = item.attachments || [];

  if (attachments.length === 0) return 'Notes';

  const attachmentTypes = attachments.map(attachment =>
    `${attachment.type || ''} ${attachment.name || ''}`.toLowerCase()
  );

  if (attachmentTypes.some(value =>
    value.includes('video') || /\.(mp4|mov|avi|webm|mkv)$/i.test(value)
  )) {
    return 'Video';
  }

  if (attachmentTypes.some(value =>
    value.includes('pdf') || /\.pdf$/i.test(value)
  )) {
    return 'PDF';
  }

  return 'Notes';
};

const getCategoryStyle = (category: FilterType) => {
  switch (category) {
    case 'Video':
      return 'bg-blue-50 text-blue-600 border-blue-200';
    case 'Link':
      return 'bg-emerald-50 text-emerald-600 border-emerald-200';
    case 'PDF':
      return 'bg-rose-50 text-rose-600 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-600 border-amber-200';
  }
};

const getCategoryIcon = (category: FilterType) => {
  switch (category) {
    case 'Video':
      return <Video className="w-5 h-5" />;
    case 'Link':
      return <Link2 className="w-5 h-5" />;
    default:
      return <FileText className="w-5 h-5" />;
  }
};

const formatDate = (date: string) => {
  if (!date) return 'Date unavailable';

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return 'Date unavailable';

  return parsedDate.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

export const SavedResourcesPage: React.FC = () => {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(null), 2500);
  };

  // Load saved resources from the database
  const loadSaved = async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await api.getSavedResources();

      const normalizedItems: SavedItem[] = (data || []).map((item: any) => ({
        id: Number(item.id),
        title: item.title || 'Untitled resource',
        author: item.author || 'Unknown author',
        type: item.type || 'Resource',
        fileType: item.fileType || '',
        fileName: item.fileName || '',
        fileSize: item.fileSize || '',
        attachments: Array.isArray(item.attachments)
          ? item.attachments
          : [],
        tags: Array.isArray(item.tags)
          ? item.tags
          : [],
        createdAt: item.createdAt || ''
      }));

      setItems(normalizedItems);
    } catch (err: any) {
      console.error('Failed to load saved resources:', err);
      setError(err.message || 'Unable to load your saved resources.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSaved();
  }, []);

  // Remove a resource only after the backend confirms success
  const handleRemove = async (id: number) => {
    try {
      setRemovingId(id);

      const result = await api.toggleSave(id);

      if (result.isSaved) {
        showToast('Resource is still saved.');
        return;
      }

      setItems(previous => previous.filter(item => item.id !== id));
      showToast('Removed from saved resources.');
    } catch (err: any) {
      console.error('Failed to remove saved resource:', err);
      showToast(err.message || 'Could not remove resource.');
    } finally {
      setRemovingId(null);
    }
  };

  // Download through the existing authenticated API method
  const handleDownload = async (attachment: SavedAttachment) => {
    if (!attachment.id) {
      showToast('Attachment download ID is missing.');
      return;
    }

    try {
      setDownloadingId(attachment.id);

      await api.downloadAttachment({
        id: attachment.id,
        name: attachment.name,
        url: attachment.url
      });

      showToast('Download started successfully.');
    } catch (err: any) {
      console.error('Attachment download failed:', err);
      showToast(err.message || 'Download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  // Search and category filtering
  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return items.filter(item => {
      const category = getCategory(item);

      const matchesFilter =
        activeFilter === 'All' || category === activeFilter;

      const matchesSearch =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.author.toLowerCase().includes(query) ||
        item.tags.some(tag => tag.toLowerCase().includes(query));

      return matchesFilter && matchesSearch;
    });
  }, [items, activeFilter, searchQuery]);

  // Export the actual saved collection as CSV
  const handleExport = () => {
    if (items.length === 0) {
      showToast('There are no saved resources to export.');
      return;
    }

    const escapeCsv = (value: unknown) =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;

    const headers = [
      'Title',
      'Author',
      'Post Type',
      'Category',
      'Tags',
      'Date',
      'Attachments'
    ];

    const rows = items.map(item => [
      item.title,
      item.author,
      item.type,
      getCategory(item),
      item.tags.join(', '),
      formatDate(item.createdAt),
      item.attachments.map(file => file.name).join(', ')
    ]);

    const csv = [
      headers.map(escapeCsv).join(','),
      ...rows.map(row => row.map(escapeCsv).join(','))
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = 'my-saved-resources.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);

    showToast('Collection exported successfully.');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* Toast */}
        {toastMessage && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-full shadow-2xl">
            {toastMessage}
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Bookmark className="w-6 h-6 text-blue-600" />
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                Saved Resources
              </h1>
            </div>

            <p className="text-xs text-slate-500 mt-1">
              Your personal collection of bookmarked resources and learning materials.
            </p>

            {!loading && !error && (
              <p className="text-xs font-semibold text-blue-600 mt-2">
                {items.length} {items.length === 1 ? 'resource' : 'resources'} saved
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadSaved}
              disabled={loading}
              className="flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              onClick={handleExport}
              disabled={items.length === 0 || loading}
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              Export Collection
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />

          <input
            type="text"
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            placeholder="Search saved resources, authors or tags..."
            className="w-full bg-white border border-slate-200 rounded-xl pl-11 pr-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition-all"
          />
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map(filter => {
            const count = filter === 'All'
              ? items.length
              : items.filter(item => getCategory(item) === filter).length;

            return (
              <button
                key={filter}
                onClick={() => setActiveFilter(filter)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                  activeFilter === filter
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {filter}
                <span className="ml-1.5 opacity-70">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Loading */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-sm flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
            <p className="text-xs text-slate-500 font-semibold">
              Loading your saved resources...
            </p>
          </div>

        ) : error ? (
          /* Error state */
          <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center shadow-sm">
            <AlertCircle className="w-9 h-9 text-rose-500 mx-auto mb-3" />

            <h3 className="text-sm font-bold text-slate-800">
              Could not load saved resources
            </h3>

            <p className="text-xs text-slate-500 mt-2">
              {error}
            </p>

            <button
              onClick={loadSaved}
              className="mt-5 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Try Again
            </button>
          </div>

        ) : filteredItems.length === 0 ? (
          /* Empty state */
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-sm">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-blue-50 flex items-center justify-center mb-4">
              <FolderOpen className="w-8 h-8 text-blue-500" />
            </div>

            <h3 className="text-base font-bold text-slate-800">
              {items.length === 0
                ? 'Your collection is empty'
                : 'No matching resources found'}
            </h3>

            <p className="text-xs text-slate-400 mt-2 max-w-sm mx-auto">
              {items.length === 0
                ? 'Browse the community feed and bookmark resources. They will automatically appear here.'
                : 'Try another category or search term to find your saved resources.'}
            </p>

            {items.length > 0 ? (
              <button
                onClick={() => {
                  setActiveFilter('All');
                  setSearchQuery('');
                }}
                className="mt-5 text-xs font-bold text-blue-600 hover:underline"
              >
                Clear filters
              </button>
            ) : (
              <Link
                to="/"
                className="inline-flex items-center gap-2 mt-5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors"
              >
                Explore Community
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>

        ) : (
          /* Saved resources */
          <div className="space-y-3">
            {filteredItems.map(item => {
              const category = getCategory(item);

              return (
                <div
                  key={item.id}
                  className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 group hover:border-blue-300 transition-all"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${getCategoryStyle(category)}`}
                    >
                      {getCategoryIcon(category)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/post/${item.id}`}
                        className="font-bold text-slate-800 text-sm group-hover:text-blue-600 transition-colors break-words"
                      >
                        {item.title}
                      </Link>

                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-xs text-slate-500">
                          {item.author}
                        </span>

                        <span className="text-slate-300">•</span>

                        <span className="text-xs text-slate-400">
                          Posted {formatDate(item.createdAt)}
                        </span>
                      </div>

                      {item.tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {item.tags.map((tag, index) => (
                            <span
                              key={`${tag}-${index}`}
                              className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-medium"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Attachments */}
                      {item.attachments.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {item.attachments.map(attachment => (
                            <div
                              key={attachment.id}
                              className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 border border-slate-100 rounded-lg px-3 py-2"
                            >
                              <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />

                              <span className="font-medium text-slate-700 break-all">
                                {attachment.name}
                              </span>

                              {attachment.size && (
                                <span className="text-slate-400">
                                  ({attachment.size})
                                </span>
                              )}

                              <button
                                onClick={() => handleDownload(attachment)}
                                disabled={
                                  downloadingId === attachment.id ||
                                  !attachment.id
                                }
                                className="ml-auto flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-bold disabled:opacity-50"
                              >
                                {downloadingId === attachment.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}

                                {downloadingId === attachment.id
                                  ? 'Downloading'
                                  : 'Download'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${getCategoryStyle(category)}`}
                    >
                      {category}
                    </span>

                    <button
                      onClick={() => handleRemove(item.id)}
                      disabled={removingId === item.id}
                      className="text-slate-400 hover:text-rose-500 p-2 rounded-lg hover:bg-rose-50 transition-colors disabled:opacity-50"
                      title="Remove from saved resources"
                    >
                      {removingId === item.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <X className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </main>
    </div>
  );
};
