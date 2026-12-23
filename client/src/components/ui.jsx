import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal, Button, Spinner } from 'react-bootstrap';
import { imageUrl } from '../lib/api';
import Img from './Img';
import { gradientFor, initials, STATUS_LABEL } from '../lib/format';

export function Avatar({ user, size = 36, ring = false, online = false, link = false }) {
  const [broken, setBroken] = useState(null);
  const photo = user?.avatar && broken !== user.avatar; // a photo that fails to load falls back to initials
  const inner = (
    <span className={`avatar ${ring ? 'avatar-ring' : ''}`} style={{ width: size, height: size, fontSize: size * 0.38, background: gradientFor(user?.username || user?.name) }} aria-hidden="true">
      {photo ? <Img src={imageUrl(user.avatar)} onError={() => setBroken(user.avatar)} /> : initials(user?.name)}
    </span>
  );
  const wrapped = online ? <span className="presence d-inline-flex">{inner}</span> : inner;
  if (link && user?.username)
    return (
      <Link to={`/u/${user.username}`} aria-label={`${user.name}'s profile`} className="d-inline-flex">
        {wrapped}
      </Link>
    );
  return wrapped;
}

export function Cover({ project, className = '', children }) {
  return (
    <div
      className={`cover ${project?.cover ? '' : 'cover-pattern'} ${className}`}
      style={{ background: gradientFor(project?.title) }}
    >
      {project?.cover ? <Img src={imageUrl(project.cover)} /> : <span className="position-relative px-3 text-center">{project?.title?.slice(0, 22)}</span>}
      {children}
    </div>
  );
}

export const StatusBadge = ({ status }) => <span className={`status status-${status}`}>{STATUS_LABEL[status] || status}</span>;

export function Loader({ label = 'Loading' }) {
  return (
    <div className="d-flex justify-content-center align-items-center py-5 text-muted gap-2" role="status">
      <Spinner animation="border" size="sm" /> <span>{label}…</span>
    </div>
  );
}

export function SkeletonCards({ n = 6 }) {
  return (
    <div className="row g-3">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="col-sm-6 col-xl-4">
          <div className="dc-card p-0 overflow-hidden" aria-hidden="true">
            <div className="skeleton" style={{ aspectRatio: '16/9', borderRadius: 0 }} />
            <div className="p-3">
              <div className="skeleton mb-2" style={{ height: 16, width: '70%' }} />
              <div className="skeleton" style={{ height: 12, width: '90%' }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon = 'bi-inbox', title, text, action }) {
  return (
    <div className="dc-card text-center py-5 px-3">
      <div className="mx-auto mb-3 d-grid rounded-circle" style={{ width: 56, height: 56, placeItems: 'center', background: 'var(--dc-accent-soft)' }}>
        <i className={`bi ${icon} fs-4`} style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
      </div>
      <h3 className="h6 mb-1">{title}</h3>
      {text && <p className="text-muted small mb-3 mx-auto" style={{ maxWidth: 380 }}>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
      <i className="bi bi-exclamation-triangle" aria-hidden="true" />
      <span className="flex-grow-1">{error.message || String(error)}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
      <div>
        <h1 className="h3 mb-1">{title}</h1>
        {subtitle && <p className="text-muted mb-0">{subtitle}</p>}
      </div>
      {actions && <div className="d-flex gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

export function Pagination({ page, pages, onChange }) {
  if (!pages || pages <= 1) return null;
  return (
    <nav className="d-flex justify-content-center align-items-center gap-2 mt-4" aria-label="Pages">
      <button type="button" className="btn btn-soft btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <i className="bi bi-chevron-left" aria-hidden="true" /> Prev
      </button>
      <span className="text-muted small px-2">
        Page {page} of {pages}
      </span>
      <button type="button" className="btn btn-soft btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next <i className="bi bi-chevron-right" aria-hidden="true" />
      </button>
    </nav>
  );
}

export function ConfirmModal({ show, title, body, confirmLabel = 'Confirm', danger = false, onConfirm, onHide, busy = false, children }) {
  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h5">{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {body && <p className="mb-2">{body}</p>}
        {children}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="" className="btn-soft" onClick={onHide}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
          {busy && <Spinner size="sm" className="me-2" />}
          {confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

// chips input: type and press Enter or comma
export function TagInput({ value = [], onChange, placeholder = 'Type and press Enter', max = 15, id, suggestions = [] }) {
  const [text, setText] = useState('');
  const add = (raw) => {
    const t = raw.trim().replace(/,$/, '');
    if (!t || value.some((v) => v.toLowerCase() === t.toLowerCase()) || value.length >= max) return;
    onChange([...value, t]);
  };
  const listId = id ? `${id}-list` : undefined;
  return (
    <div>
      <div className="form-control d-flex flex-wrap gap-2 align-items-center" style={{ minHeight: 42 }}>
        {value.map((t) => (
          <span key={t} className="chip chip-accent">
            {t}
            <button type="button" className="btn-close btn-close-sm" style={{ fontSize: '0.55rem' }} aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((v) => v !== t))} />
          </span>
        ))}
        <input
          id={id}
          list={listId}
          className="border-0 bg-transparent flex-grow-1"
          style={{ outline: 'none', color: 'inherit', minWidth: 120 }}
          value={text}
          placeholder={value.length >= max ? `Max ${max}` : placeholder}
          disabled={value.length >= max}
          onChange={(e) => {
            if (e.target.value.endsWith(',')) {
              add(e.target.value);
              setText('');
            } else setText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(text);
              setText('');
            } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => {
            add(text);
            setText('');
          }}
        />
      </div>
      {listId && (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}
