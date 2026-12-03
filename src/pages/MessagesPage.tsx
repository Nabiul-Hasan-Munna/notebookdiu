
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import './messages-chathive.css';
import { useAuth } from '../context/AuthContext';
import {
  api,
  DirectConversation,
  DirectMessage,
  MessageStudent,
  Notification,
} from '../services/api';

function formatFileSize(size: number | null) {
  if (!size) return '';
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessagesPage() {
  const { user, logout } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const [templateHtml, setTemplateHtml] = useState('');
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !templateHtml) return;

    const displayName = user?.name?.trim() || 'User';
    const email = user?.email || '';
    const avatar = user?.avatar_url ||
      '/chathive/assets/images/avatar/1.png';

    root.querySelectorAll<HTMLElement>(
      '[data-chx-current-user-name]'
    ).forEach(element => {
      element.textContent = displayName;
    });

    root.querySelectorAll<HTMLElement>(
      '[data-chx-current-user-email]'
    ).forEach(element => {
      element.textContent = email;
    });

    root.querySelectorAll<HTMLImageElement>(
      '[data-chx-current-user-avatar]'
    ).forEach(element => {
      element.src = avatar;
    });

    const profileLink = root.querySelector<HTMLAnchorElement>(
      '[data-chx-profile-link]'
    );

    if (profileLink) {
      profileLink.href = user ? `/profile/${user.id}` : '/login';
    }
  }, [templateHtml, user]);

  const [conversationSearch, setConversationSearch] = useState('');
  const [attachmentPreviews, setAttachmentPreviews] = useState<Record<number, string>>({});

  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [selected, setSelected] = useState<DirectConversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [students, setStudents] = useState<MessageStudent[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [otherIsTyping, setOtherIsTyping] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [searching, setSearching] = useState(false);
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);
  const showToast = (value: string) => { setToast(value); if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current); toastTimerRef.current = window.setTimeout(() => setToast(''), 2800); };
  useEffect(() => () => { if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current); }, []);
  // Load notifications and refresh every 10 seconds.
useEffect(() => {
  const loadNotifications = async () => {
    try {
      const [items, count] = await Promise.all([
        api.getNotifications(),
        api.getUnreadNotificationCount(),
      ]);

      setNotifications(items);
      setUnreadNotificationCount(count);
    } catch (err) {
      console.error('Could not load notifications:', err);
    }
  };

  void loadNotifications();

  const timer = window.setInterval(() => {
    void loadNotifications();
  }, 10000);

  return () => window.clearInterval(timer);
}, []);
  // Load the original Chathive scripts only after its HTML has been mounted.
  // This preserves the template's Bootstrap dropdowns, offcanvas, navigation,
  // theme controls, tooltips and chat-specific behavior inside the React page.

  useEffect(() => {
  if (!rootRef.current || !templateHtml) return;

  const root = rootRef.current;
  const list = root.querySelector<HTMLElement>('[data-chx-notification-list]');
  const badge = root.querySelector<HTMLElement>('[data-chx-unread-badge]');
  const heading = root.querySelector<HTMLElement>('[data-chx-unread-heading]');

  if (!list) return;

  if (badge) {
    badge.textContent = String(unreadNotificationCount);
    badge.style.display = unreadNotificationCount > 0 ? '' : 'none';
  }

  if (heading) {
    heading.textContent = String(unreadNotificationCount);
    heading.style.display = unreadNotificationCount > 0 ? '' : 'none';
  }

  if (notifications.length === 0) {
    list.innerHTML = `
      <li class="list-group-item text-center text-muted py-4">
        <i class="fi fi-rr-bell fs-3 d-block mb-2"></i>
        No notifications yet
      </li>`;
    return;
  }

  list.innerHTML = notifications.map(item => {
    const actor = escapeHtml(item.actor_name || 'Someone');
    const messageText = escapeHtml(item.message);
    const avatar = item.actor_avatar
      ? `<img src="${escapeHtml(item.actor_avatar)}" alt="" class="img-fluid"/>`
      : `<i class="fi fi-rr-user fs-4"></i>`;

    const date = new Date(item.created_at);
    const elapsed = Math.max(0, Date.now() - date.getTime());
    const minutes = Math.floor(elapsed / 60000);

    const timeText = Number.isNaN(date.getTime())
      ? ''
      : minutes < 1 ? 'Just now'
      : minutes < 60 ? `${minutes} mins ago`
      : minutes < 1440 ? `${Math.floor(minutes / 60)} hours ago`
      : `${Math.floor(minutes / 1440)} days ago`;

    const unread = Number(item.is_read) === 0;

    return `
      <li class="chathive-notifications-item list-group-item border-bottom-0 d-flex gap-3 ${unread ? 'bg-light' : ''}">
        <div class="avatar avatar-md rounded-circle flex-shrink-0">
          ${avatar}
        </div>

        <div class="flex-grow-1">
          <a href="javascript:void(0);"
             class="fw-normal font-body text-muted text-truncate-2"
             data-chx-notification-open="${item.id}">
            <span class="fw-semibold text-dark">${actor}</span>
            ${messageText}
          </a>

          <div class="fs-12 fw-medium text-muted mt-2">${timeText}</div>

          <div class="chathive-notifications-action d-flex align-items-center gap-1 mt-2">
            ${unread ? `
              <button type="button"
                class="btn btn-icon btn-icon-xs btn-soft-success rounded-circle"
                data-chx-notification-read="${item.id}"
                title="Mark as Read">
                <i class="fi fi-br-check fs-8"></i>
              </button>` : ''}

            <button type="button"
              class="btn btn-icon btn-icon-xs btn-soft-danger rounded-circle"
              data-chx-notification-delete="${item.id}"
              title="Remove">
              <i class="fi fi-rr-cross-small fs-12"></i>
            </button>
          </div>
        </div>
      </li>`;
  }).join('');
}, [templateHtml, notifications, unreadNotificationCount]);



  useEffect(() => {
    if (!templateHtml) return;
    let cancelled = false;

    const loadScript = (src: string, marker: string) => new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[data-${marker}]`);
      if (existing?.dataset.loaded === 'true') { resolve(); return; }
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Could not load ${src}`)), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.setAttribute(`data-${marker}`, 'true');
      script.onload = () => { script.dataset.loaded = 'true'; resolve(); };
      script.onerror = () => reject(new Error(`Could not load ${src}`));
      document.body.appendChild(script);
    });

    const initializeTemplate = async () => {
      try {
        await loadScript('/chathive/assets/js/vendors.min.js', 'chathive-vendors');
        await loadScript('/chathive/assets/js/color-modes.min.js', 'chathive-colormodes');
        await loadScript('/chathive/assets/vendors/select2/js/select2.full.min.js', 'chathive-select2');
        await loadScript('/chathive/assets/vendors/glightbox/js/glightbox.min.js', 'chathive-glightbox');
        await loadScript('/chathive/assets/js/plugins/select2-active.min.js', 'chathive-select2-active');
        await loadScript('/chathive/assets/js/common-init.min.js', 'chathive-common');
        await loadScript('/chathive/assets/js/apps/chat/chat-personal.min.js', 'chathive-chat-personal');
        if (!cancelled) window.dispatchEvent(new Event('DOMContentLoaded'));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not initialize Chathive assets.');
      }
    };

    void initializeTemplate();
    return () => { cancelled = true; };
  }, [templateHtml]);

  useEffect(() => {
    let cancelled = false;
    fetch('/chathive/personal-chat-template.html')
      .then(response => {
        if (!response.ok) throw new Error('Chathive template could not be loaded.');
        return response.text();
      })
      .then(html => { if (!cancelled) setTemplateHtml(html); })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not load chat template.'));
    return () => { cancelled = true; };
  }, []);

  const typingTimeoutRef = useRef<number | null>(null);

  const [replyingTo, setReplyingTo] =
  useState<DirectMessage | null>(null);

