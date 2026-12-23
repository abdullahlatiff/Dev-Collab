import { useEffect, useMemo, useRef, useState } from 'react';
import api, { UPLOAD } from '../lib/api';
import { DOC_ACCEPT, IMAGE_ACCEPT, attachmentProblem, imageProblem, isImage, shrinkImage } from '../lib/files';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from './ui';
import { PendingFiles } from './Attachments';

const MAX = 2000;
const MAX_IMAGES = 4;
const MAX_DOCS = 3;

export default function PostComposer({ onPosted }) {
  const { user } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]); // pictures
  const [docs, setDocs] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [myProjects, setMyProjects] = useState(null);
  const [showProjects, setShowProjects] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const docRef = useRef(null);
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
    const imgs = [];
    const others = [];
    for (const f of list) {
      const problem = isImage(f) ? imageProblem(f) : attachmentProblem(f);
      if (problem) toast(problem, 'error');
      else (isImage(f) ? imgs : others).push(f);
    }
    if (files.length + imgs.length > MAX_IMAGES) toast(`A post can have up to ${MAX_IMAGES} images`, 'error');
    if (docs.length + others.length > MAX_DOCS) toast(`A post can have up to ${MAX_DOCS} files`, 'error');
    setFiles([...files, ...imgs].slice(0, MAX_IMAGES));
    setDocs([...docs, ...others].slice(0, MAX_DOCS));
  };
  const picked = (e) => {
    addFiles([...e.target.files]);
    e.target.value = ''; // lets the same file be picked again
  };
  const empty = !text.trim() && !files.length && !docs.length && !projectId;

  const submit = async (e) => {
    e.preventDefault();
    if (empty || busy) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('text', text);
      if (projectId) fd.append('projectId', projectId);
      (await Promise.all(files.map((f) => shrinkImage(f)))).forEach((f) => fd.append('images', f));
      docs.forEach((f) => fd.append('files', f));
      const { data } = await api.post('/feed/posts', fd, UPLOAD);
      onPosted?.(data.post);
      setText('');
      setFiles([]);
      setDocs([]);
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
    <form
      className="dc-card p-3 p-md-4"
      onSubmit={submit}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        addFiles([...e.dataTransfer.files]);
      }}
    >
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
          <PendingFiles files={docs} onRemove={(i) => setDocs(docs.filter((_, j) => j !== i))} />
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
          <div className="d-flex flex-wrap align-items-center gap-2 border-top pt-3 mt-1">
            <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={picked} />
            <input ref={docRef} type="file" accept={DOC_ACCEPT} multiple hidden onChange={picked} />
            <button type="button" className="btn btn-soft btn-sm text-nowrap" onClick={() => fileRef.current.click()} disabled={files.length >= MAX_IMAGES}>
              <i className="bi bi-image" aria-hidden="true" /> Image
            </button>
            <button type="button" className="btn btn-soft btn-sm text-nowrap" onClick={() => docRef.current.click()} disabled={docs.length >= MAX_DOCS}>
              <i className="bi bi-paperclip" aria-hidden="true" /> File
            </button>
            <button type="button" className="btn btn-soft btn-sm text-nowrap" onClick={pickProjects} aria-expanded={showProjects}>
              <i className="bi bi-folder2-open" aria-hidden="true" /> Project
            </button>
            <span className={`small ms-auto me-2 ${text.length > MAX - 100 ? 'text-warning' : 'text-muted'}`}>{text.length > 0 && `${text.length}/${MAX}`}</span>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy || empty}>
              {busy ? 'Posting…' : 'Post'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
