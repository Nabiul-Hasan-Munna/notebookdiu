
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

  useEffect(() => {
    if (!document.querySelector('script[data-chathive-vendors]')) {
      const script = document.createElement('script');
      script.src = '/chathive/assets/js/vendors.min.js';
      script.async = true;
      script.dataset.chathiveVendors = 'true';
      document.body.appendChild(script);
    }
  }, []);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);
  const showToast = (value: string) => { setToast(value); if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current); toastTimerRef.current = window.setTimeout(() => setToast(''), 2800); };
  useEffect(() => () => { if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current); }, []);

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
    <div className="main-wrapper chx-template-page">
      <nav className="chathive-navigation d-flex flex-column flex-shrink-0 bg-body-tertiary position-fixed start-0 top-0 bottom-0 border-end z-1045">
        <a href="/" className="chathive-navigation-brand d-flex align-items-center justify-content-center border-bottom"><img src="/chathive/assets/images/logo.svg" alt="UniverseDIU" className="img-fluid wd-40" /></a>
        <div className="chathive-navigation-body"><ul className="nav nav-pills nav-flush flex-column text-center py-4">
          <li><a href="/" className="nav-link" title="Home"><i className="fi fi-rr-home" /></a></li><li><a href="/messages" className="nav-link active" title="Messages"><i className="fi fi-rr-comment-alt" /></a></li><li><a href="/courses" className="nav-link" title="Courses"><i className="fi fi-rr-book-open-cover" /></a></li><li><a href="/community" className="nav-link" title="Community"><i className="fi fi-rr-users" /></a></li>
        </ul></div><div className="chathive-navigation-footer border-top"><a href="/profile" className="nav-link" title="Profile"><i className="fi fi-rr-user" /></a></div>
      </nav>
      <aside className="chathive-asidebar position-fixed start-0 top-0 bottom-0 vh-100 border-end bg-body z-1040">
        <div className="chathive-asidebar-header d-flex align-items-center justify-content-between px-4 border-bottom"><h2 className="fs-20 fw-semibold mb-0">Personal <span className="badge bg-warning-subtle text-warning ms-2">{conversations.length}</span></h2><div className="hstack gap-2">
          <div className="dropdown"><button className="btn btn-icon btn-light" type="button" data-bs-toggle="dropdown"><i className="fi fi-rr-sliders-v" /></button><ul className="dropdown-menu dropdown-menu-end">
            {['Ascending','Descending','All Messages','Starred','Snoozed','Drafts','Delete'].map(x=><li key={x}><button className={`dropdown-item ${x==='Delete'?'text-danger':''}`} onClick={()=>showToast(`${x} is not applicable yet.`)}>{x}</button></li>)}
          </ul></div><button className="btn btn-icon btn-primary" onClick={()=>{clearTypingTimeout();setShowNewMessage(true);setSelected(null);setSearch('');}} title="New message"><i className="fi fi-rr-plus" /></button>
        </div></div>
        <div className="chathive-asidebar-sub-header d-flex align-items-center px-4 border-bottom"><ul className="nav nav-pills nav-justified nav-tabs-pill w-100"><li className="nav-item"><button className="nav-link active" type="button"><i className="fi fi-rs-user"/><span className="ms-2">Personal</span></button></li><li className="nav-item"><button className="nav-link" type="button" onClick={()=>showToast('Group chats are coming later.') }><i className="fi fi-rs-users"/><span className="ms-2">Groups</span></button></li></ul></div>
        <div className="chathive-asidebar-body position-relative">
          <div className="p-3">{showNewMessage?<><div className="d-flex align-items-center gap-2 mb-2"><button className="btn btn-icon btn-light" onClick={()=>{setShowNewMessage(false);setSearch('');}}><i className="fi fi-rr-arrow-left"/></button><strong>New message</strong></div><div className="input-group"><span className="input-group-text"><i className="fi fi-rr-search"/></span><input className="form-control" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search students..." autoFocus/></div>{searching&&<p className="small text-muted mt-2">Searching...</p>}{students.map(st=><button key={st.id} className="chx-student-result" onClick={()=>void startConversation(st)}>{st.avatar_url?<img src={st.avatar_url} alt=""/>:<i className="fi fi-rr-user"/>}<span><b>{st.name}</b><small>{st.student_id} · {st.department}</small></span></button>)}{!searching&&search.trim().length>=2&&!students.length&&<p className="text-muted small mt-3">No students found.</p>}</>:<div className="input-group"><span className="input-group-text"><i className="fi fi-rr-search"/></span><input className="form-control" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search conversations..."/></div>}</div>
          {error&&<div className="alert alert-danger mx-3 py-2 small">{error}<button className="btn-close float-end" onClick={()=>setError('')}/></div>}
          {!showNewMessage&&<><div className="px-4 text-uppercase text-muted small fw-semibold pb-2">All conversations</div><div className="list-group list-group-flush p-2">{loading?<div className="text-center py-5 text-muted">Loading conversations...</div>:conversations.filter(c=>`${c.other_user_name} ${c.last_message||''}`.toLowerCase().includes(search.toLowerCase())).map(c=><button key={c.id} onClick={()=>openConversation(c)} className={`list-group-item list-group-item-action border-0 rounded-2 d-flex align-items-center gap-3 text-start ${selected?.id===c.id?'active':''}`}><div className="avatar avatar-lg flex-shrink-0">{c.other_user_avatar?<img src={c.other_user_avatar} className="img-fluid" alt=""/>:<i className="fi fi-rr-user"/>}</div><div className="flex-grow-1 min-w-0"><h6 className="fw-semibold mb-1 text-truncate">{c.other_user_name}</h6><small className="text-muted d-block text-truncate">{c.last_message||'Start a conversation'}</small></div><div className="text-end small text-muted">{formatTime(c.last_message_at)}{c.unread_count>0&&<span className="badge bg-primary d-block mt-1">{c.unread_count}</span>}</div></button>)}{!loading&&!conversations.length&&<p className="text-center text-muted p-4">No conversations yet</p>}</div></>}
        </div><div className="px-4 py-3 border-top small text-muted">Private student conversations</div>
      </aside>
      <main className="chathive-content">
        <header className="chathive-main-header px-4 w-100 d-flex align-items-center justify-content-between bg-body border-bottom"><strong>UniverseDIU</strong><span className="text-muted small">Student messaging</span><button className="btn btn-icon btn-light" onClick={()=>showToast('Notifications are not available in this menu yet.')}><i className="fi fi-rr-bell"/></button></header>
        {selected?<>
          <div className="chathive-content-header d-flex align-items-center px-4 sticky-top bg-body border-bottom"><div className="hstack gap-3 min-w-0"><button className="btn btn-icon btn-light d-xl-none" onClick={()=>setSelected(null)}><i className="fi fi-rr-arrow-left"/></button><div className="avatar avatar-lg">{selected.other_user_avatar?<img src={selected.other_user_avatar} className="img-fluid" alt=""/>:<i className="fi fi-rr-user"/>}</div><div className="min-w-0"><h5 className="fw-semibold mb-1 text-truncate">{selected.other_user_name}</h5><small className="text-muted">{selected.other_student_id||'UniverseDIU student'}{selected.other_user_department?` · ${selected.other_user_department}`:''}{otherIsTyping&&<span className="text-success ms-2">Typing...</span>}</small></div></div><div className="ms-auto hstack gap-2"><span className="badge bg-success-subtle text-success d-none d-md-inline">Private chat</span><div className="dropdown"><button className="btn btn-icon btn-light" data-bs-toggle="dropdown"><i className="fi fi-bs-menu-dots-vertical"/></button><ul className="dropdown-menu dropdown-menu-end">{['Add to Favorite','Mute Notifications','Audio Call','Video Call','Send eMail','Report','Archive'].map(x=><li key={x}><button className="dropdown-item" onClick={()=>showToast(`${x} is not applicable yet.`)}>{x}</button></li>)}</ul></div></div></div>
          <div className="chathive-content-body chx-message-body">{messagesLoading?<div className="text-center text-muted py-5">Loading messages...</div>:messages.length===0?<div className="chx-welcome-screen"><i className="fi fi-rr-comment-alt fs-1"/><h4>Start the conversation</h4><p className="text-muted">Send your first private message to {selected.other_user_name}.</p></div>:<div className="chx-message-stream">{messages.map((item,index)=>{const date=new Date(item.created_at);const prev=index?new Date(messages[index-1].created_at):null;const mine=isMine(item.sender_id);return <React.Fragment key={item.id}>{(!prev||date.toDateString()!==prev.toDateString())&&<div className="chathive-chat-date"><span>{formatDateLabel(item.created_at)}</span></div>}<div className={`chathive-chat-wrapper max-wd-600 d-flex align-items-end gap-3 mb-16 ${mine?'chathive-chat-reply flex-row-reverse ms-auto':''}`}><div className="avatar avatar-lg mb-2 flex-shrink-0">{mine?<i className="fi fi-rr-user"/>:selected.other_user_avatar?<img src={selected.other_user_avatar} className="img-fluid" alt=""/>:<i className="fi fi-rr-user"/>}</div><div className="chathive-chat-items w-100">{item.reply_to_message_id&&<div className="chx-original-reply"><b>{item.reply_to_sender_name||'Original sender'}</b><span>{item.reply_to_body||'Original message unavailable'}</span></div>}<div className={`chathive-chat-item d-flex align-items-center mb-2 ${mine?'flex-row-reverse':''}`}><div className="chathive-chat-text p-3 rounded bg-body-tertiary text-dark">{item.body&&<p className="mb-0 text-break">{item.body}</p>}{item.attachments?.map(a=><MessageAttachmentPreview key={a.id} attachment={a} onError={setError}/>)}</div><div className="chathive-chat-action d-none d-sm-flex align-items-center gap-2 mx-2"><small className="text-muted">{formatTime(item.created_at)}</small><div className="dropdown"><button className="btn btn-icon btn-light" data-bs-toggle="dropdown"><i className="fi fi-bs-menu-dots-vertical"/></button><ul className="dropdown-menu dropdown-menu-end"><li><button className="dropdown-item" onClick={()=>replyToMessage(item)}>Reply</button></li>{mine&&<li><button className="dropdown-item text-danger" disabled={deletingMessageId===item.id} onClick={()=>void deleteMessage(item)}>Delete for everyone</button></li>}</ul></div></div></div><div className={`small text-muted ${mine?'text-end':''}`}>{formatTime(item.created_at)} {mine&&<i className={`fi fi-rr-check-double ${Number(item.is_read)===1?'text-primary':''}`}/>}</div></div></div></React.Fragment>})}<div ref={bottomRef}/></div>}{otherIsTyping&&<div className="chx-typing-indicator"><span/><span/><span/><small>{selected.other_user_name} is typing...</small></div>}</div>
          <div className="chathive-content-footer d-flex align-items-center justify-content-between px-4 sticky-bottom bg-body border-top"><div className="d-flex align-items-center gap-2 chx-composer-tools"><div className="dropdown"><button className="btn btn-icon btn-light" data-bs-toggle="dropdown"><i className="fi fi-rr-plus"/></button><ul className="dropdown-menu">{['Welcome you message','Your issues solved','Thank you message','Make a offer message','Add the Unsubscribe option','Thank your customer for joining','Save as Template','Manage Template'].map(x=><li key={x}><button className="dropdown-item" onClick={()=>showToast(`${x} is not applicable yet.`)}>{x}</button></li>)}</ul></div><div className="dropdown"><button className="btn btn-icon btn-light" data-bs-toggle="dropdown"><i className="fi fi-rr-clip"/></button><ul className="dropdown-menu"><li><button className="dropdown-item" onClick={()=>fileInputRef.current?.click()}>Upload Images</button></li><li><button className="dropdown-item" onClick={()=>fileInputRef.current?.click()}>Upload Documents</button></li><li><button className="dropdown-item" onClick={()=>showToast('Audio attachments are not supported yet.')}>Upload Audios</button></li><li><button className="dropdown-item" onClick={()=>showToast('Video attachments are not supported yet.')}>Upload Videos</button></li></ul></div><button className="btn btn-icon btn-light d-none d-sm-inline-flex" onClick={()=>showToast('Calls are not available yet.')}><i className="fi fi-rr-phone-flip"/></button></div>
            <form id="chx-send-form" onSubmit={sendMessage} className="w-100 mx-3 position-relative chx-message-form">{replyingTo&&<div className="chx-replying-bar"><div><b>Replying to {replyingTo.sender_name}</b><span>{replyingTo.body||'Attachment'}</span></div><button type="button" className="btn btn-sm btn-light" onClick={cancelReply}><i className="fi fi-rr-cross"/></button></div>}{selectedFiles.length>0&&<div className="chx-selected-files">{selectedFiles.map((f,i)=><span className="chx-file-chip" key={`${f.name}-${i}`}>{f.name}<button type="button" onClick={()=>removeSelectedFile(i)}>×</button></span>)}</div>}<input ref={fileInputRef} type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm" onChange={handleFileSelection} className="d-none"/><div className="input-group chx-input-group"><input className="form-control emoji-input rounded-pill px-4" value={message} onChange={e=>updateTyping(e.target.value)} placeholder="Type your message here..." maxLength={5000}/><button type="button" className="btn btn-icon btn-light" onClick={()=>showToast('Emoji picker is not available yet.')}><i className="fi fi-rr-smile"/></button></div><small className="text-muted ms-3">Enter to send · Up to 10 files · Maximum 50 MB per file</small></form><button className="btn btn-icon btn-primary" type="submit" form="chx-send-form" disabled={(!message.trim()&&!selectedFiles.length)||sending}>{sending?<span className="spinner-border spinner-border-sm"/>:<i className="fi fi-rr-paper-plane"/>}</button>
          </div>
        </>:<div className="chx-welcome-screen"><div className="avatar avatar-xxl rounded bg-body-tertiary"><i className="fi fi-rr-comment-alt fs-2"/></div><h3 className="mt-4">Your messages</h3><p className="text-muted">Select a conversation or start a new one to message another student privately.</p><button className="btn btn-primary rounded-pill px-4" onClick={()=>{setShowNewMessage(true);setSearch('');}}><i className="fi fi-rr-plus me-2"/>New message</button></div>}
      </main>{toast&&<div className="chx-toast" role="status"><i className="fi fi-rr-info me-2"/>{toast}</div>}
    </div>
  );
}