const [deletingMessageId, setDeletingMessageId] =
  useState<number | null>(null);

  const clearTypingTimeout = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  };

  const loadConversations = async () => {
    try {
      const data = await api.getConversations();
      setConversations(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load conversations'
      );
    } finally {
      setLoading(false);
    }
  };


  // Load conversations and refresh the list.
  useEffect(() => {
    void loadConversations();

    const timer = window.setInterval(() => {
      void loadConversations();
    }, 10000);

    return () => window.clearInterval(timer);
  }, []);

  // Load messages when the selected conversation changes.
  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }

    const conversationId = selected.id;
    let cancelled = false;

    const refreshMessages = async (showLoader = false) => {
      if (showLoader) setMessagesLoading(true);

      try {
        const data = await api.getConversationMessages(conversationId);

        if (!cancelled) {
          setMessages(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Could not load messages'
          );
        }
      } finally {
        if (!cancelled && showLoader) {
          setMessagesLoading(false);
        }
      }
    };

    void refreshMessages(true);

    const timer = window.setInterval(() => {
      void refreshMessages();
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selected?.id]);

  // Check whether the other student is typing.
  useEffect(() => {
    if (!selected) {
      setOtherIsTyping(false);
      return;
    }

    const conversationId = selected.id;
    let cancelled = false;

    const checkTyping = async () => {
      try {
        const status = await api.getTypingStatus(conversationId);

        if (!cancelled) {
          setOtherIsTyping(status);
        }
      } catch {
        if (!cancelled) {
          setOtherIsTyping(false);
        }
      }
    };

    void checkTyping();

    const timer = window.setInterval(() => {
      void checkTyping();
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      setOtherIsTyping(false);

      clearTypingTimeout();

      // Stop typing status for the previous conversation.
      void api.setTypingStatus(conversationId, false).catch(() => {});
    };
  }, [selected?.id]);

const imageAttachmentKey = messages
  .flatMap(item => item.attachments || [])
  .filter(
    file =>
      file.file_type?.startsWith('image/') &&
      Number(file.is_expired) !== 1
  )
  .map(file => file.id)
  .join(',');

  useEffect(() => {
    if (!imageAttachmentKey) { setAttachmentPreviews({}); return; }
    let cancelled = false;
    const createdUrls: string[] = [];
    const imageFiles = messages
  .flatMap(item => item.attachments || [])
  .filter(
    file =>
      file.file_type?.startsWith('image/') &&
      Number(file.is_expired) !== 1
  );
    const load = async () => {
      const entries = await Promise.all(imageFiles.map(async file => {
        try {
          const token = localStorage.getItem('universe_token');
          const response = await fetch(`/api/messages/attachments/${file.id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
          if (!response.ok) return null;
          const url = URL.createObjectURL(await response.blob());
          createdUrls.push(url);
          return [file.id, url] as const;
        } catch { return null; }
      }));
      if (!cancelled) setAttachmentPreviews(Object.fromEntries(entries.filter(Boolean) as Array<readonly [number, string]>));
    };
    void load();
    return () => { cancelled = true; createdUrls.forEach(url => URL.revokeObjectURL(url)); };
  }, [imageAttachmentKey]);


  // Search students.
  useEffect(() => {
    if (!showNewMessage || search.trim().length < 2) {
      setStudents([]);
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      setSearching(true);

      try {
        const results = await api.searchMessageStudents(search.trim());

        if (!cancelled) {
          setStudents(results);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Student search failed'
          );
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search, showNewMessage]);

  const openConversation = (conversation: DirectConversation) => {
    clearTypingTimeout();

    setSelected(conversation);
    setShowNewMessage(false);
    setSearch('');
    setMessage('');
    setReplyingTo(null);
    setError('');
    setSelectedFiles([]);
  };

  // Start a new conversation.
  const startConversation = async (student: MessageStudent) => {
    try {
      setError('');

      const conversationId = await api.createConversation(student.id);
      const updated = await api.getConversations();

      setConversations(updated);

      let conversation = updated.find(
        item => item.id === conversationId
      );

      if (!conversation) {
        conversation = {
          id: conversationId,
          type: 'DIRECT',
          other_user_id: student.id,
          other_user_name: student.name,
          other_user_email: student.email,
          other_student_id: student.student_id,
          other_user_department: student.department,
          other_user_batch: student.batch,
          other_user_avatar: student.avatar_url,
          unread_count: 0
        };
      }

      clearTypingTimeout();

      setSelected(conversation);
      setShowNewMessage(false);
      setSearch('');
      setMessage('');
      setReplyingTo(null);
      setSelectedFiles([]);
      setError('');
      const modal = document.getElementById('chathive-invite-people');
      const modalApi = (window as unknown as { bootstrap?: { Modal?: { getOrCreateInstance: (el: Element) => { hide: () => void } } } }).bootstrap?.Modal;
      if (modal && modalApi) modalApi.getOrCreateInstance(modal).hide();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start conversation'
      );
    }
  };

  // Handle attachment selection.
 // Handle attachment selection.
const handleFileSelection = (
  event: ChangeEvent<HTMLInputElement>
) => {
  const files = Array.from(event.target.files || []);
  const maxSize = 2 * 1024 * 1024;
  const maxFiles = 5;

  if (selectedFiles.length + files.length > maxFiles) {
    setError('You can attach a maximum of 5 files per message.');
    event.target.value = '';
    return;
  }

  const oversizedFile = files.find(file => file.size > maxSize);

  if (oversizedFile) {
    setError(
      `"${oversizedFile.name}" exceeds the 2 MB file size limit.`
    );
    event.target.value = '';
    return;
  }

  setSelectedFiles(previous => [...previous, ...files]);
  setError('');
  event.target.value = '';
};

  // Update typing status while composing a message.
  const updateTyping = (value: string) => {
    setMessage(value);

    if (!selected) return;

    const conversationId = selected.id;

    clearTypingTimeout();

    if (!value.trim()) {
      void api.setTypingStatus(conversationId, false).catch(() => {});
      return;
    }

    void api.setTypingStatus(conversationId, true).catch(() => {});

    typingTimeoutRef.current = window.setTimeout(() => {
      void api.setTypingStatus(conversationId, false).catch(() => {});
      typingTimeoutRef.current = null;
    }, 3000);
  };

  // Remove a selected attachment.
  const removeSelectedFile = (index: number) => {
    setSelectedFiles(previous =>
      previous.filter((_, i) => i !== index)
    );
  };

  // Send message.
  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();

    const body = message.trim();

    if (
      (!body && selectedFiles.length === 0) ||
      !selected ||
      sending
    ) {
      return;
    }

    const conversationId = selected.id;

    setSending(true);
    setError('');

    clearTypingTimeout();

    // Immediately stop the typing indicator when sending.
    void api.setTypingStatus(conversationId, false).catch(() => {});

    try {
      const sent = await api.sendDirectMessage(
  conversationId,
  body,
  selectedFiles,
  replyingTo?.id ?? null
);

      setMessages(previous => {
        if (previous.some(item => item.id === sent.id)) {
          return previous;
        }

        return [...previous, sent];
      });

      setMessage('');
      setSelectedFiles([]);

      setReplyingTo(null);

      void loadConversations();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Message could not be sent'
      );
    } finally {
      setSending(false);
    }
  };

  // Reply to a message.
const replyToMessage = (item: DirectMessage) => {
  setReplyingTo(item);
  };

// Cancel reply.
const cancelReply = () => {
  setReplyingTo(null);
};

// Permanently delete your own message.
const deleteMessage = async (item: DirectMessage) => {
  if (!isMine(item.sender_id)) {
    setError('You can only delete your own messages.');
    return;
  }

  const confirmed = window.confirm(
    'Permanently delete this message for both participants? This action cannot be undone.'
  );

  if (!confirmed) return;

  setDeletingMessageId(item.id);
  setError('');

  try {
    await api.deleteDirectMessage(item.id);

    setMessages(previous =>
      previous.filter(message => message.id !== item.id)
    );

    if (replyingTo?.id === item.id) {
      setReplyingTo(null);
    }


    await loadConversations();
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : 'Could not delete message.'
    );
  } finally {
    setDeletingMessageId(null);
  }
};

  const formatTime = (value?: string | null) => {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatDateLabel = (value: string) => {
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date();

    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return 'Today';

    if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    }

    return date.toLocaleDateString([], {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  const isMine = (senderId: number) => {
    return Number(senderId) === Number(user?.id);
  };

  const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char] || char));

  const avatarHtml = (url?: string | null, size = 'avatar-lg') =>
  `<div class="avatar ${size} flex-shrink-0"><img src="${escapeHtml(url || '/default-avatar.svg')}" alt="" class="img-fluid" /></div>`;

  const renderConversationList = () => {
    const root = rootRef.current?.querySelector<HTMLElement>('[data-chx-slot="conversations"]');
    if (!root) return;
    const filtered = conversations.filter(item =>
      `${item.other_user_name} ${item.last_message || ''} ${item.other_student_id || ''}`
        .toLowerCase().includes(conversationSearch.toLowerCase())
    );
    if (loading) {
      root.innerHTML = '<div class="text-center text-muted py-5"><span class="spinner-border spinner-border-sm me-2"></span>Loading conversations...</div>';
      return;
    }
    if (!filtered.length) {
      root.innerHTML = `<div class="text-center text-muted py-5 px-3"><i class="fi fi-rr-comment-alt fs-2 d-block mb-3"></i><p class="mb-1">${conversations.length ? 'No matching conversations' : 'No conversations yet'}</p><small>Start a private conversation with another student</small></div>`;
      return;
    }
    root.innerHTML = filtered.map(item => `
      <button type="button" data-chx-conversation-id="${item.id}" 
      class="list-group-item list-group-item-action border-bottom-0 d-flex align-items-center gap-3 px-3 rounded-2 text-start ${selected?.id === item.id ? 'active' : ''}">
        <div class="d-flex align-items-center gap-3 min-w-0 flex-grow-1">
          ${avatarHtml(item.other_user_avatar)}
          <div class="flex-grow-1 min-w-0">
            <h6 class="fw-semibold mb-1 text-truncate">${escapeHtml(item.other_user_name)}</h6>
            <span class="fw-normal text-muted text-truncate-1 d-block">${escapeHtml(item.last_message || 'Start a conversation')}</span>
          </div>
        </div>
        <div class="text-end ms-auto flex-shrink-0">
          <div class="fs-12 fw-normal text-nowrap text-muted">${escapeHtml(formatTime(item.last_message_at))}</div>
          ${item.unread_count > 0 ? `<div class="badge bg-warning-subtle text-warning mt-2">${item.unread_count}</div>` : ''}
        </div>
      </button>`).join('');
  };

  const renderChatHeader = () => {
    const root = rootRef.current?.querySelector<HTMLElement>('[data-chx-slot="chat-header"]');
    const wrapper = root?.closest<HTMLElement>('.chathive-content-header');
    if (!root || !wrapper) return;
    if (!selected) {
      wrapper.classList.add('d-none');
      root.innerHTML = '';
      return;
    }
    wrapper.classList.remove('d-none');
    root.innerHTML = `
      <div class="page-header-left hstack gap-4 min-w-0">
        <button type="button" class="btn btn-icon btn-light d-xl-none" data-chx-action="back"><i class="fi fi-rr-angle-left"></i></button>
        <a class="d-flex align-items-center justify-content-center gap-3 min-w-0" href="javascript:void(0);" data-chx-action="profile">
          ${avatarHtml(selected.other_user_avatar)}
          <div class="d-none d-sm-block min-w-0">
            <div class="mb-1 fw-semibold fs-14 text-truncate">${escapeHtml(selected.other_user_name)}</div>
            <div class="typing ${otherIsTyping ? 'text-success fst-italic' : 'text-muted'}"><span class="fs-12 fw-medium">${otherIsTyping ? 'Typing' : escapeHtml(selected.other_student_id || 'UniverseDIU student')}</span>${otherIsTyping ? '<span class="wave ms-2"><span class="dot wd-3 ht-3 bg-success"></span><span class="dot wd-3 ht-3 bg-success"></span><span class="dot wd-3 ht-3 bg-success"></span></span>' : ''}</div>
          </div>
        </a>
      </div>
      <div class="page-header-right ms-auto"><div class="d-flex align-items-center justify-content-center"><div class="hstack gap-1">
        <button type="button" class="btn btn-sm btn-icon btn-light" data-chx-unsupported="Voice calls"><i class="fi fi-rr-phone-call"></i></button>
        <button type="button" class="btn btn-sm btn-icon btn-light" data-chx-unsupported="Video calls"><i class="fi fi-rr-video-plus"></i></button>
        <button type="button" class="btn btn-sm btn-icon btn-light" data-bs-toggle="offcanvas" data-bs-target="#offcanvasPersonalChat"><i class="fi fi-rr-info"></i></button>
        <button type="button" class="btn btn-sm btn-icon btn-light" data-chx-unsupported="Starred messages"><i class="fi fi-rr-star"></i></button>
        <div class="dropdown"><button type="button" class="btn btn-sm btn-icon btn-light" data-bs-toggle="dropdown"><i class="fi fi-rr-menu-dots-vertical"></i></button><ul class="dropdown-menu dropdown-menu-end"><li><button class="dropdown-item" data-chx-unsupported="Starred messages">Add to Favorite</button></li><li><button class="dropdown-item" data-chx-unsupported="Mute notifications">Mute Notifications</button></li><li><button class="dropdown-item" data-chx-unsupported="Archive">Archive</button></li></ul></div>
      </div></div></div>`;
  };

  const renderMessages = () => {
    const previousWrapper = rootRef.current?.querySelector<HTMLElement>('.chathive-content-body');
const wasAtBottom = previousWrapper
  ? previousWrapper.scrollHeight - previousWrapper.scrollTop - previousWrapper.clientHeight < 100
  : true;
const previousScrollTop = previousWrapper?.scrollTop ?? 0;
    const root = rootRef.current?.querySelector<HTMLElement>('[data-chx-slot="messages"]');
    const wrapper = root?.closest<HTMLElement>('.chathive-content-body');
    if (!root || !wrapper) return;
    if (!selected) {
      root.innerHTML = `<div class="d-flex flex-column align-items-center justify-content-center text-center h-100 py-5"><div class="avatar avatar-xxl rounded bg-body-tertiary d-flex align-items-center justify-content-center"><i class="fi fi-rr-comment-alt fs-2"></i></div><h3 class="mt-4">Your messages</h3><p class="text-muted" style="max-width:420px">Select a conversation or start a new one to message another student privately.</p><button type="button" class="btn btn-primary rounded-pill px-4" data-chx-open-new><i class="fi fi-rr-plus me-2"></i>New message</button></div>`;
      return;
    }
    if (messagesLoading) {
      root.innerHTML = '<div class="text-center text-muted py-5"><span class="spinner-border spinner-border-sm me-2"></span>Loading messages...</div>';
      return;
    }
    if (!messages.length) {
      root.innerHTML = `<div class="d-flex flex-column align-items-center justify-content-center text-center h-100 py-5"><div class="avatar avatar-xxl rounded bg-body-tertiary d-flex align-items-center justify-content-center"><i class="fi fi-rr-comment-alt fs-2"></i></div><h4 class="mt-4">Start the conversation</h4><p class="text-muted">Send your first private message to ${escapeHtml(selected.other_user_name)}.</p></div>`;
      return;
    }
    root.innerHTML = `<div class="chx-message-stream w-100">${messages.map((item,index) => {
      const date = new Date(item.created_at);
      const prev = index ? new Date(messages[index - 1].created_at) : null;
      const mine = isMine(item.sender_id);
      const day = (!prev || date.toDateString() !== prev.toDateString()) ? `<div class="chathive-chat-date"><span>${escapeHtml(formatDateLabel(item.created_at))}</span></div>` : '';
      const reply = item.reply_to_message_id ? `<div class="rounded border-start border-3 p-2 mb-2 bg-body-tertiary small"><strong>${escapeHtml(item.reply_to_sender_name || 'Reply')}</strong><div class="text-muted text-truncate">${escapeHtml(item.reply_to_body || 'Original message unavailable')}</div></div>` : '';
      
      const files = (item.attachments || []).map(file => {
  if (Number(file.is_expired) === 1) {
    return `
      <div class="d-flex align-items-center gap-3 border rounded p-3 mt-2 bg-body-tertiary">
        <i class="fi fi-rr-file fs-4 text-muted"></i>
        <div class="min-w-0 flex-grow-1">
          <div class="small fw-semibold text-truncate">
            ${escapeHtml(file.file_name)}
          </div>
          <small class="text-danger">
            <i class="fi fi-rr-clock me-1"></i>
            Attachment expired
          </small>
        </div>
        <span class="badge bg-secondary">Expired</span>
      </div>
    `;
  }

  return `
    ${attachmentPreviews[file.id] && file.file_type?.startsWith('image/')
      ? `<a class="d-block mb-2" href="${escapeHtml(attachmentPreviews[file.id])}" target="_blank" rel="noreferrer">
          <img src="${escapeHtml(attachmentPreviews[file.id])}" alt="${escapeHtml(file.file_name)}" class="img-fluid rounded" style="max-height:240px;object-fit:contain" />
        </a>`
      : ''
    }
    <div class="d-flex align-items-center gap-3 border rounded p-3 mt-2">
      <i class="fi fi-rr-file fs-4"></i>
      <div class="min-w-0 flex-grow-1">
        <div class="small fw-semibold text-truncate">
          ${escapeHtml(file.file_name)}
        </div>
        <small class="text-muted">
          ${escapeHtml(formatFileSize(file.file_size))}
        </small>
      </div>
      <button type="button" class="btn btn-icon btn-light"
        data-chx-download-attachment="${file.id}" title="Download">
        <i class="fi fi-rr-download"></i>
      </button>
    </div>
  `;
}).join('');

      return `${day}<div class="chathive-chat-wrapper max-wd-600 d-flex align-items-end gap-3 mb-16 ${mine ? 'flex-row-reverse ms-auto chathive-chat-reply' : ''}">
        ${avatarHtml(mine ? null : selected.other_user_avatar)}
        <div class="chathive-chat-items w-100">
          ${reply}
          <div class="chathive-chat-item d-flex align-items-center mb-2 ${mine ? 'flex-row-reverse' : ''}">
            <div class="chathive-chat-text p-3 rounded bg-body-tertiary text-dark">${item.body ? `<p class="mb-0 text-break">${escapeHtml(item.body).replace(/\n/g,'<br>')}</p>` : ''}${files}</div>
            <div class="chathive-chat-action d-none d-sm-flex align-items-center gap-2 mx-2 ${mine ? 'flex-row-reverse' : ''}">
              <div class="btn btn-icon btn-icon-md btn-light" data-bs-toggle="tooltip" data-bs-trigger="hover" title="${escapeHtml(formatTime(item.created_at))}"><i class="fi fi-rr-time-quarter-to fs-15"></i></div>
              <div class="personal-chat-reaction"><button type="button" class="btn btn-icon btn-icon-md btn-light" data-bs-toggle="dropdown"><i class="fi fi-rr-smile fs-15"></i></button><div class="dropdown-menu rounded-pill py-2 px-2"><div class="d-flex align-items-center justify-content-center gap-3">${['social-network','hand','heart','frown','meh','smile','star'].map((icon,index) => `<button type="button" class="btn btn-link p-0 ${['text-warning','text-dark','text-danger','text-info','text-primary','text-success','text-warning'][index]}" data-chx-unsupported="Message reactions"><i class="fi fi-rr-${icon}"></i></button>`).join('')}</div></div></div>
              <div class="dropdown"><button type="button" class="btn btn-icon btn-icon-md btn-light" data-bs-toggle="dropdown"><i class="fi fi-rr-menu-dots-vertical fs-15"></i></button><ul class="dropdown-menu"><li><button type="button" class="dropdown-item" data-chx-reply="${item.id}">Reply</button></li>${mine ? `<li><button type="button" class="dropdown-item text-danger" data-chx-delete="${item.id}" ${deletingMessageId === item.id ? 'disabled' : ''}>Delete for everyone</button></li>` : ''}</ul></div>
            </div>
          </div>
          <div class="small text-muted ${mine ? 'text-end' : ''}">${escapeHtml(formatTime(item.created_at))} ${mine ? `<i class="fi fi-rr-check-double ${Number(item.is_read) === 1 ? 'text-primary' : ''}"></i>` : ''}</div>
        </div>
      </div>`;
    }).join('')}<div data-chx-bottom></div>${otherIsTyping ? `<div class="d-flex align-items-center gap-2 text-muted small py-2"><span class="spinner-grow spinner-grow-sm"></span>${escapeHtml(selected.other_user_name)} is typing...</div>` : ''}</div>`;
    if (wasAtBottom) {
  wrapper.scrollTop = wrapper.scrollHeight;
} else {
  wrapper.scrollTop = previousScrollTop;
}
  };

  const renderComposer = () => {
    const root = rootRef.current?.querySelector<HTMLElement>('[data-chx-slot="composer"]');
    const wrapper = root?.closest<HTMLElement>('.chathive-content-footer');
    if (!root || !wrapper) return;
    if (!selected) {
      wrapper.classList.add('d-none');
      root.innerHTML = '';
      return;
    }
    wrapper.classList.remove('d-none');
    root.innerHTML = `
      <div class="d-flex align-items-center gap-2 flex-shrink-0">
        <div class="dropdown d-none d-sm-block"><button type="button" class="btn btn-icon btn-light" data-bs-toggle="dropdown"><i class="fi fi-rr-plus"></i></button><ul class="dropdown-menu"><li><button class="dropdown-item" data-chx-unsupported="Message templates">Save as Template</button></li><li><button class="dropdown-item" data-chx-unsupported="Message templates">Manage Template</button></li></ul></div>
        <div class="dropdown"><button type="button" class="btn btn-icon btn-light" data-bs-toggle="dropdown"><i class="fi fi-rr-clip"></i></button><ul class="dropdown-menu"><li><button class="dropdown-item" data-chx-upload="files">Upload Images</button></li><li><button class="dropdown-item" data-chx-upload="files">Upload Documents</button></li></ul></div>
        <button type="button" class="btn btn-icon btn-light d-none d-sm-inline-flex" data-chx-unsupported="Voice calls"><i class="fi fi-rr-phone-call"></i></button>
      </div>
      <form data-chx-send-form class="w-100 mx-3 position-relative chx-message-form">
        ${replyingTo ? `<div class="border-start border-3 border-primary bg-body-tertiary rounded p-2 mb-2 d-flex align-items-center justify-content-between"><div class="min-w-0"><strong class="small">Replying to ${escapeHtml(replyingTo.sender_name)}</strong><div class="small text-muted text-truncate">${escapeHtml(replyingTo.body || 'Attachment')}</div></div><button type="button" class="btn btn-sm btn-light" data-chx-cancel-reply><i class="fi fi-rr-cross"></i></button></div>` : ''}
        ${selectedFiles.length ? `<div class="d-flex flex-wrap gap-2 mb-2">${selectedFiles.map((file,index) => `<span class="badge bg-body-secondary text-body rounded-pill p-2">${escapeHtml(file.name)} <button type="button" class="btn-close ms-1" aria-label="Remove" data-chx-remove-file="${index}"></button></span>`).join('')}</div>` : ''}
        <input type="file" multiple class="d-none" data-chx-file-input accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm" />
        <div class="input-group"><input class="form-control emoji-input rounded-pill px-4" data-chx-message-input value="${escapeHtml(message)}" placeholder="Type your message here..." maxlength="5000" autocomplete="off" /><button type="button" class="btn btn-icon btn-light" data-chx-unsupported="Emoji picker"><i class="fi fi-rr-smile"></i></button></div>
        <small class="fs-12 text-muted ms-3">
  Enter to send · Up to 5 files · Maximum 2 MB per file
</small>
      </form>
      <button class="btn btn-icon btn-primary rounded-circle flex-shrink-0" type="button" data-chx-send-button ${(!message.trim() && !selectedFiles.length) || sending ? 'disabled' : ''}>${sending ? '<span class="spinner-border spinner-border-sm"></span>' : '<i class="fi fi-rr-paper-plane"></i>'}</button>`;
  };

  const renderStudentResults = () => {
    const root = rootRef.current?.querySelector<HTMLElement>('[data-chx-slot="students"]');
    if (!root) return;
    if (search.trim().length < 2) {
      root.innerHTML = '<div class="text-center text-muted py-4">Type at least 2 characters to search students.</div>';
      return;
    }
    if (searching) {
      root.innerHTML = '<div class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Searching students...</div>';
      return;
    }
    if (!students.length) {
      root.innerHTML = '<div class="text-center text-muted py-4">No students found.</div>';
      return;
    }
    root.innerHTML = `<div class="list-group list-group-flush">${students.map(student => `<button type="button" class="list-group-item list-group-item-action d-flex align-items-center gap-3 text-start" data-chx-student-id="${student.id}">${avatarHtml(student.avatar_url)}<span class="flex-grow-1 min-w-0"><strong class="d-block text-truncate">${escapeHtml(student.name)}</strong><small class="text-muted d-block text-truncate">${escapeHtml(student.student_id || student.email)}${student.department ? ` · ${escapeHtml(student.department)}` : ''}</small></span><i class="fi fi-rr-angle-right"></i></button>`).join('')}</div>`;
  };

  const renderProfile = () => {
    const root = rootRef.current?.querySelector<HTMLElement>('[data-chx-slot="profile"]');
    if (!root) return;
    if (!selected) {
      root.innerHTML = '<div class="text-center py-5 text-muted">Select a conversation to view student details.</div>';
      return;
    }
    root.innerHTML = `<div class="text-center py-4">${avatarHtml(selected.other_user_avatar, 'avatar-xxl')}<h5 class="mt-3 mb-1">${escapeHtml(selected.other_user_name)}</h5><p class="text-muted small">${escapeHtml(selected.other_user_email || '')}</p><div class="border-top mt-4 pt-3 text-start"><div class="mb-2"><small class="text-muted">Student ID</small><div>${escapeHtml(selected.other_student_id || 'Not available')}</div></div><div class="mb-2"><small class="text-muted">Department</small><div>${escapeHtml(selected.other_user_department || 'Not available')}</div></div><div><small class="text-muted">Batch</small><div>${escapeHtml(selected.other_user_batch || 'Not available')}</div></div></div></div>`;
  };

  useEffect(() => { if (templateHtml) renderConversationList(); }, [templateHtml, conversations, selected, loading, conversationSearch]);
  useEffect(() => { if (templateHtml) renderChatHeader(); }, [templateHtml, selected, otherIsTyping]);
  useEffect(() => { if (templateHtml) renderMessages(); }, [templateHtml, selected, messages, messagesLoading, deletingMessageId, otherIsTyping, attachmentPreviews]);
  useEffect(() => { if (templateHtml) renderComposer(); }, [templateHtml, selected, selectedFiles, replyingTo, sending]);
  useEffect(() => { if (templateHtml) renderStudentResults(); }, [templateHtml, students, search, searching]);
  useEffect(() => { if (templateHtml) renderProfile(); }, [templateHtml, selected]);
  useEffect(() => {
    if (!templateHtml || !rootRef.current) return;

    const totalUnreadMessages = conversations.reduce(
      (total, item) => total + Number(item.unread_count || 0),
      0
    );

    const updateBadge = (selector: string) => {
      const badge = rootRef.current?.querySelector<HTMLElement>(selector);
      if (!badge) return;

      badge.textContent = String(totalUnreadMessages);
      badge.style.display = totalUnreadMessages > 0 ? '' : 'none';
    };

    updateBadge('[data-chx-personal-unread-badge]');
    updateBadge('[data-chx-all-unread-badge]');
  }, [templateHtml, conversations]);
  useEffect(() => {
    if (!rootRef.current || !templateHtml) return;
    const host = rootRef.current.querySelector<HTMLElement>('[data-chx-toast]');
    if (!host) return;
    host.innerHTML = toast ? `<div class="alert alert-dark shadow-lg border-0 mb-0" role="status"><i class="fi fi-rr-info me-2"></i>${escapeHtml(toast)}</div>` : '';
  }, [templateHtml, toast]);
  useEffect(() => { if (error) showToast(error); }, [error]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !templateHtml) return;

    const onClick = async (event: Event) => {
      const target = event.target as HTMLElement;
      const markAll = target.closest('[data-chx-mark-all]');
if (markAll) {
  event.preventDefault();

  try {
    await api.markAllNotificationsRead();
    setNotifications(prev =>
      prev.map(item => ({ ...item, is_read: 1 }))
    );
    setUnreadNotificationCount(0);
  } catch {
    showToast('Could not mark notifications as read.');
  }
  return;
}

const markRead = target.closest<HTMLElement>('[data-chx-notification-read]');
if (markRead) {
  event.preventDefault();
  event.stopPropagation();

  const id = Number(markRead.dataset.chxNotificationRead);
  const item = notifications.find(n => n.id === id);

  if (item && Number(item.is_read) === 0) {
    try {
      await api.markNotificationRead(id);
      setNotifications(prev =>
        prev.map(n => n.id === id ? { ...n, is_read: 1 } : n)
      );
      setUnreadNotificationCount(prev => Math.max(0, prev - 1));
    } catch {
      showToast('Could not mark notification as read.');
    }
  }
  return;
}

const deleteNotification = target.closest<HTMLElement>(
  '[data-chx-notification-delete]'
);
if (deleteNotification) {
  event.preventDefault();
  event.stopPropagation();

  const id = Number(deleteNotification.dataset.chxNotificationDelete);
  const item = notifications.find(n => n.id === id);

  try {
    await api.deleteNotification(id);
    setNotifications(prev => prev.filter(n => n.id !== id));

    if (item && Number(item.is_read) === 0) {
      setUnreadNotificationCount(prev => Math.max(0, prev - 1));
    }
  } catch {
    showToast('Could not delete notification.');
  }
  return;
}

const openNotification = target.closest<HTMLElement>(
  '[data-chx-notification-open]'
);
if (openNotification) {
  event.preventDefault();

  const id = Number(openNotification.dataset.chxNotificationOpen);
  const item = notifications.find(n => n.id === id);

  if (item) {
    try {
      if (Number(item.is_read) === 0) {
        await api.markNotificationRead(id);
        setNotifications(prev =>
          prev.map(n => n.id === id ? { ...n, is_read: 1 } : n)
        );
        setUnreadNotificationCount(prev => Math.max(0, prev - 1));
      }

      if (item.post_id) {
        window.location.href = `/post/${item.post_id}`;
      }
    } catch {
      showToast('Could not open notification.');
    }
  }
  return;
}
      const logoutButton = target.closest('[data-chx-logout]');
      if (logoutButton) {
        event.preventDefault();
        logout();
        window.location.assign('/login');
        return;
      }
      const conversation = target.closest<HTMLElement>('[data-chx-conversation-id]');
      if (conversation) {
        const item = conversations.find(value => value.id === Number(conversation.dataset.chxConversationId));
        if (item) openConversation(item);
        return;
      }
      const student = target.closest<HTMLElement>('[data-chx-student-id]');
      if (student) {
        const item = students.find(value => value.id === Number(student.dataset.chxStudentId));
        if (item) void startConversation(item);
        return;
      }
      const reply = target.closest<HTMLElement>('[data-chx-reply]');
      if (reply) {
        const item = messages.find(value => value.id === Number(reply.dataset.chxReply));
        if (item) replyToMessage(item);
        return;
      }
      const remove = target.closest<HTMLElement>('[data-chx-delete]');
      if (remove) {
        const item = messages.find(value => value.id === Number(remove.dataset.chxDelete));
        if (item) void deleteMessage(item);
        return;
      }
      const download = target.closest<HTMLElement>('[data-chx-download-attachment]');
      if (download) {
        const id = Number(download.dataset.chxDownloadAttachment);
        const attachment = messages.flatMap(item => item.attachments || []).find(file => file.id === id);
        if (attachment) void api.downloadMessageAttachment(attachment).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Download failed'));
        return;
      }
      const upload = target.closest<HTMLElement>('[data-chx-upload]');
      if (upload) {
        root.querySelector<HTMLInputElement>('[data-chx-file-input]')?.click();
        return;
      }
      const removeFile = target.closest<HTMLElement>('[data-chx-remove-file]');
      if (removeFile) {
        removeSelectedFile(Number(removeFile.dataset.chxRemoveFile));
        return;
      }
      if (target.closest('[data-chx-cancel-reply]')) { cancelReply(); return; }
      if (target.closest('[data-chx-send-button]')) { root.querySelector<HTMLFormElement>('[data-chx-send-form]')?.requestSubmit(); return; }
      if (target.closest('[data-chx-open-new]')) {
        setShowNewMessage(true); setSearch('');
        const modal = root.querySelector<HTMLElement>('#chathive-invite-people');
        const modalApi = (window as unknown as { bootstrap?: { Modal?: { getOrCreateInstance: (el: Element) => { show: () => void } } } }).bootstrap?.Modal;
        if (modal && modalApi) modalApi.getOrCreateInstance(modal).show();
        return;
      }
      if (target.closest('[data-chx-action="back"]')) { setSelected(null); return; }
      if (target.closest('[data-chx-action="profile"]')) return;
      const unsupported = target.closest<HTMLElement>('[data-chx-unsupported]');
      if (unsupported) {
        event.preventDefault();
        showToast(`${unsupported.dataset.chxUnsupported || 'This feature'} is not available in UniverseDIU messaging yet.`);
      }
      if (target.closest('[data-chx-new-message]')) {
        setShowNewMessage(true); setSearch('');
      }
    };

    const onInput = (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (target.matches('[data-chx-conversation-search]')) setConversationSearch(target.value);
      if (target.matches('[data-chx-student-search]')) { setSearch(target.value); setShowNewMessage(true); }
      if (target.matches('[data-chx-message-input]')) {
        updateTyping(target.value);
        const send = root.querySelector<HTMLButtonElement>('[data-chx-send-button]');
        if (send) send.disabled = (!target.value.trim() && selectedFiles.length === 0) || sending;
      }
    };

    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (target.matches('[data-chx-file-input]')) {
        handleFileSelection({ target } as ChangeEvent<HTMLInputElement>);
      }
    };

    const onSubmit = (event: Event) => {
      const target = event.target as HTMLFormElement;
      if (target.matches('[data-chx-send-form]')) {
        event.preventDefault();
        void sendMessage(event as unknown as FormEvent);
      } else if (target.matches('.chathive-asidebar-search')) {
        event.preventDefault();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLInputElement;
      if (target.matches('[data-chx-message-input]') && event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        root.querySelector<HTMLFormElement>('[data-chx-send-form]')?.requestSubmit();
      }
    };

    const onModalHidden = () => { setShowNewMessage(false); setSearch(''); };
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('keydown', onKeyDown);
    root.querySelector('#chathive-invite-people')?.addEventListener('hidden.bs.modal', onModalHidden);
    return () => {
      root.removeEventListener('click', onClick);
      root.removeEventListener('input', onInput);
      root.removeEventListener('change', onChange);
      root.removeEventListener('submit', onSubmit);
      root.removeEventListener('keydown', onKeyDown);
      root.querySelector('#chathive-invite-people')?.removeEventListener('hidden.bs.modal', onModalHidden);
    };
  }, [templateHtml, conversations, selected, messages, students, search, showNewMessage, selectedFiles, replyingTo, message, sending]);

  return (
    <div ref={rootRef} className="chx-template-mount" data-bs-theme="light" dangerouslySetInnerHTML={{ __html: templateHtml || (error ? `<div class="alert alert-danger m-4">${escapeHtml(error)}</div>` : '<div class="d-flex align-items-center justify-content-center min-vh-100 text-muted"><span class="spinner-border spinner-border-sm me-2"></span>Loading DIUNOTEBOOK messages...</div>') }} />
  );
}
