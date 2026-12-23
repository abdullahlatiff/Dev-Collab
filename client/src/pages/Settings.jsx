import { useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Modal, Button } from 'react-bootstrap';
import api, { imageUrl } from '../lib/api';
import { IMAGE_ACCEPT } from '../lib/files';
import useProfileImage from '../hooks/useProfileImage';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { Avatar, PageHeader, TagInput } from '../components/ui';
import { gradientFor } from '../lib/format';

const pick = (u) => ({
  name: u.name,
  kind: u.kind,
  headline: u.headline || '',
  bio: u.bio || '',
  location: u.location || '',
  availability: u.availability,
  skills: u.skills || [],
  links: { github: '', linkedin: '', website: '', twitter: '', ...u.links },
  experience: (u.experience || []).map(({ title, company, from, to, current, description }) => ({ title, company: company || '', from: from || '', to: to || '', current: !!current, description: description || '' })),
});

function ProfileForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState(() => pick(user));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const coverRef = useRef(null);
  const photo = useProfileImage();
  const choose = (kind) => (e) => {
    photo.upload(kind, e.target.files[0]);
    e.target.value = '';
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      // half-filled experience rows without a title are skipped
      const { data } = await api.patch('/users/me', { ...form, experience: form.experience.filter((x) => x.title.trim()) });
      setUser(data.user);
      toast('Profile saved');
    } catch (err) {
      toast(err.message, 'error');
      if (err.details) setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
    } finally {
      setBusy(false);
    }
  };

  const exp = form.experience;
  const setExp = (i, k, v) => set('experience', exp.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  return (
    <div className="row g-4">
      <form className="col-lg-8 d-flex flex-column gap-4" onSubmit={save} noValidate>
        <section className="dc-card p-4">
          <h2 className="h6 mb-3">Photo and cover</h2>
          <div className="d-flex align-items-center gap-3">
            <Avatar user={user} size={72} />
            <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} hidden onChange={choose('avatar')} />
            <button type="button" className="btn btn-soft btn-sm" onClick={() => fileRef.current.click()} disabled={!!photo.busy}>
              {photo.busy === 'avatar' ? 'Saving…' : 'Upload photo'}
            </button>
            {user.avatar && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => photo.remove('avatar')} disabled={!!photo.busy}>
                Remove
              </button>
            )}
          </div>
          <div className="d-flex flex-wrap align-items-center gap-3 mt-3 pt-3 border-top">
            <div className="rounded-3 overflow-hidden" style={{ width: 168, height: 56, background: gradientFor(user.username) }}>
              {user.cover && <img src={imageUrl(user.cover)} alt="Your cover" className="w-100 h-100" style={{ objectFit: 'cover' }} />}
            </div>
            <input ref={coverRef} type="file" accept={IMAGE_ACCEPT} hidden onChange={choose('cover')} />
            <button type="button" className="btn btn-soft btn-sm" onClick={() => coverRef.current.click()} disabled={!!photo.busy}>
              {photo.busy === 'cover' ? 'Saving…' : 'Upload cover'}
            </button>
            {user.cover && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => photo.remove('cover')} disabled={!!photo.busy}>
                Remove
              </button>
            )}
          </div>
          <div className="form-text mt-2">JPG, PNG, WEBP or GIF, up to 5 MB. Wide pictures work best as covers.</div>
        </section>

        <section className="dc-card p-4">
          <h2 className="h6 mb-3">Basics</h2>
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="s-name" className="form-label">
                Name
              </label>
              <input id="s-name" className="form-control" maxLength={60} value={form.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <div className="col-md-6">
              <label htmlFor="s-kind" className="form-label">
                I am a
              </label>
              <select id="s-kind" className="form-select" value={form.kind} onChange={(e) => set('kind', e.target.value)}>
                <option value="developer">Developer</option>
                <option value="designer">Designer</option>
                <option value="creator">Creator</option>
              </select>
            </div>
            <div className="col-12">
              <label htmlFor="s-headline" className="form-label">
                Headline
              </label>
              <input id="s-headline" className="form-control" maxLength={100} placeholder="e.g. React developer who loves design systems" value={form.headline} onChange={(e) => set('headline', e.target.value)} />
            </div>
            <div className="col-12">
              <label htmlFor="s-bio" className="form-label">
                Bio
              </label>
              <textarea id="s-bio" className="form-control" rows={4} maxLength={1000} value={form.bio} onChange={(e) => set('bio', e.target.value)} />
              <div className="form-text">{form.bio.length}/1000</div>
            </div>
            <div className="col-md-6">
              <label htmlFor="s-loc" className="form-label">
                Location
              </label>
              <input id="s-loc" className="form-control" maxLength={60} value={form.location} onChange={(e) => set('location', e.target.value)} />
            </div>
            <div className="col-md-6">
              <span className="form-label d-block">Availability</span>
              <div className="btn-group w-100" role="group" aria-label="Availability">
                {[
                  ['open', 'Open to collaborate'],
                  ['busy', 'Busy'],
                ].map(([v, l]) => (
                  <button key={v} type="button" className={`btn btn-soft ${form.availability === v ? 'active' : ''}`} aria-pressed={form.availability === v} onClick={() => set('availability', v)}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="col-12">
              <label htmlFor="s-skills" className="form-label">
                Skills
              </label>
              <TagInput id="s-skills" value={form.skills} onChange={(v) => set('skills', v)} max={25} placeholder="React, Figma, Python…" />
            </div>
          </div>
        </section>

        <section className="dc-card p-4">
          <h2 className="h6 mb-3">Links</h2>
          <div className="row g-3">
            {['github', 'linkedin', 'website', 'twitter'].map((k) => (
              <div key={k} className="col-md-6">
                <label htmlFor={`s-${k}`} className="form-label text-capitalize">
                  {k === 'twitter' ? 'X / Twitter' : k}
                </label>
                <input id={`s-${k}`} type="url" className={`form-control ${errors[`links.${k}`] ? 'is-invalid' : ''}`} placeholder="https://" value={form.links[k]} onChange={(e) => set('links', { ...form.links, [k]: e.target.value })} />
                {errors[`links.${k}`] && <div className="invalid-feedback">{errors[`links.${k}`]}</div>}
              </div>
            ))}
          </div>
        </section>

        <section className="dc-card p-4">
          <div className="d-flex align-items-center mb-3">
            <h2 className="h6 mb-0 me-auto">Experience</h2>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => set('experience', [...exp, { title: '', company: '', from: '', to: '', current: false, description: '' }])} disabled={exp.length >= 15}>
              <i className="bi bi-plus" aria-hidden="true" /> Add
            </button>
          </div>
          {exp.length === 0 && <p className="small text-muted mb-0">Jobs, internships, freelance work or big projects.</p>}
          <div className="d-flex flex-column gap-3">
            {exp.map((x, i) => (
              <fieldset key={i} className="p-3 rounded-3" style={{ background: 'var(--dc-surface-2)' }}>
                <legend className="visually-hidden">Experience {i + 1}</legend>
                <div className="row g-2">
                  <div className="col-md-6">
                    <input className="form-control form-control-sm" placeholder="Title" aria-label="Title" maxLength={80} value={x.title} onChange={(e) => setExp(i, 'title', e.target.value)} />
                  </div>
                  <div className="col-md-6">
                    <input className="form-control form-control-sm" placeholder="Company / project" aria-label="Company" maxLength={80} value={x.company} onChange={(e) => setExp(i, 'company', e.target.value)} />
                  </div>
                  <div className="col-6 col-md-3">
                    <input type="month" className="form-control form-control-sm" aria-label="From" value={x.from} onChange={(e) => setExp(i, 'from', e.target.value)} />
                  </div>
                  <div className="col-6 col-md-3">
                    <input type="month" className="form-control form-control-sm" aria-label="To" value={x.to} disabled={x.current} onChange={(e) => setExp(i, 'to', e.target.value)} />
                  </div>
                  <div className="col-md-6 d-flex align-items-center gap-3">
                    <div className="form-check mb-0">
                      <input id={`cur-${i}`} type="checkbox" className="form-check-input" checked={x.current} onChange={(e) => setExp(i, 'current', e.target.checked)} />
                      <label htmlFor={`cur-${i}`} className="form-check-label small">
                        I work here now
                      </label>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm ms-auto" onClick={() => set('experience', exp.filter((_, j) => j !== i))}>
                      Remove
                    </button>
                  </div>
                  <div className="col-12">
                    <textarea className="form-control form-control-sm" rows={2} placeholder="What did you do?" aria-label="Description" maxLength={500} value={x.description} onChange={(e) => setExp(i, 'description', e.target.value)} />
                  </div>
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        <div className="d-flex justify-content-end gap-2">
          <Link to={`/u/${user.username}`} className="btn btn-soft">
            View profile
          </Link>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </form>

      <aside className="col-lg-4">
        <div className="dc-card p-4 rail">
          <h2 className="h6">Profile strength</h2>
          <div className="display-6 fw-bold">{user.completeness?.percent ?? 0}%</div>
          <div className="progress my-2">
            <div className="progress-bar" style={{ width: `${user.completeness?.percent ?? 0}%` }} />
          </div>
          {user.completeness?.tips?.length ? (
            <ul className="small text-muted ps-3 mb-0">
              {user.completeness.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <p className="small text-muted mb-0">Your profile is complete. Nice!</p>
          )}
          <p className="small text-muted mt-3 mb-0">Complete profiles show up higher in Collaborator Match and People.</p>
        </div>
      </aside>
    </div>
  );
}

function Account() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [del, setDel] = useState({ open: false, password: '', confirm: '' });
  const [busy, setBusy] = useState(false);

  const changePw = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast('New passwords do not match', 'error');
    setBusy(true);
    try {
      const { data } = await api.patch('/auth/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      toast(data.message);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    try {
      await api.delete('/auth/account', { data: { password: del.password, confirm: del.confirm } });
      await logout();
      toast('Your account was deleted', 'info');
      navigate('/');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4" style={{ maxWidth: 640 }}>
      <section className="dc-card p-4">
        <h2 className="h6">Account</h2>
        <p className="small text-muted mb-0">
          Signed in as <strong>{user.email}</strong> (@{user.username})
        </p>
      </section>

      <section className="dc-card p-4">
        <h2 className="h6">Appearance</h2>
        <div className="form-check form-switch mb-0">
          <input id="dark" type="checkbox" role="switch" className="form-check-input" checked={theme === 'dark'} onChange={toggle} />
          <label htmlFor="dark" className="form-check-label">
            Dark mode
          </label>
        </div>
      </section>

      <form className="dc-card p-4" onSubmit={changePw}>
        <h2 className="h6 mb-3">Change password</h2>
        <input type="text" autoComplete="username" value={user.email} readOnly hidden />
        {[
          ['currentPassword', 'Current password', 'current-password'],
          ['newPassword', 'New password', 'new-password'],
          ['confirm', 'Repeat new password', 'new-password'],
        ].map(([k, label, ac]) => (
          <div key={k} className="mb-3">
            <label htmlFor={`pw-${k}`} className="form-label">
              {label}
            </label>
            <input id={`pw-${k}`} type="password" className="form-control" autoComplete={ac} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} required />
          </div>
        ))}
        <p className="small text-muted">Changing your password signs you out on every other device.</p>
        <button type="submit" className="btn btn-primary" disabled={busy || !pw.currentPassword || !pw.newPassword}>
          Update password
        </button>
      </form>

      <section className="dc-card p-4" style={{ borderColor: 'rgba(248,113,113,0.4)' }}>
        <h2 className="h6 text-danger">Delete account</h2>
        <p className="small text-muted">Your profile, posts, comments and follows are removed. Projects you own go to the trash. Order records stay for the other side.</p>
        <button type="button" className="btn btn-outline-danger" onClick={() => setDel({ ...del, open: true })}>
          Delete my account
        </button>
      </section>

      <Modal show={del.open} onHide={() => setDel({ open: false, password: '', confirm: '' })} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5 text-danger">Delete your account?</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p>This can't be undone.</p>
          <label htmlFor="del-pw" className="form-label">
            Your password
          </label>
          <input id="del-pw" type="password" className="form-control mb-3" autoComplete="current-password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} />
          <label htmlFor="del-confirm" className="form-label">
            Type <strong>DELETE</strong> to confirm
          </label>
          <input id="del-confirm" className="form-control" value={del.confirm} onChange={(e) => setDel({ ...del, confirm: e.target.value })} />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="" className="btn-soft" onClick={() => setDel({ open: false, password: '', confirm: '' })}>
            Cancel
          </Button>
          <Button variant="danger" disabled={busy || del.confirm !== 'DELETE' || !del.password} onClick={deleteAccount}>
            Delete forever
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'profile';
  const welcome = params.get('welcome');

  return (
    <div>
      <PageHeader title="Settings" />
      {welcome && (
        <div className="ai-panel p-3 mb-4 d-flex align-items-center gap-3">
          <i className="bi bi-stars fs-4" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
          <div className="flex-grow-1">
            <strong>Welcome to Dev-Collab!</strong>
            <div className="small text-muted">Add your skills and a short bio so the right people and projects can find you.</div>
          </div>
          <button type="button" className="btn-close" aria-label="Dismiss" onClick={() => setParams({ tab })} />
        </div>
      )}
      <ul className="nav nav-pills dc-tabs gap-1 mb-4" role="tablist">
        {[
          ['profile', 'Profile'],
          ['account', 'Account & security'],
        ].map(([v, l]) => (
          <li key={v} className="nav-item" role="presentation">
            <button type="button" role="tab" aria-selected={tab === v} className={`nav-link ${tab === v ? 'active' : ''}`} onClick={() => setParams({ tab: v })}>
              {l}
            </button>
          </li>
        ))}
      </ul>
      {tab === 'profile' ? <ProfileForm /> : <Account />}
    </div>
  );
}
