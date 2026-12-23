import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import useDebounce from '../hooks/useDebounce';
import { StatusBadge } from './ui';

// global search with suggestions (combobox pattern from the WAI-ARIA practices)
// compact: on phones it shows as an icon until it's tapped
export default function SearchBar({ compact = false }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ projects: [], tech: [] });
  const [active, setActive] = useState(-1);
  const debounced = useDebounce(q, 250);
  const navigate = useNavigate();
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (debounced.trim().length < 2) {
      setData({ projects: [], tech: [] });
      return;
    }
    let live = true;
    api.get('/browse/suggest', { params: { q: debounced } }).then((r) => live && setData(r.data)).catch(() => {});
    return () => {
      live = false;
    };
  }, [debounced]);

  useEffect(() => {
    const close = (e) => !boxRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // Ctrl+K (Cmd+K on a Mac) jumps to search from anywhere
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const options = [
    ...data.projects.map((p) => ({ key: p._id, label: p.title, status: p.status, go: () => navigate(`/projects/${p._id}`) })),
    ...data.tech.map((t) => ({ key: `t-${t}`, label: t, tech: true, go: () => navigate(`/explore?tech=${encodeURIComponent(t)}`) })),
  ];

  const submit = (e) => {
    e.preventDefault();
    if (active >= 0 && options[active]) options[active].go();
    else if (q.trim()) navigate(`/explore?q=${encodeURIComponent(q.trim())}`);
    setOpen(false);
    setActive(-1);
    inputRef.current?.blur();
  };

  return (
    <form className={`search-box ${compact ? 'compact' : ''}`} role="search" onSubmit={submit} ref={boxRef}>
      <i className="bi bi-search" aria-hidden="true" />
      <input
        ref={inputRef}
        className="form-control"
        type="search"
        placeholder="Search projects, tech…"
        aria-keyshortcuts="Control+K Meta+K"
        aria-label="Search projects"
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls="search-options"
        aria-activedescendant={active >= 0 ? `opt-${active}` : undefined}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, options.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, -1));
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {!q && (
        <kbd className="d-none d-lg-block" aria-hidden="true">
          Ctrl K
        </kbd>
      )}
      {open && options.length > 0 && (
        <ul id="search-options" role="listbox" className="search-pop dc-card list-unstyled mb-0">
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`opt-${i}`}
              role="option"
              aria-selected={i === active}
              className={`dropdown-item d-flex align-items-center gap-2 py-2 ${i === active ? 'bg-body-tertiary' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault();
                o.go();
                setOpen(false);
                inputRef.current?.blur();
              }}
            >
              <i className={`bi ${o.tech ? 'bi-cpu' : 'bi-folder2'} text-muted`} aria-hidden="true" />
              <span className="text-truncate">{o.label}</span>
              {o.status && <span className="ms-auto"><StatusBadge status={o.status} /></span>}
              {o.tech && <span className="ms-auto small text-muted">tech</span>}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
