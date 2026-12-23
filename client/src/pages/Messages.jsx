import { useCallback, useEffect, useRef, useState } from 'react';
import { load, peek } from '../lib/cache';
import Img from '../components/Img';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Modal, Button, Dropdown } from 'react-bootstrap';
import api, { UPLOAD, chatFileUrl } from '../lib/api';
import { DOC_ACCEPT, IMAGE_ACCEPT, attachmentProblem, isImage, shrinkImage } from '../lib/files';
import usePolling from '../hooks/usePolling';
import useDebounce from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Cover, EmptyState } from '../components/ui';
import ImageViewer from '../components/ImageViewer';
import { FileLinks, PendingFiles } from '../components/Attachments';
import { gradientFor, initials, timeAgo } from '../lib/format';

const CHAT_POLL_MS = 3000;
const LIST_POLL_MS = 8000;
const MAX_FILES = 4;

function convoName(c) {
  if (c.type === 'direct') return c.other?.name || 'Deleted user';
  return c.title || c.project?.title || 'Group';
}

function ConvoIcon({ c, size = 44 }) {
  if (c.type === 'direct') return <Avatar user={c.other} size={size} />;
  if (c.type === 'project')
    return (
      <div style={{ width: size, height: size, flexShrink: 0 }} className="rounded-3 overflow-hidden">
        {c.project?.cover ? (
          <Cover project={c.project} className="h-100" />
        ) : (
          <span className="avatar rounded-0" style={{ width: size, height: size, background: gradientFor(c.project?.title || c.title) }} aria-hidden="true">
            {initials(c.project?.title || c.title)}
          </span>
        )}
      </div>
    );
  return (
    <span className="avatar" style={{ width: size, height: size, background: 'var(--dc-surface-3)', color: 'var(--dc-text)' }}>
      <i className="bi bi-people-fill" aria-hidden="true" />
    </span>
  );
}

