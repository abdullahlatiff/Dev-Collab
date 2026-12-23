import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import { useToast } from '../context/ToastContext';
import { Cover, EmptyState, Loader, StatusBadge } from '../components/ui';
import { money } from '../lib/format';

// pretty-print card number in groups of 4 as the user types
const groupCard = (v) => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
const formatExpiry = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

export default function Checkout() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, loading, error } = useFetch(`/projects/${projectId}`, [], { fresh: true });
  const [card, setCard] = useState({ name: '', number: '', expiry: '', cvc: '' });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null);

  if (loading) return <Loader />;
  if (error) return <EmptyState icon="bi-bag-x" title="Project not found" />;
  const { project, access } = data;

  if (done)
    return (
      <div className="dc-card p-5 text-center mx-auto" style={{ maxWidth: 560 }}>
        <div className="mx-auto mb-3 d-grid rounded-circle" style={{ width: 64, height: 64, placeItems: 'center', background: 'rgba(52,211,153,0.15)' }}>
          <i className="bi bi-check-lg fs-2 text-success" aria-hidden="true" />
        </div>
        <h1 className="h4">Payment successful</h1>
        <p className="text-muted">
          {done.mode === 'transfer' ? `You are now the owner of "${done.projectTitle}".` : `You bought a copy of "${done.projectTitle}". The files are unlocked.`}
          <br />
          Reference {done.paymentRef} · {money(done.amount)} (simulated)
        </p>
        <div className="d-flex justify-content-center gap-2">
          <Link to={done.mode === 'transfer' ? `/workspace/${project._id}` : `/projects/${project._id}`} className="btn btn-primary">
            {done.mode === 'transfer' ? 'Open workspace' : 'Go to files'}
          </Link>
          <Link to="/orders" className="btn btn-soft">
            View orders
          </Link>
        </div>
      </div>
    );

  if (project.sale.mode === 'none' || access.isOwner)
    return <EmptyState icon="bi-bag-x" title={access.isOwner ? "You can't buy your own project" : 'This project is not for sale'} action={<Link to={`/projects/${project._id}`} className="btn btn-primary btn-sm">Back to project</Link>} />;
  if (access.boughtCopy) return <EmptyState icon="bi-bag-check" title="You already own a copy" action={<Link to={`/projects/${project._id}`} className="btn btn-primary btn-sm">Go to files</Link>} />;

  const pay = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const { data: res } = await api.post('/market/checkout', { projectId: project._id, card });
      setDone(res.order);
      toast('Payment successful (simulated)');
    } catch (err) {
      if (err.details) setErrors(Object.fromEntries(err.details.map((d) => [d.field.replace('card.', ''), d.message])));
      else toast(err.message, 'error');
      if (err.status === 409) navigate(`/projects/${project._id}`);
    } finally {
      setBusy(false);
    }
  };

  const field = (k, label, props) => (
    <div className={props.col || 'col-12'}>
      <label htmlFor={`c-${k}`} className="form-label">
        {label}
      </label>
      <input id={`c-${k}`} className={`form-control ${errors[k] ? 'is-invalid' : ''}`} value={card[k]} aria-describedby={errors[k] ? `c-${k}-err` : undefined} {...props.input} />
      {errors[k] && (
        <div id={`c-${k}-err`} className="invalid-feedback">
          {errors[k]}
        </div>
      )}
    </div>
  );

  return (
    <div className="row g-4 justify-content-center">
      <div className="col-lg-6">
        <h1 className="h3 mb-1">Checkout</h1>
        <p className="text-muted">
          <i className="bi bi-shield-check me-1" aria-hidden="true" /> Simulated payment. Nothing is charged and only the last 4 digits are kept.
        </p>
        <form className="dc-card p-4" onSubmit={pay} noValidate>
          <div className="alert alert-info small py-2">
            Test card: <strong>4242 4242 4242 4242</strong>, any future date, any 3 digits.
          </div>
          <div className="row g-3">
            {field('name', 'Name on card', { input: { autoComplete: 'cc-name', onChange: (e) => setCard({ ...card, name: e.target.value }) } })}
            {field('number', 'Card number', { input: { inputMode: 'numeric', autoComplete: 'cc-number', placeholder: '1234 5678 9012 3456', onChange: (e) => setCard({ ...card, number: groupCard(e.target.value) }) } })}
            {field('expiry', 'Expiry', { col: 'col-6', input: { inputMode: 'numeric', autoComplete: 'cc-exp', placeholder: 'MM/YY', onChange: (e) => setCard({ ...card, expiry: formatExpiry(e.target.value) }) } })}
            {field('cvc', 'CVC', { col: 'col-6', input: { inputMode: 'numeric', autoComplete: 'cc-csc', maxLength: 4, placeholder: '123', onChange: (e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, '') }) } })}
          </div>
          <div className="form-check mt-3">
            <input id="agree" type="checkbox" className="form-check-input" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <label htmlFor="agree" className="form-check-label small">
              {project.sale.mode === 'transfer' ? 'I understand I will become the owner of this project and can refund within 7 days.' : 'I understand I get a copy of the files and can refund within 7 days.'}
            </label>
          </div>
          <button type="submit" className="btn btn-gradient w-100 mt-3" disabled={busy || !agree}>
            {busy ? 'Processing…' : `Pay ${money(project.sale.price)}`}
          </button>
        </form>
      </div>
      <aside className="col-lg-4">
        <div className="dc-card p-3 rail">
          <Cover project={project} />
          <div className="d-flex align-items-center gap-2">
            <StatusBadge status={project.status} />
            <span className="chip">{project.sale.mode === 'transfer' ? 'Full ownership' : 'Copy'}</span>
          </div>
          <h2 className="h5 mb-0">{project.title}</h2>
          <p className="small text-muted mb-0">{project.summary}</p>
          <hr className="my-1" />
          <div className="d-flex justify-content-between">
            <span>Total</span>
            <strong>{money(project.sale.price)}</strong>
          </div>
          <ul className="small text-muted ps-3 mb-0">
            {project.sale.mode === 'transfer' ? (
              <>
                <li>You become the owner of the project page and workspace</li>
                <li>The current team stays on the project</li>
              </>
            ) : (
              <li>Download all project files ({project.files.length})</li>
            )}
            <li>7-day refund window</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
