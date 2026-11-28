
import React, { useEffect, useRef, useState } from 'react';
import './messages-chathive.css';
import {
  Search,
  Send,
  MoreVertical,
Reply,
Trash2,
  MessageSquare,
  Plus,
  ArrowLeft,
  Loader2,
  UserCircle,
  Paperclip,
  X,
  FileText,
  Download,
  CheckCheck,
  Image as ImageIcon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  api,
  DirectConversation,
  DirectMessage,
  MessageStudent,
  MessageAttachment
} from '../services/api';

function formatFileSize(size: number | null) {
  if (!size) return '';
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function MessageAttachmentPreview({
  attachment,
  onError
}: {
  attachment: MessageAttachment;
  onError: (message: string) => void;
}) {
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!attachment.file_type?.startsWith('image/')) return;

    let objectUrl = '';
    let cancelled = false;

    const loadPreview = async () => {
      try {
        const token = localStorage.getItem('universe_token');

        const response = await fetch(
          `/api/messages/attachments/${attachment.id}`,
          {
            headers: token
              ? { Authorization: `Bearer ${token}` }
              : {}
          }
        );

        if (!response.ok) {
          throw new Error('Image preview could not be loaded');
        }

        const blob = await response.blob();

        if (cancelled) return;

        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      } catch {
        if (!cancelled) {
          onError('An attachment preview could not be loaded.');
        }
      }
    };

    void loadPreview();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id, attachment.file_type]);

  const downloadFile = async () => {
    try {
      await api.downloadMessageAttachment(attachment);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const isImage = attachment.file_type?.startsWith('image/');

  return (
    <div className="mt-2 min-w-0">
      {isImage && previewUrl && (
        <a
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          className="block mb-2"
        >
          <img
            src={previewUrl}
            alt={attachment.file_name}
            className="max-h-64 max-w-full rounded-xl object-contain"
          />
        </a>
      )}

      <div className="flex items-center gap-3 rounded-xl border border-slate-200/70 bg-black/5 p-3">
        {isImage ? (
          <ImageIcon className="w-6 h-6 shrink-0 text-emerald-600" />
        ) : (
          <FileText className="w-6 h-6 shrink-0 text-emerald-600" />
        )}

        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium truncate">
            {attachment.file_name}
          </p>
          <p className="text-[10px] text-slate-500">
            {formatFileSize(attachment.file_size)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void downloadFile()}
          className="p-2 rounded-lg hover:bg-black/10"
          title="Download attachment"
        >
          <Download className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function MessagesPage() {
  const { user } = useAuth();

  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [selected, setSelected] = useState<DirectConversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [students, setStudents] = useState<MessageStudent[]>([]);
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

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const [replyingTo, setReplyingTo] =
  useState<DirectMessage | null>(null);

const [openMessageMenuId, setOpenMessageMenuId] =
  useState<number | null>(null);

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

  const loadMessages = async (
    conversationId: number,
    showLoader = false
  ) => {
    if (showLoader) setMessagesLoading(true);

    try {
      const data = await api.getConversationMessages(conversationId);
      setMessages(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load messages'
      );
    } finally {
      if (showLoader) setMessagesLoading(false);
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

  // Scroll to the latest message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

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
setOpenMessageMenuId(null);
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
setOpenMessageMenuId(null);
      setSelectedFiles([]);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start conversation'
      );
    }
  };

  // Handle attachment selection.
  const handleFileSelection = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files || []);
    const maxSize = 50 * 1024 * 1024;

    if (selectedFiles.length + files.length > 10) {
      setError('You can attach a maximum of 10 files.');
      event.target.value = '';
      return;
    }

    const oversizedFile = files.find(file => file.size > maxSize);

    if (oversizedFile) {
      setError(`${oversizedFile.name} exceeds the 50 MB file limit.`);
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
  const sendMessage = async (event: React.FormEvent) => {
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
setOpenMessageMenuId(null);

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
  setOpenMessageMenuId(null);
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

    setOpenMessageMenuId(null);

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

  return (
    <div className="chx-page">
      <aside className="chx-rail">
        <a href="/" className="chx-brand" title="UniverseDIU home">
          <img src="/chathive/assets/images/logo.svg" alt="" />
        </a>
        <nav className="chx-rail-nav" aria-label="Main navigation">
          <a href="/" title="Home"><span className="fi fi-rr-home" /></a>
          <a href="/messages" className="active" title="Messages"><span className="fi fi-rr-comment-alt" /></a>
          <a href="/courses" title="Courses"><span className="fi fi-rr-book-open-cover" /></a>
          <a href="/community" title="Community"><span className="fi fi-rr-users" /></a>
        </nav>
        <div className="chx-rail-bottom">
          <a href="/profile" title="Profile"><span className="fi fi-rr-user" /></a>
        </div>
      </aside>

      <aside className={`chx-inbox ${selected ? 'chx-inbox-mobile-hidden' : ''}`}>
        <div className="chx-inbox-head">
          <div>
            <p className="chx-eyebrow">UNIVERSEDIU</p>
            <h1>Messages <span>{conversations.length}</span></h1>
          </div>
          <button className="chx-icon-btn chx-primary-btn" type="button" title="New message" onClick={() => { clearTypingTimeout(); setShowNewMessage(true); setSelected(null); setSearch(''); }}>
            <Plus size={19} />
          </button>
        </div>

        {error && (
          <div className="chx-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} aria-label="Dismiss"><X size={15} /></button>
          </div>
        )}

        {showNewMessage && (
          <div className="chx-new-panel">
            <div className="chx-new-title">
              <button type="button" className="chx-plain-icon" onClick={() => { setShowNewMessage(false); setSearch(''); }}><ArrowLeft size={17} /></button>
              <strong>New message</strong>
            </div>
            <div className="chx-search-wrap"><Search size={17} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search students..." autoFocus /></div>
            <div className="chx-student-results">
              {searching && <div className="chx-muted-row"><Loader2 className="chx-spin" size={17} /> Searching...</div>}
              {!searching && search.trim().length >= 2 && students.length === 0 && <p className="chx-empty-small">No students found.</p>}
              {students.map(student => (
                <button type="button" key={student.id} className="chx-person-row" onClick={() => void startConversation(student)}>
                  {student.avatar_url ? <img src={student.avatar_url} alt="" /> : <span className="chx-avatar-fallback"><UserCircle size={22} /></span>}
                  <span className="chx-person-copy"><strong>{student.name}</strong><small>{student.student_id} · {student.department}</small></span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="chx-inbox-label">ALL CONVERSATIONS</div>
        <div className="chx-conversation-list">
          {loading ? (
            <div className="chx-centered"><Loader2 className="chx-spin" size={22} /><span>Loading conversations...</span></div>
          ) : conversations.length === 0 ? (
            <div className="chx-list-empty"><MessageSquare size={30} /><strong>No conversations yet</strong><span>Start a private conversation with another student.</span></div>
          ) : conversations.map(conversation => (
            <button type="button" key={conversation.id} onClick={() => openConversation(conversation)} className={`chx-conversation ${selected?.id === conversation.id ? 'selected' : ''}`}>
              {conversation.other_user_avatar ? <img className="chx-avatar" src={conversation.other_user_avatar} alt="" /> : <span className="chx-avatar chx-avatar-fallback"><UserCircle size={25} /></span>}
              <span className="chx-conversation-copy">
                <span className="chx-conversation-top"><strong>{conversation.other_user_name}</strong><time>{formatTime(conversation.last_message_at)}</time></span>
                <span className="chx-conversation-bottom"><span>{conversation.last_message || 'Start a conversation'}</span>{conversation.unread_count > 0 && <b>{conversation.unread_count}</b>}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="chx-inbox-foot">Private student conversations</div>
      </aside>

      <main className={`chx-chat ${selected ? 'chx-chat-mobile-visible' : ''}`}>
        {selected ? (
          <>
            <header className="chx-chat-header">
              <button type="button" className="chx-back-mobile" onClick={() => setSelected(null)} aria-label="Back to conversations"><ArrowLeft size={19} /></button>
              {selected.other_user_avatar ? <img className="chx-header-avatar" src={selected.other_user_avatar} alt="" /> : <span className="chx-header-avatar chx-avatar-fallback"><UserCircle size={25} /></span>}
              <div className="chx-header-person"><strong>{selected.other_user_name}</strong><span>{selected.other_student_id || 'UniverseDIU student'}{selected.other_user_department ? ` · ${selected.other_user_department}` : ''}</span></div>
              <div className="chx-header-actions"><span className="chx-private-pill"><span /> Private chat</span></div>
            </header>

            <div className="chx-message-scroll">
              {messagesLoading ? (
                <div className="chx-centered"><Loader2 className="chx-spin" size={22} /><span>Loading messages...</span></div>
              ) : messages.length === 0 ? (
                <div className="chx-chat-empty"><div className="chx-empty-icon"><MessageSquare size={28} /></div><strong>Start the conversation</strong><span>Send your first private message to {selected.other_user_name}.</span></div>
              ) : (
                <div className="chx-chat-wrapper">
                  {messages.map((item, index) => {
                    const currentDate = new Date(item.created_at);
                    const previousDate = index > 0 ? new Date(messages[index - 1].created_at) : null;
                    const showDate = !previousDate || currentDate.toDateString() !== previousDate.toDateString();
                    const mine = isMine(item.sender_id);
                    return (
                      <React.Fragment key={item.id}>
                        {showDate && <div className="chx-date-divider"><span>{formatDateLabel(item.created_at)}</span></div>}
                        <div className={`chx-message-row ${mine ? 'mine' : 'theirs'}`}>
                          <div className={`chx-bubble ${mine ? 'mine' : 'theirs'}`}>
                            <div className="chx-bubble-tools">
                              <button type="button" title="Reply" onClick={() => replyToMessage(item)}><Reply size={15} /></button>
                              <div className="chx-menu-anchor">
                                <button type="button" title="More options" onClick={() => setOpenMessageMenuId(openMessageMenuId === item.id ? null : item.id)}><MoreVertical size={16} /></button>
                                {openMessageMenuId === item.id && (
                                  <div className="chx-message-menu">
                                    <button type="button" onClick={() => replyToMessage(item)}><Reply size={15} /> Reply</button>
                                    {mine && <button type="button" disabled={deletingMessageId === item.id} onClick={() => void deleteMessage(item)} className="danger">{deletingMessageId === item.id ? <Loader2 className="chx-spin" size={15} /> : <Trash2 size={15} />} Delete for everyone</button>}
                                  </div>
                                )}
                              </div>
                            </div>
                            {item.reply_to_message_id && <div className="chx-replied-message"><strong>{item.reply_to_sender_name || 'Original sender'}</strong><span>{item.reply_to_body || 'Original message unavailable'}</span></div>}
                            {item.body && <p className="chx-message-text">{item.body}</p>}
                            {item.attachments?.map(attachment => <MessageAttachmentPreview key={attachment.id} attachment={attachment} onError={setError} />)}
                            <div className="chx-message-meta"><time>{formatTime(item.created_at)}</time>{mine && <CheckCheck size={15} className={Number(item.is_read) === 1 ? 'read' : ''} />}</div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
              )}
              {otherIsTyping && <div className="chx-typing"><span /><span /><span /> <em>{selected.other_user_name} is typing...</em></div>}
            </div>

            <form onSubmit={sendMessage} className="chx-composer">
              {replyingTo && <div className="chx-reply-preview"><div><strong><Reply size={14} /> Replying to {replyingTo.sender_name}</strong><span>{replyingTo.body || (replyingTo.attachments?.length ? 'Attachment' : 'Message')}</span></div><button type="button" onClick={cancelReply} title="Cancel reply"><X size={17} /></button></div>}
              {selectedFiles.length > 0 && <div className="chx-selected-files">{selectedFiles.map((file, index) => <div className="chx-file-chip" key={`${file.name}-${index}`}>{file.type.startsWith('image/') ? <ImageIcon size={15} /> : <FileText size={15} />}<span>{file.name}</span><button type="button" onClick={() => removeSelectedFile(index)} title="Remove"><X size={14} /></button></div>)}</div>}
              <div className="chx-composer-row">
                <input ref={fileInputRef} type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm" onChange={handleFileSelection} className="chx-hidden-input" />
                <button type="button" className="chx-attach-btn" onClick={() => fileInputRef.current?.click()} disabled={sending || selectedFiles.length >= 10} title="Attach files"><Paperclip size={19} /></button>
                <input className="chx-message-input" value={message} onChange={event => updateTyping(event.target.value)} placeholder="Write a message..." maxLength={5000} />
                <button type="submit" className="chx-send-btn" disabled={(!message.trim() && selectedFiles.length === 0) || sending} title="Send message">{sending ? <Loader2 className="chx-spin" size={19} /> : <Send size={18} />}</button>
              </div>
              <div className="chx-composer-hint">Enter to send · Up to 10 files · Maximum 50 MB per file</div>
            </form>
          </>
        ) : (
          <div className="chx-welcome"><div className="chx-empty-icon"><MessageSquare size={30} /></div><h2>Your messages</h2><p>Select a conversation from the list or start a new one to message another student privately.</p><button type="button" onClick={() => { setShowNewMessage(true); setSearch(''); }}><Plus size={17} /> New message</button></div>
        )}
      </main>
    </div>
  );
}
