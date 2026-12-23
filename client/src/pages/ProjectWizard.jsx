import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { UPLOAD, imageUrl } from '../lib/api';
import { IMAGE_ACCEPT, shrinkImage } from '../lib/files';
import useFetch from '../hooks/useFetch';
import { useToast } from '../context/ToastContext';
import { Cover, Loader, TagInput, EmptyState } from '../components/ui';
import Markdown from '../components/Markdown';
import { fileSize, money, STATUS_LABEL, timeAgo } from '../lib/format';

const STEPS = ['Basics', 'Details', 'Media & files', 'Collab & sale', 'Review'];
const EMPTY = {
  title: '',
  summary: '',
  description: '',
  category: 'Web App',
  status: 'idea',
  progress: 0,
  techStack: [],
  tags: [],
  rolesNeeded: [],
  repoUrl: '',
  demoUrl: '',
  openToCollab: true,
  sale: { mode: 'none', price: 0, keepSeller: false },
};
const EDITABLE = Object.keys(EMPTY);

function AiCoach({ form, onApply }) {
  const toast = useToast();
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const run = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/projects/ai/coach', { notes, status: form.status, category: form.category });
      setResult(data.suggestion);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ai-panel p-3 p-md-4 mb-4">
      <div className="d-flex align-items-center gap-2 mb-2">
        <i className="bi bi-stars" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
        <h2 className="h6 mb-0">AI Project Coach</h2>
      </div>
      <p className="small text-muted">Dump your rough notes: what it does, what's built, what's missing. The coach turns them into a clean title, summary, description, tags and a price range.</p>
      <label htmlFor="coach-notes" className="visually-hidden">
        Rough notes
      </label>
      <textarea id="coach-notes" className="form-control mb-2" rows={3} maxLength={4000} placeholder="e.g. half done react + node app for booking study rooms in uni, login works, calendar is broken, no admin panel yet…" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <button type="button" className="btn btn-gradient btn-sm" onClick={run} disabled={busy || notes.trim().length < 20}>
        {busy ? 'Writing…' : 'Polish my notes'}
      </button>
      {result && (
        <div className="mt-3 p-3 rounded-3" style={{ background: 'var(--dc-surface-2)' }}>
          <div className="fw-semibold">{result.title}</div>
          <div className="small text-muted mb-2">{result.summary}</div>
          <div className="d-flex flex-wrap gap-1 mb-2">
            {[...result.techStack, ...result.tags.map((t) => `#${t}`)].map((t) => (
              <span key={t} className="chip">
                {t}
              </span>
            ))}
          </div>
          {result.priceRange?.max > 0 && <div className="small mb-2">Suggested price: {money(result.priceRange.min)} – {money(result.priceRange.max)}</div>}
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { onApply(result); setResult(null); toast('Applied, you can still edit everything'); }}>
              Use this
            </button>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setResult(null)}>
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Uploads({ project, setProject }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const coverRef = useRef(null);
  const imgRef = useRef(null);
  const fileRef = useRef(null);

  const upload = async (kind, files) => {
    if (!files?.length) return;
    setBusy(kind);
    const fd = new FormData();
    const field = kind === 'cover' ? 'cover' : kind;
    // project files are downloads, so only pictures are resized
    const ready = kind === 'files' ? [...files] : await Promise.all([...files].map((f) => shrinkImage(f)));
    ready.forEach((f) => fd.append(field, f));
    try {
      const { data } = await api.post(`/projects/${project._id}/${kind}`, fd, UPLOAD);
      setProject((p) => ({ ...p, ...data }));
      toast('Uploaded');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const remove = async (kind, fileId) => {
    try {
      const { data } = await api.delete(`/projects/${project._id}/${kind}/${fileId}`);
      setProject((p) => ({ ...p, ...data }));
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <div>
        <h2 className="h6">Cover image</h2>
        <div className="row g-3 align-items-center">
          <div className="col-md-5">
            <Cover project={project} />
          </div>
          <div className="col-md-7">
            <input ref={coverRef} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => upload('cover', e.target.files)} />
            <button type="button" className="btn btn-soft" onClick={() => coverRef.current.click()} disabled={busy === 'cover'}>
              <i className="bi bi-upload me-1" aria-hidden="true" /> {busy === 'cover' ? 'Uploading…' : project.cover ? 'Change cover' : 'Upload cover'}
            </button>
            <p className="small text-muted mt-2 mb-0">16:9 works best. JPG, PNG or WEBP up to 5 MB. Without one we generate a gradient.</p>
          </div>
        </div>
      </div>

      <div>
        <h2 className="h6">Screenshots</h2>
        <div className="row g-2 mb-2">
          {project.images.map((img) => (
            <div key={img.fileId} className="col-4 col-md-3 position-relative">
              <img src={imageUrl(img.fileId)} alt={img.name} className="w-100 rounded-3" style={{ aspectRatio: '4/3', objectFit: 'cover' }} />
              <button type="button" className="btn btn-sm btn-dark position-absolute top-0 end-0 m-2 py-0 px-1" aria-label={`Remove ${img.name}`} onClick={() => remove('images', img.fileId)}>
                <i className="bi bi-x" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <input ref={imgRef} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={(e) => upload('images', e.target.files)} />
        <div className="dropzone" role="button" tabIndex={0} onClick={() => imgRef.current.click()} onKeyDown={(e) => e.key === 'Enter' && imgRef.current.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload('images', e.dataTransfer.files); }}>
          <i className="bi bi-images fs-4 d-block mb-1" aria-hidden="true" />
          {busy === 'images' ? 'Uploading…' : 'Drop screenshots here or click to choose (up to 8)'}
        </div>
      </div>

      <div>
        <h2 className="h6">Project files</h2>
        <p className="small text-muted">Source zip, docs, assets. Only you, your team and buyers can download these.</p>
        <ul className="list-unstyled d-flex flex-column gap-2">
          {project.files.map((f) => (
            <li key={f.fileId} className="d-flex align-items-center gap-2 p-2 rounded-3" style={{ background: 'var(--dc-surface-2)' }}>
              <i className="bi bi-file-earmark-zip" aria-hidden="true" />
              <span className="text-truncate">{f.name}</span>
              <span className="small text-muted">{fileSize(f.size)}</span>
              <button type="button" className="btn btn-ghost btn-sm ms-auto" aria-label={`Remove ${f.name}`} onClick={() => remove('files', f.fileId)}>
                <i className="bi bi-trash" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <input ref={fileRef} type="file" multiple hidden accept=".zip,.tar,.gz,.tgz,.pdf,.txt,.md,.rar,.7z" onChange={(e) => upload('files', e.target.files)} />
        <div className="dropzone" role="button" tabIndex={0} onClick={() => fileRef.current.click()} onKeyDown={(e) => e.key === 'Enter' && fileRef.current.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload('files', e.dataTransfer.files); }}>
          <i className="bi bi-file-earmark-arrow-up fs-4 d-block mb-1" aria-hidden="true" />
          {busy === 'files' ? 'Uploading…' : 'Drop files here or click (zip, tar, pdf, md · max 25 MB each)'}
        </div>
      </div>
    </div>
  );
}

export default function ProjectWizard() {
  const { id: routeId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [id, setId] = useState(routeId || null);
  const existing = useFetch(routeId ? `/projects/${routeId}` : null, [], { fresh: true });
  const meta = useFetch('/browse/meta');
  const [project, setProject] = useState(null); // server copy (files, cover, isDraft…)
  const [form, setForm] = useState(EMPTY);
  const [step, setStep] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [preview, setPreview] = useState(false);
  // saves run one at a time and always send the newest form, so typing during a save is never lost
  const formRef = useRef(EMPTY);
  const idRef = useRef(routeId || null);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    if (!existing.data) return;
    const p = existing.data.project;
    if (!existing.data.access.isOwner) {
      navigate(`/projects/${p._id}`, { replace: true });
      return;
    }
    setProject(p);
    formRef.current = Object.fromEntries(EDITABLE.map((k) => [k, p[k] ?? EMPTY[k]]));
    setForm(formRef.current);
    setStep(p.isDraft ? p.wizardStep || 1 : 1);
    setSavedAt(p.updatedAt);
  }, [existing.data, navigate]);

  const change = (update) => {
    formRef.current = update(formRef.current);
    revision.current += 1;
    setForm(formRef.current);
    setDirty(true);
  };
  const set = (k, v) => change((f) => ({ ...f, [k]: v }));

  // draft autosave: 1.2s after the last change
  useEffect(() => {
    if (!dirty) return undefined;
    const t = setTimeout(() => save(), 1200);
    return () => clearTimeout(t);
  }, [form, dirty]); // eslint-disable-line react-hooks/exhaustive-deps

  const payload = (extra = {}) => {
    const body = { ...formRef.current, ...extra };
    if (!body.title.trim()) body.title = 'Untitled project';
    if (body.sale.mode === 'none') body.sale = { ...body.sale, price: Number(body.sale.price) || 0 };
    else body.sale = { ...body.sale, price: Number(body.sale.price) };
    body.progress = Number(body.progress);
    return body;
  };

  function save() {
    const run = queue.current.then(saveNow);
    queue.current = run;
    return run;
  }

  async function saveNow() {
    const saved = revision.current;
    setSaving(true);
    setSaveError('');
    try {
      let data;
      if (!idRef.current) {
        ({ data } = await api.post('/projects', payload({ wizardStep: step })));
        idRef.current = data.project._id;
        setId(data.project._id);
        window.history.replaceState(null, '', `/projects/${data.project._id}/edit`);
      } else {
        ({ data } = await api.patch(`/projects/${idRef.current}`, payload({ wizardStep: step })));
      }
      setProject(data.project);
      savedRevision.current = saved;
      if (revision.current === saved) setDirty(false); // edited meanwhile: stay dirty, the next autosave picks it up
      setSavedAt(new Date());
      return data.project;
    } catch (e) {
      setSaveError(e.message);
      return null;
    } finally {
      setSaving(false);
    }
  }

  // waits for a running save, then saves whatever is still unsaved. False if that failed.
  const flush = async () => {
    await queue.current;
    while (!idRef.current || savedRevision.current !== revision.current) {
      if (!(await save())) {
        toast('Your latest changes could not be saved', 'error');
        return false;
      }
    }
    return true;
  };

  const go = async (n) => {
    if (n === 3 && !idRef.current) {
      if (!(await flush())) return;
    } else if (dirty) await save();
    setStep(n);
    window.scrollTo(0, 0);
  };

  const publish = async () => {
    if (!(await flush())) return;
    try {
      const { data } = await api.post(`/projects/${idRef.current}/publish`);
      toast('Project published 🎉');
      navigate(`/projects/${data.project._id}`);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (routeId && existing.loading) return <Loader />;
  if (routeId && existing.error) return <EmptyState icon="bi-folder-x" title="Project not found" />;

  const applyCoach = (s) => {
    change((f) => ({
      ...f,
      title: s.title || f.title,
      summary: s.summary || f.summary,
      description: s.description || f.description,
      tags: s.tags?.length ? s.tags : f.tags,
      techStack: s.techStack?.length ? s.techStack : f.techStack,
      sale: s.priceRange?.max ? { ...f.sale, price: f.sale.price || Math.round((s.priceRange.min + s.priceRange.max) / 2) } : f.sale,
    }));
  };

  const isPublished = project && !project.isDraft;
  const status = saving ? 'Saving…' : saveError ? `Not saved: ${saveError}` : dirty ? 'Unsaved changes' : savedAt ? `Saved ${timeAgo(savedAt)}` : 'Draft not saved yet';

  return (
    <div style={{ maxWidth: 960 }} className="mx-auto">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0 me-auto">{routeId || id ? (isPublished ? 'Edit project' : 'Continue your draft') : 'Share a project'}</h1>
        <span className={`small ${saveError ? 'text-danger' : 'text-muted'}`} aria-live="polite">
          <i className={`bi ${saving ? 'bi-arrow-repeat' : saveError ? 'bi-exclamation-circle' : 'bi-cloud-check'} me-1`} aria-hidden="true" />
          {status}
        </span>
        {(id || project) && (
          <Link to={`/projects/${id || project._id}`} className="btn btn-soft btn-sm">
            View page
          </Link>
        )}
      </div>

      <ol className="wizard-steps list-unstyled mb-4" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-fill d-flex">
            <button type="button" className={`wizard-step w-100 ${step === i + 1 ? 'active' : step > i + 1 ? 'done' : ''}`} onClick={() => go(i + 1)} aria-current={step === i + 1 ? 'step' : undefined} disabled={i >= 2 && !form.title.trim() && !id}>
              <span className="num">{step > i + 1 ? <i className="bi bi-check" aria-hidden="true" /> : i + 1}</span>
              <span className="label">{label}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="dc-card p-3 p-md-4">
        {step === 1 && (
          <>
            <AiCoach form={form} onApply={applyCoach} />
            <div className="row g-3">
              <div className="col-12">
                <label htmlFor="title" className="form-label">
                  Title
                </label>
                <input id="title" className="form-control form-control-lg" maxLength={100} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Give it a clear, short name" />
              </div>
              <div className="col-12">
                <label htmlFor="summary" className="form-label">
                  One-line summary
                </label>
                <input id="summary" className="form-control" maxLength={200} value={form.summary} onChange={(e) => set('summary', e.target.value)} placeholder="What does it do, in one sentence?" />
                <div className="form-text">{form.summary.length}/200</div>
              </div>
              <div className="col-md-4">
                <label htmlFor="category" className="form-label">
                  Category
                </label>
                <select id="category" className="form-select" value={form.category} onChange={(e) => set('category', e.target.value)}>
                  {(meta.data?.categories || [EMPTY.category]).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-4">
                <label htmlFor="status" className="form-label">
                  Status
                </label>
                <select id="status" className="form-select" value={form.status} onChange={(e) => set('status', e.target.value)}>
                  {Object.entries(STATUS_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-4">
                <label htmlFor="progress" className="form-label">
                  Progress: {form.progress}%
                </label>
                <input id="progress" type="range" className="form-range mt-2" min="0" max="100" step="5" value={form.progress} onChange={(e) => set('progress', Number(e.target.value))} />
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <div className="row g-3">
            <div className="col-12">
              <div className="d-flex align-items-center mb-2">
                <label htmlFor="description" className="form-label mb-0 me-auto">
                  Description <span className="text-muted fw-normal small">(Markdown supported)</span>
                </label>
                <div className="btn-group btn-group-sm" role="group" aria-label="Editor mode">
                  <button type="button" className={`btn btn-soft ${!preview ? 'active' : ''}`} onClick={() => setPreview(false)}>
                    Write
                  </button>
                  <button type="button" className={`btn btn-soft ${preview ? 'active' : ''}`} onClick={() => setPreview(true)}>
                    Preview
                  </button>
                </div>
              </div>
              {preview ? (
                <div className="form-control" style={{ minHeight: 260 }}>
                  <Markdown>{form.description || '_Nothing to preview yet._'}</Markdown>
                </div>
              ) : (
                <textarea id="description" className="form-control font-monospace" rows={12} maxLength={20000} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder={'## Overview\nWhat is it and why did you start it?\n\n## What\'s done\n- ...\n\n## What\'s left\n- ...'} />
              )}
            </div>
            <div className="col-md-6">
              <label htmlFor="tech" className="form-label">
                Tech stack
              </label>
              <TagInput id="tech" value={form.techStack} onChange={(v) => set('techStack', v)} placeholder="React, Node…" suggestions={meta.data?.tech || []} />
            </div>
            <div className="col-md-6">
              <label htmlFor="tags" className="form-label">
                Tags
              </label>
              <TagInput id="tags" value={form.tags} onChange={(v) => set('tags', v.map((t) => t.toLowerCase()))} max={10} placeholder="education, ai…" />
            </div>
            <div className="col-12">
              <label htmlFor="roles" className="form-label">
                Roles you need
              </label>
              <TagInput id="roles" value={form.rolesNeeded} onChange={(v) => set('rolesNeeded', v)} max={8} placeholder="UI designer, Backend developer…" />
            </div>
            <div className="col-md-6">
              <label htmlFor="repo" className="form-label">
                Repository URL
              </label>
              <input id="repo" type="url" className="form-control" placeholder="https://github.com/…" value={form.repoUrl} onChange={(e) => set('repoUrl', e.target.value)} />
            </div>
            <div className="col-md-6">
              <label htmlFor="demo" className="form-label">
                Live demo URL
              </label>
              <input id="demo" type="url" className="form-control" placeholder="https://…" value={form.demoUrl} onChange={(e) => set('demoUrl', e.target.value)} />
            </div>
          </div>
        )}

        {step === 3 && project && <Uploads project={project} setProject={setProject} />}

        {step === 4 && (
          <div className="d-flex flex-column gap-4">
            <div className="form-check form-switch">
              <input id="collab" type="checkbox" role="switch" className="form-check-input" checked={form.openToCollab} onChange={(e) => set('openToCollab', e.target.checked)} />
              <label htmlFor="collab" className="form-check-label">
                <strong>Open to collaborators</strong>
                <div className="small text-muted">People can send requests to join and the AI can suggest matches.</div>
              </label>
            </div>

            <fieldset>
              <legend className="h6">Marketplace</legend>
              <div className="row g-2">
                {[
                  ['none', 'bi-x-circle', 'Not for sale', 'Only collaboration.'],
                  ['copy', 'bi-files', 'Sell copies', 'Many buyers can buy and download the files. You keep the project.'],
                  ['transfer', 'bi-arrow-left-right', 'Transfer ownership', 'One buyer becomes the new owner of the project and workspace.'],
                ].map(([v, icon, label, text]) => (
                  <div key={v} className="col-md-4">
                    <label className={`dc-card pick p-3 h-100 d-block ${form.sale.mode === v ? 'border-primary' : ''}`} style={{ borderWidth: form.sale.mode === v ? 2 : 1 }}>
                      <input type="radio" name="sale" className="visually-hidden" checked={form.sale.mode === v} onChange={() => set('sale', { ...form.sale, mode: v })} />
                      <i className={`bi ${icon} fs-5 d-block mb-2`} style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
                      <div className="fw-semibold">{label}</div>
                      <div className="small text-muted">{text}</div>
                    </label>
                  </div>
                ))}
              </div>
            </fieldset>

            {form.sale.mode !== 'none' && (
              <div className="row g-3 align-items-end">
                <div className="col-md-4">
                  <label htmlFor="price" className="form-label">
                    Price (USD, simulated)
                  </label>
                  <div className="input-group">
                    <span className="input-group-text">$</span>
                    <input id="price" type="number" min="1" max="100000" className="form-control" value={form.sale.price} onChange={(e) => set('sale', { ...form.sale, price: e.target.value })} />
                  </div>
                </div>
                {form.sale.mode === 'transfer' && (
                  <div className="col-md-8">
                    <div className="form-check">
                      <input id="keep" type="checkbox" className="form-check-input" checked={form.sale.keepSeller} onChange={(e) => set('sale', { ...form.sale, keepSeller: e.target.checked })} />
                      <label htmlFor="keep" className="form-check-label">
                        Keep me on the team as a collaborator after the sale
                      </label>
                    </div>
                  </div>
                )}
                <p className="small text-muted mb-0">Buyers can refund within 7 days. For ownership sales, a refund gives the project back to you.</p>
              </div>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="row g-4">
            <div className="col-md-5">{project && <Cover project={{ ...project, title: form.title }} />}</div>
            <div className="col-md-7">
              <h2 className="h4">{form.title || 'Untitled project'}</h2>
              <p className="text-muted">{form.summary || 'No summary yet'}</p>
              <ul className="list-unstyled small d-flex flex-column gap-1">
                <li>
                  <i className={`bi ${form.summary.length >= 10 ? 'bi-check-circle text-success' : 'bi-circle text-muted'} me-2`} aria-hidden="true" />
                  Summary
                </li>
                <li>
                  <i className={`bi ${form.description.length >= 30 ? 'bi-check-circle text-success' : 'bi-circle text-muted'} me-2`} aria-hidden="true" />
                  Description (30+ characters)
                </li>
                <li>
                  <i className={`bi ${form.techStack.length ? 'bi-check-circle text-success' : 'bi-circle text-muted'} me-2`} aria-hidden="true" />
                  Tech stack (recommended)
                </li>
                <li>
                  <i className={`bi ${project?.cover || project?.images?.length ? 'bi-check-circle text-success' : 'bi-circle text-muted'} me-2`} aria-hidden="true" />
                  Cover or screenshots (recommended)
                </li>
              </ul>
              <p className="small mb-0">
                {form.openToCollab ? 'Open to collaborators' : 'Closed to collaborators'} · {form.sale.mode === 'none' ? 'Not for sale' : `${form.sale.mode === 'copy' ? 'Copies' : 'Ownership'} for ${money(form.sale.price)}`}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="d-flex justify-content-between mt-3">
        <button type="button" className="btn btn-soft" onClick={() => go(step - 1)} disabled={step === 1}>
          <i className="bi bi-arrow-left me-1" aria-hidden="true" /> Back
        </button>
        {step < 5 ? (
          <button type="button" className="btn btn-primary" onClick={() => go(step + 1)} disabled={step === 2 && !form.title.trim()}>
            Next <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
          </button>
        ) : isPublished ? (
          <button type="button" className="btn btn-gradient" onClick={async () => { if (await flush()) navigate(`/projects/${project._id}`); }}>
            Save & view
          </button>
        ) : (
          <button type="button" className="btn btn-gradient" onClick={publish}>
            <i className="bi bi-rocket-takeoff me-1" aria-hidden="true" /> Publish
          </button>
        )}
      </div>
    </div>
  );
}
