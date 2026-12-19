import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthFrame from './AuthFrame';

const KINDS = [
  { value: 'developer', icon: 'bi-code-slash', label: 'Developer' },
  { value: 'designer', icon: 'bi-palette', label: 'Designer' },
  { value: 'creator', icon: 'bi-camera-video', label: 'Creator' },
];

function strength(pw) {
  let s = 0;
  if (pw.length >= 8) s += 1;
  if (pw.length >= 12) s += 1;
  if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) s += 1;
  if (/[^A-Za-z0-9]/.test(pw)) s += 1;
  return s;
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', kind: 'developer' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const s = strength(form.password);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setErrors({});
    setBusy(true);
    try {
      await register(form);
      navigate('/settings?welcome=1', { replace: true });
    } catch (err) {
      setError(err.message);
      if (err.details) setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
    } finally {
      setBusy(false);
    }
  };

  const field = (k, label, props = {}) => (
    <div className="mb-3">
      <label htmlFor={k} className="form-label">
        {label}
      </label>
      <input id={k} className={`form-control ${errors[k] ? 'is-invalid' : ''}`} value={form[k]} onChange={set(k)} aria-describedby={errors[k] ? `${k}-err` : undefined} required {...props} />
      {errors[k] && (
        <div id={`${k}-err`} className="invalid-feedback">
          {errors[k]}
        </div>
      )}
    </div>
  );

  return (
    <AuthFrame title="Create your account" subtitle="Join developers, designers and creators.">
      <form onSubmit={submit} noValidate>
        {error && !Object.keys(errors).length && (
          <div className="alert alert-danger py-2" role="alert">
            {error}
          </div>
        )}
        <fieldset className="mb-3">
          <legend className="form-label fs-6">I am a…</legend>
          <div className="d-flex gap-2">
            {KINDS.map((k) => (
              <label key={k.value} className={`btn btn-soft flex-fill ${form.kind === k.value ? 'active' : ''}`} style={form.kind === k.value ? { borderColor: 'var(--dc-accent)' } : undefined}>
                <input type="radio" name="kind" value={k.value} className="visually-hidden" checked={form.kind === k.value} onChange={set('kind')} />
                <i className={`bi ${k.icon} d-block mb-1`} aria-hidden="true" />
                <span className="small">{k.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {field('name', 'Full name', { autoComplete: 'name' })}
        {field('username', 'Username', { autoComplete: 'username', placeholder: 'letters, numbers, _' })}
        {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
        {field('password', 'Password', { type: 'password', autoComplete: 'new-password', placeholder: 'At least 8 characters with a number' })}
        <div className="d-flex gap-1 mb-1" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex-fill rounded" style={{ height: 4, background: i < s ? ['#f87171', '#fbbf24', '#60a5fa', '#34d399'][s - 1] : 'var(--dc-surface-3)' }} />
          ))}
        </div>
        <p className="small text-muted mb-4">{form.password ? ['Too weak', 'Weak', 'Okay', 'Good', 'Strong'][s] : ' '}</p>
        <button type="submit" className="btn btn-gradient w-100" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
        <p className="text-center text-muted small mt-4 mb-0">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </AuthFrame>
  );
}
