import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  MessageSquare,
  Send,
  Image as ImageIcon,
  Loader2,
  CheckCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

function fmtTime(val) {
  if (!val) return '';
  return new Date(val).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ProblemChatPanel({ reportId }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const endRef = useRef(null);

  const loadMessages = useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${reportId}/messages`);
      setMessages(res.messages || []);
      await apiRequest(`/problems/${reportId}/messages/read`, {
        method: 'PATCH',
      }).catch(() => {});
    } catch (err) {
      setError(err.message || 'Could not load report chat.');
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!reportId || !user) return undefined;
    const socket = io('/', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('problem:message', (msg) => {
      if (String(msg.problemReportId) !== String(reportId)) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      if (String(msg.sender?.id) !== String(user.id)) {
        apiRequest(`/problems/${reportId}/messages/read`, {
          method: 'PATCH',
        }).catch(() => {});
      }
    });

    socket.on('problem:messages_read', (ev) => {
      if (String(ev.problemReportId) !== String(reportId)) return;
      setMessages((prev) =>
        prev.map((m) => {
          const already = (m.readBy || []).some((r) => String(r.userId) === String(ev.userId));
          if (already) return m;
          return {
            ...m,
            readBy: [...(m.readBy || []), { userId: ev.userId, readAt: ev.readAt }],
          };
        })
      );
    });

    return () => socket.disconnect();
  }, [reportId, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() && files.length === 0) return;
    setSending(true);
    setError('');
    try {
      const fd = new FormData();
      if (text.trim()) fd.append('text', text.trim());
      for (const f of files) fd.append('attachments', f);

      const res = await apiRequest(`/problems/${reportId}/messages`, {
        method: 'POST',
        body: fd,
      });
      setMessages((prev) =>
        prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]
      );
      setText('');
      setFiles([]);
    } catch (err) {
      setError(err.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <MessageSquare className="h-4 w-4 text-amber-600" />
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Report Chat ({messages.length})
        </h3>
      </div>

      {error && (
        <div className="bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
      )}

      <div className="max-h-64 space-y-2.5 overflow-y-auto p-3">
        {loading ? (
          <div className="flex items-center justify-center py-6 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-amber-600" />
            Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No messages yet. Start the conversation below.
          </p>
        ) : (
          messages.map((m) => {
            const mine = String(m.sender?.id) === String(user?.id);
            const otherReaders = (m.readBy || []).filter(
              (r) => String(r.userId) !== String(m.sender?.id)
            ).length;

            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] rounded-xl px-3 py-2 text-xs ${
                    mine
                      ? 'bg-amber-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-80">
                    <span className="font-semibold">
                      {m.sender?.name} ({m.senderRole?.replace('_', ' ')})
                    </span>
                    <span>{fmtTime(m.createdAt)}</span>
                  </div>
                  {m.text && <p className="mt-1 whitespace-pre-wrap">{m.text}</p>}
                  {m.attachments?.length > 0 && (
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {m.attachments.map((att, idx) => (
                        <a
                          key={att.publicId || idx}
                          href={att.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded border border-white/30"
                        >
                          <img
                            src={att.signedUrl}
                            alt={`Attachment ${idx + 1}`}
                            className="h-24 w-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                  {mine && (
                    <div className="mt-1 flex items-center justify-end gap-0.5 text-[10px] opacity-80">
                      <CheckCheck className="h-3 w-3" />
                      <span>{otherReaders > 0 ? 'Read' : 'Sent'}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {files.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-slate-50 px-3 py-2">
          {files.map((f, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] text-slate-700 ring-1 ring-slate-200"
            >
              {f.name}
              <button
                type="button"
                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                className="text-slate-400 hover:text-rose-600"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 p-2.5"
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            setFiles((prev) =>
              [...prev, ...Array.from(e.target.files || [])].slice(0, 5)
            );
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100"
          title="Attach image(s)"
        >
          <ImageIcon className="h-4 w-4" />
        </button>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message..."
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
        />
        <button
          type="submit"
          disabled={sending || (!text.trim() && files.length === 0)}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Send
        </button>
      </form>
    </div>
  );
}
