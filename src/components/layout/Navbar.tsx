import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  FileText,
  Bell,
  MessageSquare,
  Shield,
  LogOut,
  MessageCircle,
  CornerDownRight,
  ThumbsUp,
  Settings,
  CheckCheck as UserIcon,
  Bookmark,
  Gift,
  ShieldAlert
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

// ==========================================
// Notification Types
// ==========================================

type NotificationMetadata = {
  aiDecision?: string;
  riskLevel?: string;
  confidence?: number;
  reasons?: string[];
  model?: string | null;
};

type AppNotification = {
  id: number;
  type: string;
  message: string;
  actor_name?: string;
  actor_avatar?: string;
  is_read: number;
  created_at: string;
  post_id?: number | null;
  comment_id?: number | null;
  metadata?: NotificationMetadata | string | null;
};

// ==========================================
// AI Notification Metadata Component
// ==========================================

// ==========================================
// Post Review Notification Component
// ==========================================

const NotificationAIMetadata: React.FC<{
  metadata?: NotificationMetadata | string | null;
}> = ({ metadata }) => {
  let data: NotificationMetadata | null = null;

  try {
    data =
      typeof metadata === "string" ? JSON.parse(metadata) : metadata || null;
  } catch {
    return null;
  }

  if (!data || typeof data !== "object") return null;

  const decision = data.aiDecision || "UNKNOWN";

  const decisionConfig: Record<string, { label: string; color: string }> = {
    AUTO_PUBLISH: {
      label: "Passed automatic review",
      color: "text-green-700 bg-green-100",
    },
    APPROVED: {
      label: "Approved",
      color: "text-green-700 bg-green-100",
    },
    HUMAN_REVIEW: {
      label: "Awaiting review",
      color: "text-amber-700 bg-amber-100",
    },
    REJECT_RECOMMENDED: {
      label: "Rejection recommended - awaiting moderator",
      color: "text-red-700 bg-red-100",
    },
    REJECTED: {
      label: "Not approved",
      color: "text-red-700 bg-red-100",
    },
  };

  const config = decisionConfig[decision] || {
    label: "Review update",
    color: "text-slate-700 bg-slate-100",
  };

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600">
          Review outcome:
        </span>

        <span className={`text-xs font-bold px-2 py-1 rounded ${config.color}`}>
          {config.label}
        </span>
      </div>

      {Array.isArray(data.reasons) && data.reasons.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-600 mb-1">
            Review details:
          </p>

          <ul className="list-disc pl-4 space-y-1">
            {data.reasons.map((reason, index) => (
              <li key={index} className="text-xs text-slate-600">
                {reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

// ==========================================
// Navbar Component
// ==========================================

export const Navbar: React.FC = () => {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchPeople, setSearchPeople] = useState<any[]>([]);
  const [searchPosts, setSearchPosts] = useState<any[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  // ==========================================
  // Load Unread Notification Count
  // ==========================================

  const loadUnreadCount = async () => {
    try {
      const count = await api.getUnreadNotificationCount();
      setUnreadCount(count);
    } catch (error) {
      console.error("Failed to load notification count:", error);
    }
  };

  // ==========================================
  // Load Unread Messages
  // ==========================================

  const loadUnreadMessages = async () => {
    try {
      const conversations = await api.getConversations();

      const total = conversations.reduce(
        (sum, conversation) => sum + Number(conversation.unread_count || 0),
        0,
      );

      setUnreadMessages(total);
    } catch (error) {
      console.error("Failed to load unread messages:", error);
    }
  };

  // ==========================================
  // Load Notification Dropdown
  // ==========================================

  const loadNotificationDropdown = async () => {
    try {
      const data = await api.getNotifications();

      setNotifications(data.slice(0, 8) as AppNotification[]);

      await loadUnreadCount();
    } catch (error) {
      console.error("Failed to load notifications:", error);
    }
  };

  // ==========================================
  // Refresh Notification and Message Badges
  // ==========================================

  useEffect(() => {
    const refresh = async () => {
      await Promise.all([loadUnreadCount(), loadUnreadMessages()]);

      if (notificationsOpen) {
        try {
          const data = await api.getNotifications();

          setNotifications(data.slice(0, 8) as AppNotification[]);
        } catch (error) {
          console.error("Failed to refresh notifications:", error);
        }
      }
    };

    refresh();

    const interval = window.setInterval(refresh, 5000);

    return () => window.clearInterval(interval);
  }, [notificationsOpen]);

  // ==========================================
  // Handle Notification Click
  // ==========================================

  const handleNotificationClick = async (notification: AppNotification) => {
    try {
      if (Number(notification.is_read) === 0) {
        await api.markNotificationRead(notification.id);

        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notification.id ? { ...item, is_read: 1 } : item,
          ),
        );

        setUnreadCount((prev) => Math.max(0, prev - 1));
      }

      setNotificationsOpen(false);

      if (notification.post_id) {
        navigate(`/post/${notification.post_id}`);
      }
    } catch (error) {
      console.error("Failed to open notification:", error);
    }
  };

  // ==========================================
  // Mark All Notifications Read
  // ==========================================

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();

      setNotifications((prev) =>
        prev.map((item) => ({
          ...item,
          is_read: 1,
        })),
      );

      setUnreadCount(0);
    } catch (error) {
      console.error("Failed to mark notifications as read:", error);
    }
  };

  // ==========================================
  // Search
  // ==========================================

  // ==========================================
  // Navbar Live Search Suggestions
  // ==========================================

  useEffect(() => {
    const query = searchQuery.trim();

    if (query.length < 2) {
      setSearchPeople([]);
      setSearchPosts([]);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      setSearchLoading(true);

      const [peopleResult, postsResult] = await Promise.allSettled([
        api.searchUsers(query),
        api.getPosts({ search: query }),
      ]);

      if (cancelled) return;

      if (peopleResult.status === "fulfilled") {
        setSearchPeople(peopleResult.value.slice(0, 4));
      } else {
        console.error("Navbar people search failed:", peopleResult.reason);
        setSearchPeople([]);
      }

      if (postsResult.status === "fulfilled") {
        setSearchPosts(
          postsResult.value
            .filter((post: any) => !post.status || post.status === "PUBLISHED")
            .slice(0, 4),
        );
      } else {
        console.error("Navbar post search failed:", postsResult.reason);
        setSearchPosts([]);
      }

      setSearchLoading(false);
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();

    const query = searchQuery.trim();

    if (query) {
      setShowSearchSuggestions(false);

      navigate(`/explore?search=${encodeURIComponent(query)}`);
    }
  };

  // ==========================================
  // Render
  // ==========================================

  return (
    <header className="sticky top-0 z-50 bg-[#0b1a3c] text-white border-b border-slate-800 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <Link to="/feed" className="flex items-center shrink-0">
          <img
            src="/chathive/assets/images/DIUNOTEBOOK%20Orbit%20Book%20Logo.png"
            alt="DIUNOTEBOOK"
            className="w-[250px] object-contain"
          />
        </Link>

        {/* Search Bar */}
        {/* Search Bar */}
        <div className="flex-1 max-w-xl mx-2">
          <form onSubmit={handleSearch} className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-cyan-400">
              <Search className="w-4 h-4" />
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSearchSuggestions(true);
              }}
              onFocus={() => setShowSearchSuggestions(true)}
              placeholder="Search people, posts, courses..."
              className="w-full pl-9 pr-12 py-2 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-cyan-400 text-xs text-white placeholder-slate-400 focus:outline-none transition-all"
            />

            {/* Live Suggestions Dropdown */}
            {showSearchSuggestions && searchQuery.trim().length >= 2 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-[100] text-slate-800">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">
                    Live Suggestions
                  </span>

                  {searchLoading && (
                    <span className="text-xs text-blue-600 animate-pulse">
                      Searching...
                    </span>
                  )}
                </div>

                {!searchLoading && (
                  <>
                    {/* People */}
                    {searchPeople.length > 0 && (
                      <div>
                        <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          People
                        </p>

                        {searchPeople.map((person) => (
                          <Link
                            key={person.id}
                            to={`/profile/${person.id}`}
                            onClick={() => setShowSearchSuggestions(false)}
                            className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors"
                          >
                            <img
                              src={person.avatar_url || "/default-avatar.svg"}
                              alt=""
                              className="w-9 h-9 rounded-full object-cover"
                            />

                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold truncate">
                                {person.name}
                              </p>

                              <p className="text-xs text-slate-500 truncate">
                                {person.department || "DIU Student"}
                                {person.batch ? ` • Batch ${person.batch}` : ""}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* Posts */}
                    {searchPosts.length > 0 && (
                      <div>
                        <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Posts
                        </p>

                        {searchPosts.map((post) => (
                          <Link
                            key={post.id}
                            to={`/post/${post.id}`}
                            onClick={() => setShowSearchSuggestions(false)}
                            className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors"
                          >
                            <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-blue-600" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold truncate">
                                {post.title}
                              </p>

                              <p className="text-xs text-slate-500 truncate">
                                {post.author?.name || "DIU Student"}
                                {" • "}
                                {post.type || "Post"}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* No Results */}
                    {searchPeople.length === 0 && searchPosts.length === 0 && (
                      <div className="px-4 py-5 text-center">
                        <p className="text-xs text-slate-500">
                          No suggestions found.
                        </p>
                      </div>
                    )}

                    {/* See All */}
                    <button
                      type="submit"
                      className="w-full px-4 py-3 border-t border-slate-100 text-xs font-bold text-blue-600 hover:bg-blue-50"
                    >
                      See all search results →
                    </button>
                  </>
                )}
              </div>
            )}

            <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
              <span className="text-[10px] text-slate-400 bg-slate-700/60 px-1.5 py-0.5 rounded border border-slate-600/60 font-mono">
                Ctrl+K
              </span>
            </div>
          </form>
        </div>

        {/* Right User Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => {
                const nextState = !notificationsOpen;

                setNotificationsOpen(nextState);

                if (nextState) {
                  loadNotificationDropdown();
                }
              }}
              className="relative p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />

              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-[#0b1a3c]">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 top-12 z-50 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800">
                {/* Notification Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                  <h3 className="font-bold text-slate-900">Notifications</h3>

                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {/* Notification List */}
                <div className="max-h-96 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-10 text-center text-sm text-slate-500">
                      <Bell className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      No notifications yet
                    </div>
                  ) : (
                    notifications.map((notification) => (
                      <button
                        key={notification.id}
                        onClick={() => handleNotificationClick(notification)}
                        className={`w-full flex items-start gap-3 p-4 text-left hover:bg-slate-50 border-b border-slate-100 ${
                          Number(notification.is_read) === 0
                            ? "bg-blue-50/60"
                            : ""
                        }`}
                      >
                        {/* Notification Icon */}
                        <div className="w-9 h-9 shrink-0 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                          {notification.type === "COMMENT" ? (
                            <MessageCircle className="w-4 h-4" />
                          ) : notification.type === "REPLY" ? (
                            <CornerDownRight className="w-4 h-4" />
                          ) : (
                            <ThumbsUp className="w-4 h-4" />
                          )}
                        </div>

                        {/* Notification Content */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-slate-700">
                            <span className="font-semibold">
                              {notification.actor_name || "Someone"}
                            </span>{" "}
                            {notification.message}
                          </p>

                          <p className="text-xs text-slate-400 mt-1">
                            {new Date(notification.created_at).toLocaleString()}
                          </p>
                        </div>

                        {/* Unread Indicator */}
                        {Number(notification.is_read) === 0 && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 mt-2 shrink-0" />
                        )}
                      </button>
                    ))
                  )}
                </div>

                {/* View All */}
                <Link
                  to="/notifications"
                  onClick={() => setNotificationsOpen(false)}
                  className="block text-center py-3 text-sm font-semibold text-blue-600 hover:bg-slate-50 border-t border-slate-100"
                >
                  View all notifications
                </Link>
              </div>
            )}
          </div>

          {/* Messages */}
          <button
            onClick={() => navigate("/messages")}
            className="relative p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title={
              unreadMessages > 0
                ? `${unreadMessages} unread messages`
                : "Messages"
            }
          >
            <MessageSquare className="w-5 h-5" />

            {unreadMessages > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-[#0b1a3c]">
                {unreadMessages > 99 ? "99+" : unreadMessages}
              </span>
            )}
          </button>

          {/* User Profile Dropdown */}
          <div className="relative">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-2 pl-2 border-l border-slate-700 cursor-pointer group focus:outline-none"
            >
              <img
                src={user?.avatar_url || "/default-avatar.svg"}
                alt={user?.name || "User"}
                className="w-8 h-8 rounded-full object-cover ring-2 ring-cyan-400/50 group-hover:ring-cyan-400 transition-all"
              />

              <span className="text-xs font-semibold text-slate-200 group-hover:text-cyan-300 hidden md:inline">
                {user ? user.name.split(" ")[0] : "Munna"}
              </span>
            </button>

            {dropdownOpen && (
              <div
                className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 z-50 text-slate-800 animate-in fade-in zoom-in-95 duration-150"
                onClick={() => setDropdownOpen(false)}
              >
                {/* User Information */}
                <div className="px-4 py-2.5 border-b border-slate-100">
                  <p className="font-bold text-xs text-slate-900 truncate">
                    {user?.name || "Nabiul Hasan Munna"}
                  </p>

                  <p className="text-[11px] text-slate-400 truncate">
                    {user?.email || "student@diu.edu.bd"}
                  </p>

                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                      {user?.role || "STUDENT"}
                    </span>

                    <span className="text-[11px] font-bold text-amber-600">
                      ★ {user?.knowledge_points ?? 0} pts
                    </span>
                  </div>
                </div>

                {/* Profile Links */}
                <div className="py-1 text-xs font-semibold text-slate-600">
                  <Link
                    to="/profile/me"
                    className="flex items-center gap-2.5 px-4 py-2 hover:bg-slate-50 hover:text-blue-600"
                  >
                    <UserIcon className="w-4 h-4 text-slate-400" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    to="/getrewards"
                    className="flex items-center gap-2.5 px-4 py-2 hover:bg-amber-50 hover:text-amber-600"
                  >
                    <Gift className="w-4 h-4 text-amber-500" />
                    <span>Use Your Points</span>
                  </Link>

                  <Link
                    to="/settings/violations"
                    className="flex items-center gap-2.5 px-4 py-2 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <span>Violation History</span>
                  </Link>
                  <Link
                    to="/settings/general"
                    className="flex items-center gap-2.5 px-4 py-2 hover:bg-slate-50 hover:text-blue-600"
                  >
                    <Settings className="w-4 h-4 text-slate-400" />
                    <span>Settings</span>
                  </Link>

                  <Link
                    to="/saved"
                    className="flex items-center gap-2.5 px-4 py-2 hover:bg-slate-50 hover:text-blue-600"
                  >
                    <Bookmark className="w-4 h-4 text-slate-400" />
                    <span>Saved Resources</span>
                  </Link>

                  {isAdmin && (
                    <Link
                      to="/admin"
                      className="flex items-center gap-2.5 px-4 py-2 hover:bg-blue-50 hover:text-blue-700 text-blue-600 font-bold"
                    >
                      <Shield className="w-4 h-4 text-blue-600" />
                      <span>Admin Dashboard</span>
                    </Link>
                  )}
                </div>

                {/* Logout */}
                <div className="pt-1 border-t border-slate-100">
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 text-left transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
