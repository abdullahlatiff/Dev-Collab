import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Offcanvas } from 'react-bootstrap';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProjectCard from '../components/ProjectCard';
import { EmptyState, ErrorBox, PageHeader, Pagination, SkeletonCards } from '../components/ui';
import { STATUS_LABEL } from '../lib/format';

const SORTS = [
  ['new', 'Newest'],
  ['trending', 'Trending'],
  ['popular', 'Most viewed'],
  ['updated', 'Recently updated'],
  ['price-asc', 'Price: low to high'],
  ['price-desc', 'Price: high to low'],
];

function Filters({ params, update, meta }) {
  const statuses = (params.get('status') || '').split(',').filter(Boolean);
  const techs = (params.get('tech') || '').split(',').filter(Boolean);
  const toggleList = (key, list, v) => update({ [key]: (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]).join(',') });
  const [price, setPrice] = useState({ min: params.get('minPrice') || '', max: params.get('maxPrice') || '' });

  return (
    <div className="d-flex flex-column gap-4">
      <div>
        <label htmlFor="f-cat" className="form-label">
          Category
        </label>
        <select id="f-cat" className="form-select" value={params.get('category') || ''} onChange={(e) => update({ category: e.target.value })}>
          <option value="">All categories</option>
          {meta?.categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className="form-label fs-6">Status</legend>
        {Object.entries(STATUS_LABEL).map(([v, label]) => (
          <div key={v} className="form-check">
            <input id={`st-${v}`} type="checkbox" className="form-check-input" checked={statuses.includes(v)} onChange={() => toggleList('status', statuses, v)} />
            <label htmlFor={`st-${v}`} className="form-check-label">
              {label}
            </label>
          </div>
        ))}
      </fieldset>

      <fieldset>
        <legend className="form-label fs-6">Availability</legend>
        <div className="form-check form-switch">
          <input id="f-collab" type="checkbox" role="switch" className="form-check-input" checked={params.get('openToCollab') === 'true'} onChange={(e) => update({ openToCollab: e.target.checked ? 'true' : '' })} />
          <label htmlFor="f-collab" className="form-check-label">
            Open to collaborate
          </label>
        </div>
        <div className="form-check form-switch">
          <input id="f-sale" type="checkbox" role="switch" className="form-check-input" checked={params.get('forSale') === 'true'} onChange={(e) => update({ forSale: e.target.checked ? 'true' : '', saleMode: '' })} />
          <label htmlFor="f-sale" className="form-check-label">
            For sale
          </label>
        </div>
        {params.get('forSale') === 'true' && (
          <select className="form-select form-select-sm mt-2" aria-label="Sale type" value={params.get('saleMode') || ''} onChange={(e) => update({ saleMode: e.target.value })}>
            <option value="">Any sale type</option>
            <option value="copy">Buy a copy</option>
            <option value="transfer">Full ownership</option>
          </select>
        )}
      </fieldset>

      <fieldset>
        <legend className="form-label fs-6">Price (USD)</legend>
        <form
          className="d-flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ minPrice: price.min, maxPrice: price.max });
          }}
        >
          <input type="number" min="0" className="form-control form-control-sm" placeholder="Min" aria-label="Minimum price" value={price.min} onChange={(e) => setPrice({ ...price, min: e.target.value })} />
          <input type="number" min="0" className="form-control form-control-sm" placeholder="Max" aria-label="Maximum price" value={price.max} onChange={(e) => setPrice({ ...price, max: e.target.value })} />
          <button type="submit" className="btn btn-soft btn-sm" aria-label="Apply price">
            <i className="bi bi-check2" aria-hidden="true" />
          </button>
        </form>
      </fieldset>

      {meta?.tech?.length > 0 && (
        <fieldset>
          <legend className="form-label fs-6">Tech stack</legend>
          <div className="d-flex flex-wrap gap-1">
            {meta.tech.map((t) => (
              <button key={t} type="button" className={`chip ${techs.includes(t) ? 'chip-accent' : ''}`} aria-pressed={techs.includes(t)} onClick={() => toggleList('tech', techs, t)}>
                {t}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}

export default function Explore() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const { data: meta } = useFetch('/browse/meta');
  const recs = useFetch(user && !params.toString() ? '/browse/recommended' : null);
  const page = Number(params.get('page')) || 1;
  const query = params.toString();

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    api
      .get(`/browse/projects?${query}`)
      .then((r) => live && setResult(r.data))
      .catch((e) => live && setError(e))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [query]);

  // every filter lives in the URL, so a filtered view can be shared as a link
  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };

  const activeCount = ['category', 'status', 'tech', 'openToCollab', 'forSale', 'minPrice', 'maxPrice'].filter((k) => params.get(k)).length;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('Link to these results copied', 'info', null, 2000);
    } catch {
      window.prompt('Copy this link', window.location.href);
    }
  };

  return (
    <div>
      <PageHeader
        title="Explore projects"
        subtitle={params.get('q') ? `Results for "${params.get('q')}"` : 'Find something to build, finish, buy or join.'}
        actions={
          <>
            <button type="button" className="btn btn-soft d-xl-none" onClick={() => setShowFilters(true)}>
              <i className="bi bi-sliders me-1" aria-hidden="true" /> Filters {activeCount > 0 && <span className="count-pill ms-1">{activeCount}</span>}
            </button>
            <button type="button" className="btn btn-soft" onClick={copyLink} aria-label="Copy link to these results">
              <i className="bi bi-link-45deg" aria-hidden="true" />
            </button>
            <select className="form-select" style={{ width: 'auto' }} aria-label="Sort by" value={params.get('sort') || 'new'} onChange={(e) => update({ sort: e.target.value })}>
              {SORTS.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </>
        }
      />

      {recs.data?.items?.length > 0 && (
        <section className="mb-4" aria-labelledby="recs">
          <h2 id="recs" className="h6 d-flex align-items-center gap-2 mb-3">
            <i className="bi bi-stars" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" /> Picked for you
          </h2>
          <div className="row g-3">
            {recs.data.items.slice(0, 3).map(({ project, reason }) => (
              <div key={project._id} className="col-md-4">
                <ProjectCard project={project} reason={reason} />
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="row g-4">
        <aside className="col-xl-3 d-none d-xl-block" aria-label="Filters">
          <div className="dc-card p-3 rail" style={{ top: 88 }}>
            <div className="d-flex justify-content-between align-items-center">
              <h2 className="h6 mb-0">Filters</h2>
              {activeCount > 0 && (
                <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setParams(params.get('q') ? { q: params.get('q') } : {})}>
                  Clear all
                </button>
              )}
            </div>
            <Filters key={query} params={params} update={update} meta={meta} />
          </div>
        </aside>

        <div className="col-xl-9">
          <ErrorBox error={error} />
          {loading && !result ? (
            <SkeletonCards />
          ) : result?.items.length === 0 ? (
            <EmptyState icon="bi-search" title="No projects match" text="Try removing a filter or searching for something broader." />
          ) : (
            <>
              <p className="small text-muted" aria-live="polite">
                {result?.total} project{result?.total === 1 ? '' : 's'}
              </p>
              <div className="row g-3" style={{ opacity: loading ? 0.6 : 1 }}>
                {result?.items.map((p) => (
                  <div key={p._id} className="col-sm-6 col-lg-4">
                    <ProjectCard project={p} />
                  </div>
                ))}
              </div>
              <Pagination page={page} pages={result?.pages} onChange={(p) => update({ page: String(p) })} />
            </>
          )}
        </div>
      </div>

      <Offcanvas show={showFilters} onHide={() => setShowFilters(false)} placement="start">
        <Offcanvas.Header closeButton>
          <Offcanvas.Title>Filters</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <Filters key={query} params={params} update={update} meta={meta} />
        </Offcanvas.Body>
      </Offcanvas>
    </div>
  );
}