// people picker for new chats and adding group members
function PeoplePicker({ selected, onToggle, multi }) {
  const [q, setQ] = useState('');
  const debounced = useDebounce(q, 300);
  const [people, setPeople] = useState([]);
  useEffect(() => {
    api.get('/users', { params: { q: debounced, limit: 8 } }).then((r) => setPeople(r.data.items)).catch(() => {});
  }, [debounced]);
  return (
    <>
      <input className="form-control mb-2" placeholder="Search people" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="d-flex flex-column gap-1" style={{ maxHeight: 280, overflowY: 'auto' }}>
        {people.map((p) => {
          const on = selected.some((s) => s._id === p._id);
          return (
            <button key={p._id} type="button" className={`btn btn-soft text-start d-flex align-items-center gap-2 ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => onToggle(p)}>
              <Avatar user={p} size={32} />
              <span className="flex-grow-1 min-w-0">
                <span className="d-block text-truncate">{p.name}</span>
                <span className="small text-muted">@{p.username}</span>
              </span>
              {multi && <i className={`bi ${on ? 'bi-check-circle-fill' : 'bi-circle'}`} style={on ? { color: 'var(--dc-accent)' } : undefined} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </>
  );
}

function NewChat({ show, onHide, onCreated }) {
  const toast = useToast();
  const [mode, setMode] = useState('direct');
  const [selected, setSelected] = useState([]);
  const [title, setTitle] = useState('');

  const toggle = async (p) => {
    if (mode === 'direct') {
      try {
        const { data } = await api.post('/chat/conversations/direct', { userId: p._id });
        onCreated(data.conversation._id);
      } catch (e) {
        toast(e.message, 'error');
      }
      return;
    }
    setSelected((s) => (s.some((x) => x._id === p._id) ? s.filter((x) => x._id !== p._id) : [...s, p]));
  };

  const createGroup = async () => {
    try {
      const { data } = await api.post('/chat/conversations/group', { title, memberIds: selected.map((s) => s._id) });
      onCreated(data.conversation._id);
      setSelected([]);
      setTitle('');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h5">New conversation</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div className="btn-group w-100 mb-3" role="group" aria-label="Conversation type">
          <button type="button" className={`btn btn-soft ${mode === 'direct' ? 'active' : ''}`} onClick={() => setMode('direct')}>
            Direct message
          </button>
          <button type="button" className={`btn btn-soft ${mode === 'group' ? 'active' : ''}`} onClick={() => setMode('group')}>
            Group
          </button>
        </div>
        {mode === 'group' && (
          <>
            <label htmlFor="g-title" className="form-label">
              Group name
            </label>
            <input id="g-title" className="form-control mb-3" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
            {selected.length > 0 && <p className="small text-muted mb-2">{selected.map((s) => s.name).join(', ')}</p>}
          </>
        )}
        <PeoplePicker selected={selected} onToggle={toggle} multi={mode === 'group'} />
      </Modal.Body>
      {mode === 'group' && (
        <Modal.Footer>
          <Button onClick={createGroup} disabled={title.trim().length < 2 || !selected.length}>
            Create group
          </Button>
        </Modal.Footer>
      )}
    </Modal>
  );
}

function GroupSettings({ convo, me, onHide, onChanged }) {
  const toast = useToast();
  const [title, setTitle] = useState(convo.title);
  const [adding, setAdding] = useState([]);
  const isCreator = String(convo.createdBy) === me._id;

  const patch = async (body) => {
    try {
      const { data } = await api.patch(`/chat/conversations/${convo._id}`, body);
      onChanged(data.conversation);
      toast('Group updated');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <Modal show onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h5">Group settings</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {isCreator && (
          <div className="d-flex gap-2 mb-3">
            <input className="form-control" aria-label="Group name" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
            <button type="button" className="btn btn-soft" onClick={() => patch({ title })}>
              Rename
            </button>
          </div>
        )}
        <h3 className="h6">Members ({convo.members.length})</h3>
        <ul className="list-unstyled d-flex flex-column gap-2">
          {convo.members.map((m) => (
            <li key={m.user?._id} className="d-flex align-items-center gap-2">
              <Avatar user={m.user} size={30} />
              <span className="flex-grow-1">{m.user?.name}</span>
              {isCreator && m.user?._id !== me._id && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ removeMember: m.user._id })}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
        {isCreator && (
          <>
            <h3 className="h6 mt-3">Add people</h3>
            <PeoplePicker selected={adding} multi onToggle={(p) => setAdding((s) => (s.some((x) => x._id === p._id) ? s.filter((x) => x._id !== p._id) : [...s, p]))} />
            <button type="button" className="btn btn-primary btn-sm mt-2" disabled={!adding.length} onClick={() => { patch({ addMembers: adding.map((a) => a._id) }); setAdding([]); }}>
              Add {adding.length || ''}
            </button>
          </>
        )}
      </Modal.Body>
    </Modal>
  );
}

// pictures show in the bubble, everything else is a download
function MessageFiles({ chatId, files }) {
  const [viewing, setViewing] = useState(null);
  const pictures = files.filter(isImage).map((f) => ({ src: chatFileUrl(chatId, f.fileId), alt: f.name }));
  return (
    <>
      {pictures.map((p, i) => (
        <div key={p.src} className="chat-photo">
          <button type="button" className="img-open" onClick={() => setViewing(i)}>
            <Img src={p.src} alt={p.alt} />
          </button>
        </div>
      ))}
      <ImageViewer images={pictures} start={viewing} onHide={() => setViewing(null)} />
      <FileLinks files={files.filter((f) => !isImage(f))} href={(f) => chatFileUrl(chatId, f.fileId, true)} />
    </>
  );
}

function ChatPane({ id, onRead, onLeft }) {
  const { user } = useAuth();
  const toast = useToast();
  const [convo, setConvo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [readMarks, setReadMarks] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const fileRef = useRef(null);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState(null);
  const listRef = useRef(null);
  const lastId = useRef(null);
  const stickToBottom = useRef(true);

  const scrollDown = () => requestAnimationFrame(() => listRef.current && (listRef.current.scrollTop = listRef.current.scrollHeight));

  useEffect(() => {
    let live = true;
    setConvo(null);
    setMessages([]);
    setError(null);
    lastId.current = null;
    stickToBottom.current = true;
    Promise.all([api.get(`/chat/conversations/${id}`), api.get(`/chat/conversations/${id}/messages`)])
      .then(([c, m]) => {
        if (!live) return;
        setConvo(c.data.conversation);
        setMessages(m.data.items);
        setReadMarks(m.data.readMarks);
        setHasMore(m.data.hasMore);
        lastId.current = m.data.items.at(-1)?._id || null;
        onRead();
        scrollDown();
      })
      .catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // short polling: only ask for messages newer than the last one we have
  const poll = useCallback(async () => {
    if (!convo) return;
    const { data } = await api.get(`/chat/conversations/${id}/messages`, { params: lastId.current ? { after: lastId.current } : {} });
    setReadMarks(data.readMarks);
    if (data.items.length) {
      setMessages((cur) => {
        const seen = new Set(cur.map((m) => m._id));
        return [...cur, ...data.items.filter((m) => !seen.has(m._id))];
      });
      lastId.current = data.items.at(-1)._id;
      onRead();
      if (stickToBottom.current) scrollDown();
    }
  }, [convo, id, onRead]);
  usePolling(poll, convo ? CHAT_POLL_MS : null);

  const loadOlder = async () => {
    const el = listRef.current;
    const before = el.scrollHeight;
    const { data } = await api.get(`/chat/conversations/${id}/messages`, { params: { before: messages[0]._id } });
    setMessages((cur) => [...data.items, ...cur]);
    setHasMore(data.hasMore);
    requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - before));
  };

  const addFiles = (list) => {
    const ok = [];
    for (const f of list) {
      const problem = attachmentProblem(f);
      if (problem) toast(problem, 'error');
      else ok.push(f);
    }
    if (files.length + ok.length > MAX_FILES) toast(`Up to ${MAX_FILES} files per message`, 'error');
    setFiles([...files, ...ok].slice(0, MAX_FILES));
  };

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if ((!body && !files.length) || sending) return;
    setSending(true);
    setText('');
    try {
      let payload = { text: body };
      if (files.length) {
        payload = new FormData();
        payload.append('text', body);
        (await Promise.all(files.map((f) => shrinkImage(f)))).forEach((f) => payload.append('files', f));
      }
      const { data } = await api.post(`/chat/conversations/${id}/messages`, payload, files.length ? UPLOAD : undefined);
      setFiles([]);
      // the poll may have picked it up already
      setMessages((cur) => (cur.some((m) => m._id === data.message._id) ? cur : [...cur, data.message]));
      lastId.current = data.message._id;
      stickToBottom.current = true;
      scrollDown();
    } catch (err) {
      setText(body);
      toast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const leave = async () => {
    await api.post(`/chat/conversations/${id}/leave`);
    onLeft();
  };

  if (error) return <div className="p-4"><EmptyState icon="bi-chat-square-x" title="Conversation not found" /></div>;
  if (!convo) return <div className="p-4"><div className="skeleton" style={{ height: 48 }} /></div>;

  const other = convo.type === 'direct' ? convo.members.find((m) => m.user?._id !== user._id)?.user : null;
  const view = { ...convo, other };
  const online = other?.lastSeenAt && Date.now() - new Date(other.lastSeenAt).getTime() < 2 * 60 * 1000;
  const lastMine = [...messages].reverse().find((m) => m.sender?._id === user._id);
  const seen = lastMine && readMarks.some((r) => new Date(r.lastReadAt) >= new Date(lastMine.createdAt));

  return (
    <div className="chat-pane">
      <header className="d-flex align-items-center gap-3 p-3 border-bottom">
        <Link to="/messages" className="btn btn-ghost btn-icon d-md-none" aria-label="Back to conversations">
          <i className="bi bi-arrow-left" aria-hidden="true" />
        </Link>
        <ConvoIcon c={view} size={40} />
        <div className="min-w-0 flex-grow-1">
          <div className="fw-semibold text-truncate">
            {other ? <Link to={`/u/${other.username}`} className="text-reset">{other.name}</Link> : convoName(view)}
          </div>
          <div className="small text-muted">
            {convo.type === 'direct' ? (online ? 'Active now' : other?.lastSeenAt ? `Active ${timeAgo(other.lastSeenAt)}` : '') : `${convo.members.length} members${convo.type === 'project' ? ' · project chat' : ''}`}
          </div>
        </div>
        {convo.type === 'project' && (
          <Link to={`/workspace/${convo.project?._id}`} className="btn btn-soft btn-sm">
            <i className="bi bi-kanban me-1" aria-hidden="true" /> Workspace
          </Link>
        )}
        {convo.type !== 'project' && (
          <Dropdown align="end">
            <Dropdown.Toggle as="button" className="btn btn-ghost btn-icon border-0" aria-label="Conversation options">
              <i className="bi bi-three-dots-vertical" aria-hidden="true" />
            </Dropdown.Toggle>
            <Dropdown.Menu>
              {convo.type === 'group' && <Dropdown.Item onClick={() => setSettings(true)}>Group settings</Dropdown.Item>}
              <Dropdown.Item className="text-danger" onClick={leave}>
                {convo.type === 'group' ? 'Leave group' : 'Hide conversation'}
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>
        )}
      </header>

      <div
        className="chat-messages"
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label="Messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {hasMore && (
          <button type="button" className="btn btn-soft btn-sm align-self-center mb-2" onClick={loadOlder}>
            Load older messages
          </button>
        )}
        {messages.length === 0 && <p className="text-muted text-center my-auto">No messages yet. Say hi 👋</p>}
        {messages.map((m, i) => {
          if (!m.sender) return <div key={m._id} className="bubble-system">{m.text}</div>;
          const mine = m.sender._id === user._id;
          const prev = messages[i - 1];
          const showName = !mine && convo.type !== 'direct' && prev?.sender?._id !== m.sender._id;
          const gap = !prev || new Date(m.createdAt) - new Date(prev.createdAt) > 15 * 60 * 1000;
          return (
            <div key={m._id} className="d-flex flex-column">
              {gap && <div className="small text-muted text-center my-2">{new Date(m.createdAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div>}
              {showName && <div className="small text-muted ms-2 mb-1">{m.sender.name}</div>}
              <div className={`bubble ${mine ? 'mine' : 'theirs'}`} title={new Date(m.createdAt).toLocaleString()}>
                {m.files?.length > 0 && <MessageFiles chatId={id} files={m.files} />}
                {m.text}
              </div>
            </div>
          );
        })}
        {lastMine && seen && convo.type === 'direct' && <div className="small text-muted text-end">Seen</div>}
      </div>

      {files.length > 0 && (
        <div className="px-3 border-top">
          <PendingFiles files={files} onRemove={(i) => setFiles(files.filter((_, j) => j !== i))} />
        </div>
      )}
      <form className="d-flex gap-2 p-3 border-top" onSubmit={send}>
        <input
          ref={fileRef}
          type="file"
          accept={`${IMAGE_ACCEPT},${DOC_ACCEPT}`}
          multiple
          hidden
          onChange={(e) => {
            addFiles([...e.target.files]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn btn-soft btn-icon flex-shrink-0" onClick={() => fileRef.current.click()} disabled={sending || files.length >= MAX_FILES} aria-label="Attach files" title="Attach files">
          <i className="bi bi-paperclip" aria-hidden="true" />
        </button>
        <label htmlFor="msg" className="visually-hidden">
          Message
        </label>
        <textarea
          id="msg"
          className="form-control"
          rows={1}
          style={{ resize: 'none' }}
          placeholder="Write a message…"
          value={text}
          maxLength={4000}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => e.clipboardData.files.length && addFiles([...e.clipboardData.files])}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) send(e);
          }}
        />
        <button type="submit" className="btn btn-primary btn-icon flex-shrink-0" disabled={(!text.trim() && !files.length) || sending} aria-label="Send message">
          <i className="bi bi-send-fill" aria-hidden="true" />
        </button>
      </form>
      {settings && <GroupSettings convo={convo} me={user} onHide={() => setSettings(false)} onChanged={setConvo} />}
    </div>
  );
}

export default function Messages() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refreshBadges } = useAuth();
  const [list, setList] = useState(() => peek('/chat/conversations')?.items || null);
  const [filter, setFilter] = useState('');
  const [newChat, setNewChat] = useState(false);

  const loadList = useCallback(async () => {
    const data = await load('/chat/conversations');
    setList(data.items);
  }, []);
  usePolling(loadList, LIST_POLL_MS);

  const onRead = useCallback(() => {
    setList((l) => l?.map((c) => (c._id === id ? { ...c, unread: 0 } : c)));
    refreshBadges();
  }, [id, refreshBadges]);

  const shown = (list || []).filter((c) => convoName(c).toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="dc-card overflow-hidden" style={{ margin: '-8px 0' }}>
      <div className={`chat-layout ${id ? 'has-active' : ''}`}>
        <aside className="chat-list" aria-label="Conversations">
          <div className="p-3 border-bottom d-flex gap-2">
            <input className="form-control form-control-sm" placeholder="Search chats" aria-label="Search chats" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <button type="button" className="btn btn-primary btn-sm btn-icon flex-shrink-0" onClick={() => setNewChat(true)} aria-label="New conversation">
              <i className="bi bi-pencil-square" aria-hidden="true" />
            </button>
          </div>
          {list === null && <div className="p-3"><div className="skeleton" style={{ height: 52 }} /></div>}
          {list?.length === 0 && <p className="small text-muted p-3">No conversations yet. Start one with the pencil button.</p>}
          {shown.map((c) => (
            <Link key={c._id} to={`/messages/${c._id}`} className={`chat-item ${c._id === id ? 'active' : ''}`} aria-current={c._id === id ? 'page' : undefined}>
              <ConvoIcon c={c} />
              <div className="min-w-0 flex-grow-1">
                <div className="d-flex align-items-center gap-2">
                  <span className={`text-truncate ${c.unread ? 'fw-bold' : 'fw-semibold'}`}>{convoName(c)}</span>
                  <span className="small text-muted ms-auto text-nowrap">{timeAgo(c.lastMessage?.at || c.updatedAt)}</span>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <span className={`small text-truncate ${c.unread ? '' : 'text-muted'}`}>{c.lastMessage?.text || (c.type === 'project' ? 'Project chat' : 'No messages yet')}</span>
                  {c.unread > 0 && <span className="count-pill">{c.unread}</span>}
                </div>
              </div>
            </Link>
          ))}
        </aside>
        {id ? (
          <ChatPane key={id} id={id} onRead={onRead} onLeft={() => { navigate('/messages'); loadList(); }} />
        ) : (
          <div className="chat-pane d-grid" style={{ placeItems: 'center' }}>
            <div className="text-center text-muted p-4">
              <i className="bi bi-chat-square-heart fs-1 d-block mb-2" aria-hidden="true" />
              Pick a conversation or start a new one.
            </div>
          </div>
        )}
      </div>
      <NewChat show={newChat} onHide={() => setNewChat(false)} onCreated={(cid) => { setNewChat(false); loadList(); navigate(`/messages/${cid}`); }} />
    </div>
  );
}
