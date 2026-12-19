import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from './ui';

const MAX = 2000;

export default function PostComposer({ onPosted }) {
  const { user } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [myProjects, setMyProjects] = useState(null);
  const [showProjects, setShowProjects] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const pickProjects = async () => {
    setShowProjects((s) => !s);
    if (myProjects === null) {
      const { data } = await api.get('/projects/mine?tab=published');
      setMyProjects(data.items);
    }
  };

  const addFiles = (list) => {
    const imgs = [...list].filter((f) => f.type.startsWith('image/'));
    if (imgs.some((f) => f.size > 5 * 1024 * 1024)) toast('Images must be under 5 MB', 'error');
    setFiles((cur) => [...cur, ...imgs.filter((f) => f.size <= 5 * 1024 * 1024)].slice(0, 4));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim() && !files.length && !projectId) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('text', text);
      if (projectId) fd.append('projectId', projectId);
      files.forEach((f) => fd.append('images', f));
      const { data } = await api.post('/feed/posts', fd);
      onPosted?.(data.post);
      setText('');
      setFiles([]);
      setProjectId('');
      setShowProjects(false);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const shared = myProjects?.find((p) => p._id === projectId);

  return (
    <form className="dc-card p-3 p-md-4" onSubmit={submit}>
      <div className="d-flex gap-3">
        <Avatar user={user} size={42} />
        <div className="flex-grow-1 min-w-0">
          <label htmlFor="composer" className="visually-hidden">
            Write a post
          </label>
          <textarea
            id="composer"
            className="form-control border-0 px-0 bg-transparent shadow-none"
            rows={text.length > 80 ? 4 : 2}
            placeholder={`What are you building, ${user?.name?.split(' ')[0]}? Use #tags`}
            value={text}
            maxLength={MAX}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => e.clipboardData.files.length && addFiles(e.clipboardData.files)}
          />
          {previews.length > 0 && (
            <div className="d-flex gap-2 flex-wrap my-2">
              {previews.map((src, i) => (
                <div key={src} className="position-relative">
                  <img src={src} alt={`Selected image ${i + 1}`} className="rounded-3" style={{ width: 96, height: 96, objectFit: 'cover' }} />
                  <button type="button" className="btn btn-sm btn-dark position-absolute top-0 end-0 m-1 py-0 px-1" aria-label={`Remove image ${i + 1}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                    <i className="bi bi-x" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {shared && (
            <div className="chip chip-accent my-2">
              <i className="bi bi-folder2" aria-hidden="true" /> Sharing: {shared.title}
              <button type="button" className="btn-close btn-close-sm" style={{ fontSize: '0.55rem' }} aria-label="Stop sharing project" onClick={() => setProjectId('')} />
            </div>
          )}
          {showProjects && (
            <div className="my-2">
              {myProjects === null ? (
                <div className="skeleton" style={{ height: 36 }} />
              ) : myProjects.length === 0 ? (
                <p className="small text-muted mb-0">You have no published projects yet.</p>
              ) : (
                <select className="form-select form-select-sm" aria-label="Choose a project to share" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">Choose a project to share…</option>
                  {myProjects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          <div className="d-flex align-items-center gap-1 border-top pt-2 mt-1">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => addFiles(e.target.files)} />
            <button type="button" className="post-action" onClick={() => fileRef.current.click()} disabled={files.length >= 4}>
              <i className="bi bi-image" aria-hidden="true" /> Image
            </button>
            <button type="button" className="post-action" onClick={pickProjects} aria-expanded={showProjects}>
              <i className="bi bi-folder2-open" aria-hidden="true" /> Project
            </button>
            <span className={`small ms-auto me-2 ${text.length > MAX - 100 ? 'text-warning' : 'text-muted'}`}>{text.length > 0 && `${text.length}/${MAX}`}</span>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy || (!text.trim() && !files.length && !projectId)}>
              {busy ? 'Posting…' : 'Post'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
