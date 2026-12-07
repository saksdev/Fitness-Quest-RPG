import React, { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  FaComments,
  FaPlus,
  FaPaperPlane,
  FaSyncAlt,
  FaShieldAlt,
  FaCheckCircle,
  FaLock,
  FaArrowLeft,
} from 'react-icons/fa';
import {
  listSupportTickets,
  createSupportTicket,
  getSupportTicket,
  sendSupportMessage,
  adminListSupportTickets,
  adminGetSupportTicket,
  adminReplySupportTicket,
  adminUpdateSupportStatus,
} from '../../api';
import { LoadingState, ErrorState, EmptyState } from './StateFeedback';

function getStatusBadgeClass(status) {
  if (status === 'answered') return 'green';
  if (status === 'closed') return 'muted';
  return 'gold';
}

function formatMessageTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SupportChat({ userData, onUnreadCountChange }) {
  const isAdminUser = userData?.role === 'admin';
  const [mode, setMode] = useState(isAdminUser ? 'admin' : 'user');
  const [statusFilter, setStatusFilter] = useState('');

  const [tickets, setTickets] = useState([]);
  const [activeTicket, setActiveTicket] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [error, setError] = useState(null);

  // New chat modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Composer
  const [replyText, setReplyText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const messagesEndRef = useRef(null);
  const isPollingInFlightRef = useRef(false);
  const selectedTicketIdRef = useRef(null);

  useEffect(() => {
    if (isAdminUser) {
      setMode('admin');
    }
  }, [isAdminUser]);

  const computeUnread = useCallback(
    (list) => list.filter((t) => (mode === 'admin' ? t.unreadByAdmin : t.unreadByUser)).length,
    [mode]
  );

  const loadTickets = useCallback(
    async ({ silent = false } = {}) => {
      if (silent && isPollingInFlightRef.current) return;
      try {
        if (silent) {
          isPollingInFlightRef.current = true;
        } else {
          setIsLoading(true);
          setError(null);
        }

        const res =
          mode === 'admin'
            ? await adminListSupportTickets(statusFilter)
            : await listSupportTickets();

        const list = res.data.tickets || [];
        setTickets(list);

        if (onUnreadCountChange) {
          onUnreadCountChange(res.data.unreadCount ?? computeUnread(list));
        }

        if (list.length === 0) {
          selectedTicketIdRef.current = null;
          setActiveTicket(null);
        } else {
          setActiveTicket((prev) => {
            const targetId = selectedTicketIdRef.current || prev?._id || list[0]._id;
            const found = list.find((t) => t._id === targetId);
            const chosen = found || list[0];
            selectedTicketIdRef.current = chosen._id;
            return chosen;
          });
        }
      } catch (err) {
        if (!silent) {
          console.error('Failed to load support chats:', err);
          setError('Unable to load support conversations. Please try again.');
        }
      } finally {
        if (silent) {
          isPollingInFlightRef.current = false;
        } else {
          setIsLoading(false);
        }
      }
    },
    [mode, statusFilter, onUnreadCountChange, computeUnread]
  );

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  // Pause polling when tab is hidden, resume when visible, prevent overlapping requests
  useEffect(() => {
    let intervalId = null;

    const startPolling = () => {
      if (intervalId !== null || document.hidden) return;
      intervalId = setInterval(() => {
        if (!document.hidden) {
          loadTickets({ silent: true });
        }
      }, 8000);
    };

    const stopPolling = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        loadTickets({ silent: true });
        startPolling();
      }
    };

    startPolling();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadTickets]);

  const selectTicket = async (ticketId) => {
    selectedTicketIdRef.current = ticketId;
    setMobileShowThread(true);
    setIsLoadingThread(true);
    setActiveTicket(null);
    try {
      const res =
        mode === 'admin'
          ? await adminGetSupportTicket(ticketId)
          : await getSupportTicket(ticketId);
      if (selectedTicketIdRef.current !== ticketId) return;
      const updated = res.data.ticket;
      setActiveTicket(updated);
      setTickets((prev) => {
        const nextList = prev.map((t) => (t._id === updated._id ? updated : t));
        if (onUnreadCountChange) {
          onUnreadCountChange(computeUnread(nextList));
        }
        return nextList;
      });
    } catch {
      if (selectedTicketIdRef.current === ticketId) {
        toast.error('Failed to open conversation');
      }
    } finally {
      if (selectedTicketIdRef.current === ticketId) {
        setIsLoadingThread(false);
      }
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!newSubject.trim() || !newBody.trim()) {
      toast.error('Subject and message are required');
      return;
    }
    setIsCreating(true);
    try {
      const res = await createSupportTicket({
        subject: newSubject.trim(),
        message: newBody.trim(),
      });
      const created = res.data.ticket;
      toast.success('Support message sent to the team!');
      setShowNewModal(false);
      setNewSubject('');
      setNewBody('');
      selectedTicketIdRef.current = created._id;
      setMobileShowThread(true);
      setTickets((prev) => [created, ...prev]);
      setActiveTicket(created);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start support chat');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim() || isSending) return;
    setIsSending(true);
    try {
      const res =
        mode === 'admin'
          ? await adminReplySupportTicket(activeTicket._id, replyText.trim())
          : await sendSupportMessage(activeTicket._id, replyText.trim());
      const updated = res.data.ticket;
      setActiveTicket(updated);
      setTickets((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
      setReplyText('');
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
      }, 50);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send message');
    } finally {
      setIsSending(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    if (!activeTicket || mode !== 'admin') return;
    try {
      const res = await adminUpdateSupportStatus(activeTicket._id, nextStatus);
      const updated = res.data.ticket;
      setActiveTicket(updated);
      setTickets((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
      toast.success(`Conversation marked ${nextStatus}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  return (
    <div className="rpg-page">
      <div className="rpg-page-header">
        <div>
          <h1 className="rpg-page-title">
            {mode === 'admin' ? 'Team Support Inbox' : 'Support Chat'}
          </h1>
          <p className="rpg-page-subtitle">
            {mode === 'admin'
              ? 'Respond directly to player questions, bug reports, and account support threads.'
              : 'Chat directly with the Fitness Quest RPG admin & support team.'}
          </p>
        </div>

        <div className="rpg-item-actions">
          {isAdminUser && (
            <div className="rpg-type-pills">
              <button
                type="button"
                className={`rpg-type-pill ${mode === 'admin' ? 'active' : ''}`}
                onClick={() => setMode('admin')}
              >
                <FaShieldAlt /> Admin Inbox
              </button>
              <button
                type="button"
                className={`rpg-type-pill ${mode === 'user' ? 'active' : ''}`}
                onClick={() => setMode('user')}
              >
                My Chats
              </button>
            </div>
          )}

          <button
            type="button"
            className="rpg-btn rpg-btn-ghost rpg-btn-sm"
            onClick={() => loadTickets()}
            aria-label="Refresh conversations"
          >
            <FaSyncAlt /> Refresh
          </button>

          {mode === 'user' && (
            <button
              type="button"
              className="rpg-btn rpg-btn-primary"
              onClick={() => setShowNewModal(true)}
            >
              <FaPlus /> New Support Chat
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading support conversations..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadTickets()} />
      ) : (
        <div className={`rpg-chat-layout ${mobileShowThread && activeTicket ? 'rpg-chat-layout--thread-open' : 'rpg-chat-layout--list-open'}`}>
          {/* Conversations List */}
          <aside className="rpg-card rpg-chat-sidebar" aria-label="Support conversations">
            <div className="rpg-card-header" style={{ marginBottom: '0.25rem' }}>
              <h2 className="rpg-card-title">
                <FaComments style={{ color: 'var(--rpg-primary-light)' }} /> Conversations
              </h2>
              <span className="rpg-badge muted">{tickets.length}</span>
            </div>

            {mode === 'admin' && (
              <select
                aria-label="Filter by status"
                className="rpg-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="open">Open</option>
                <option value="answered">Answered</option>
                <option value="closed">Closed</option>
              </select>
            )}

            {tickets.length === 0 ? (
              <EmptyState
                title="No support chats yet"
                description={
                  mode === 'admin'
                    ? 'No user support messages match this filter.'
                    : 'Start a chat if you need help from our admin team.'
                }
                actionLabel={mode === 'user' ? 'Start New Chat' : undefined}
                onAction={mode === 'user' ? () => setShowNewModal(true) : undefined}
              />
            ) : (
              tickets.map((t) => {
                const isUnread = mode === 'admin' ? t.unreadByAdmin : t.unreadByUser;
                const isSelected = selectedTicketIdRef.current === t._id || activeTicket?._id === t._id;
                return (
                  <button
                    key={t._id}
                    type="button"
                    className={`rpg-chat-thread-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => selectTicket(t._id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="rpg-item-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        {isUnread && <span className="rpg-unread-dot" title="Unread message" />}
                        {t.subject}
                      </span>
                      <span className={`rpg-badge ${getStatusBadgeClass(t.status)}`}>
                        {t.status}
                      </span>
                    </div>
                    <div className="rpg-item-meta">
                      {mode === 'admin' ? `${t.userName} (@${t.username}) · ` : ''}
                      {t.messages?.length || 0} msg &middot; {formatMessageTime(t.lastMessageAt)}
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Active Chat Thread */}
          <section className="rpg-card rpg-chat-panel" aria-label="Chat messages">
            {isLoadingThread ? (
              <LoadingState message="Loading conversation..." />
            ) : !activeTicket ? (
              <EmptyState
                title="Select or start a conversation"
                description="Choose a conversation on the left or click New Support Chat to message the team."
              />
            ) : (
              <>
                <div className="rpg-card-header" style={{ borderBottom: '1px solid var(--rpg-border)', paddingBottom: '0.85rem', marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <button
                      type="button"
                      className="rpg-btn rpg-btn-ghost rpg-btn-sm rpg-chat-mobile-back"
                      onClick={() => setMobileShowThread(false)}
                      aria-label="Back to conversations"
                    >
                      <FaArrowLeft />
                    </button>
                    <div>
                      <h2 className="rpg-card-title">{activeTicket.subject}</h2>
                      <div className="rpg-item-meta">
                        {mode === 'admin'
                          ? `User: ${activeTicket.userName} (@${activeTicket.username})`
                          : 'Direct thread with Fitness Quest Support Team'}
                      </div>
                    </div>
                  </div>
                  <div className="rpg-item-actions">
                    <span className={`rpg-badge ${getStatusBadgeClass(activeTicket.status)}`}>
                      {activeTicket.status}
                    </span>
                    {mode === 'admin' && (
                      activeTicket.status === 'closed' ? (
                        <button
                          type="button"
                          className="rpg-btn rpg-btn-secondary rpg-btn-sm"
                          onClick={() => handleStatusChange('open')}
                        >
                          Reopen
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                          onClick={() => handleStatusChange('closed')}
                        >
                          <FaLock /> Close
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="rpg-chat-messages">
                  {(activeTicket.messages || []).map((msg, idx) => {
                    const isMine =
                      (mode === 'admin' && msg.senderRole === 'admin') ||
                      (mode === 'user' && msg.senderRole === 'user');
                    return (
                      <div
                        key={msg._id || idx}
                        className={`rpg-chat-bubble ${isMine ? 'mine' : 'theirs'}`}
                      >
                        <div className="rpg-chat-meta">
                          <strong>{msg.senderName}</strong>
                          {msg.senderRole === 'admin' && (
                            <span className="rpg-badge green" style={{ padding: '0.1rem 0.45rem', fontSize: '0.68rem' }}>
                              <FaCheckCircle /> Team
                            </span>
                          )}
                          <span>{formatMessageTime(msg.createdAt)}</span>
                        </div>
                        <div className="rpg-chat-body">{msg.body}</div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                <form className="rpg-chat-composer" onSubmit={handleSendMessage}>
                  <input
                    type="text"
                    className="rpg-input"
                    aria-label="Chat message"
                    placeholder={
                      mode === 'admin'
                        ? 'Write an admin reply...'
                        : 'Write a message to the support team...'
                    }
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    maxLength={2000}
                    disabled={isSending}
                  />
                  <button
                    type="submit"
                    className="rpg-btn rpg-btn-primary"
                    disabled={isSending || !replyText.trim()}
                  >
                    <FaPaperPlane /> {isSending ? 'Sending...' : 'Send'}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {/* New Support Chat Modal */}
      {showNewModal && (
        <div className="rpg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="new-support-title">
          <div className="rpg-modal">
            <h3 id="new-support-title" className="rpg-modal-title">Start Support Chat</h3>
            <p className="rpg-modal-text">
              Send a message to our admin team. You can continue chatting in this thread when they reply.
            </p>
            <form className="rpg-form" onSubmit={handleCreateTicket}>
              <div className="rpg-field">
                <label htmlFor="support-subject">Subject *</label>
                <input
                  id="support-subject"
                  type="text"
                  className="rpg-input"
                  placeholder="e.g. Question about XP or Fitbit sync"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  maxLength={120}
                  required
                />
              </div>
              <div className="rpg-field">
                <label htmlFor="support-message">Message *</label>
                <textarea
                  id="support-message"
                  rows={4}
                  className="rpg-textarea"
                  placeholder="Describe how our team can help..."
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  maxLength={2000}
                  required
                />
              </div>
              <div className="rpg-modal-actions">
                <button
                  type="button"
                  className="rpg-btn rpg-btn-ghost"
                  onClick={() => setShowNewModal(false)}
                  disabled={isCreating}
                >
                  Cancel
                </button>
                <button type="submit" className="rpg-btn rpg-btn-primary" disabled={isCreating}>
                  {isCreating ? 'Sending...' : 'Send Message'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
