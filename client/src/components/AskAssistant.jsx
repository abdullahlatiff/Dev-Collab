import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import {} from './ui';
import Markdown from './Markdown';

const STARTERS = ['Find abandoned React projects', 'How does buying a project work?', 'How do I find collaborators?'];

// floating "Ask Dev-Collab" chat
export default function AskAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'assistant', text: "Hi! I'm the Dev-Collab assistant. Ask me to find projects or explain how anything here works." },
  ]);
  const [projects, setProjects] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy]);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const send = async (q) => {
    const question = (q ?? text).trim();
    if (!question || busy) return;
    const next = [...messages, { role: 'user', text: question }];
    setMessages(next);
    setText('');
    setBusy(true);
    try {
      // the greeting is ours, the model only needs the real conversation
      const { data } = await api.post('/browse/assistant', { messages: next.slice(1).slice(-12) });
      setMessages((m) => [...m, { role: 'assistant', text: data.reply }]);
      setProjects(data.projects || []);
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: `Sorry, ${e.message.toLowerCase()}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="ai-fab" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close assistant' : 'Ask AI assistant'} aria-expanded={open}>
        <i className={`bi ${open ? 'bi-x-lg' : 'bi-stars'}`} aria-hidden="true" />
        <span>{open ? 'Close' : 'Ask AI'}</span>
      </button>
      {open && (
        <section className="ai-window dc-card ai-panel" role="dialog" aria-label="Ask Dev-Collab">
          <header className="d-flex align-items-center gap-2 p-3 border-bottom">
            <i className="bi bi-stars" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
            <strong>Ask Dev-Collab</strong>
            <button type="button" className="btn btn-ghost btn-sm ms-auto" onClick={() => { setMessages(messages.slice(0, 1)); setProjects([]); }}>
              Clear
            </button>
          </header>
          <div className="flex-grow-1 overflow-auto p-3 d-flex flex-column gap-2" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`bubble ${m.role === 'user' ? 'mine' : 'theirs'}`} style={{ maxWidth: '88%' }}>
                {m.role === 'assistant' ? <Markdown>{m.text}</Markdown> : m.text}
              </div>
            ))}
            {busy && <div className="bubble theirs text-muted">Thinking…</div>}
            {projects.length > 0 && !busy && (
              <div className="d-flex flex-wrap gap-2">
                {projects.map((p) => (
                  <Link key={p._id} to={`/projects/${p._id}`} className="chip chip-accent" onClick={() => setOpen(false)}>
                    <i className="bi bi-folder2-open" aria-hidden="true" /> {p.title}
                  </Link>
                ))}
              </div>
            )}
            {messages.length === 1 && (
              <div className="d-flex flex-column gap-2 mt-2">
                {STARTERS.map((s) => (
                  <button key={s} type="button" className="btn btn-soft btn-sm text-start" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>
          <form
            className="p-2 border-top d-flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input ref={inputRef} className="form-control" placeholder="Ask anything…" aria-label="Message the assistant" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-icon" disabled={busy || !text.trim()} aria-label="Send">
              <i className="bi bi-send" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
