import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import useDebounce from '../hooks/useDebounce';
import UserCard from '../components/UserCard';
import { EmptyState, ErrorBox, PageHeader, Pagination } from '../components/ui';

export default function People() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const debounced = useDebounce(q, 350);
  const { data, loading, updating, error, reload } = useFetch(`/users?${params.toString()}`, [], { keepPrevious: true });
  const kind = params.get('kind') || '';
  const available = params.get('available') === 'true';
  const page = Number(params.get('page')) || 1;

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('q') || '') !== debounced) update({ q: debounced });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <PageHeader title="People" subtitle="Developers, designers and creators on Dev-Collab." />
      <div className="d-flex flex-wrap gap-2 mb-4">
        <div className="search-box" style={{ maxWidth: 360 }}>
          <i className="bi bi-search" aria-hidden="true" />
          <input className="form-control" type="search" placeholder="Name, skill or headline" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="btn-group" role="group" aria-label="Filter by type">
          {[
            ['', 'Everyone'],
            ['developer', 'Developers'],
            ['designer', 'Designers'],
            ['creator', 'Creators'],
          ].map(([v, l]) => (
            <button key={v} type="button" className={`btn btn-soft ${kind === v ? 'active' : ''}`} aria-pressed={kind === v} onClick={() => update({ kind: v })}>
              {l}
            </button>
          ))}
        </div>
        <div className="form-check form-switch align-self-center ms-1">
          <input id="avail" type="checkbox" role="switch" className="form-check-input" checked={available} onChange={(e) => update({ available: e.target.checked ? 'true' : '' })} />
          <label htmlFor="avail" className="form-check-label">
            Open to collaborate
          </label>
        </div>
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading ? (
        <div className="row g-3" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="col-sm-6 col-lg-4 col-xl-3">
              <div className="skeleton" style={{ height: 190, borderRadius: 16 }} />
            </div>
          ))}
        </div>
      ) : data?.items.length === 0 ? (
        <EmptyState icon="bi-people" title="No one found" text="Try a different skill or clear the filters." />
      ) : (
        <div className="row g-3" style={{ opacity: updating ? 0.6 : 1, transition: 'opacity 0.15s' }}>
          {data?.items.map((p) => (
            <div key={p._id} className="col-sm-6 col-lg-4 col-xl-3">
              <UserCard person={p} />
            </div>
          ))}
        </div>
      )}
      <Pagination page={page} pages={data?.pages} onChange={(p) => update({ page: String(p) })} />
    </div>
  );
}
