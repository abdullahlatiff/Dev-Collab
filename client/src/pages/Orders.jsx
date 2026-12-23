import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import { useToast } from '../context/ToastContext';
import { ConfirmModal, EmptyState, ErrorBox, Loader, PageHeader } from '../components/ui';
import { money, timeAgo } from '../lib/format';

export default function Orders() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'sales' ? 'sales' : 'purchases';
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(`/market/orders?as=${tab === 'sales' ? 'seller' : 'buyer'}`);
  const [refund, setRefund] = useState(null);
  const [reason, setReason] = useState('');

  const doRefund = async () => {
    try {
      await api.post(`/market/orders/${refund._id}/refund`, { reason });
      toast('Refund done (simulated)');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
    setRefund(null);
    setReason('');
  };

  return (
    <div>
      <PageHeader title="Orders" subtitle="All payments are simulated. No real money moves." />
      <ul className="nav nav-pills dc-tabs gap-1 mb-4" role="tablist">
        {[
          ['purchases', 'Purchases'],
          ['sales', 'Sales'],
        ].map(([v, l]) => (
          <li key={v} className="nav-item" role="presentation">
            <button type="button" role="tab" aria-selected={tab === v} className={`nav-link ${tab === v ? 'active' : ''}`} onClick={() => setParams({ tab: v })}>
              {l}
            </button>
          </li>
        ))}
      </ul>

      <ErrorBox error={error} onRetry={reload} />
      {loading ? (
        <Loader />
      ) : (
        <>
          <div className="row g-3 mb-4">
            {[
              [tab === 'sales' ? 'Revenue' : 'Spent', money(data?.summary.total)],
              ['Orders', data?.summary.count],
              ['Refunded', data?.summary.refunded],
            ].map(([l, v]) => (
              <div key={l} className="col-4">
                <div className="dc-card stat-tile">
                  <div className="small text-muted">{l}</div>
                  <div className="value">{v}</div>
                </div>
              </div>
            ))}
          </div>

          {!data?.items.length ? (
            <EmptyState
              icon={tab === 'sales' ? 'bi-graph-up' : 'bi-bag'}
              title={tab === 'sales' ? 'No sales yet' : 'No purchases yet'}
              text={tab === 'sales' ? 'List a project for sale from its edit page.' : 'Browse projects for sale and pick one up.'}
              action={
                tab === 'purchases' && (
                  <Link to="/explore?forSale=true" className="btn btn-primary btn-sm">
                    Browse projects for sale
                  </Link>
                )
              }
            />
          ) : (
            <div className="dc-card table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th scope="col">Project</th>
                    <th scope="col">{tab === 'sales' ? 'Buyer' : 'Seller'}</th>
                    <th scope="col">Type</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Date</th>
                    <th scope="col">Status</th>
                    {tab === 'purchases' && <th scope="col"><span className="visually-hidden">Actions</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((o) => {
                    const other = tab === 'sales' ? o.buyer : o.seller;
                    return (
                      <tr key={o._id}>
                        <td>
                          {/* a paid copy stays reachable after the seller deletes the project */}
                          {o.project && (!o.project.deletedAt || (tab === 'purchases' && o.mode === 'copy' && o.status === 'paid')) ? <Link to={`/projects/${o.project._id}`}>{o.projectTitle}</Link> : o.projectTitle}
                          <div className="small text-muted">{o.paymentRef} · card •••• {o.cardLast4}</div>
                        </td>
                        <td>{other ? <Link to={`/u/${other.username}`}>{other.name}</Link> : <span className="text-muted">Deleted user</span>}</td>
                        <td>
                          <span className="chip">{o.mode === 'transfer' ? 'Ownership' : 'Copy'}</span>
                        </td>
                        <td className="fw-semibold">{money(o.amount)}</td>
                        <td className="small">{timeAgo(o.createdAt)}</td>
                        <td>
                          <span className={`chip ${o.status === 'paid' ? 'text-success' : 'text-warning'} text-capitalize`}>{o.status}</span>
                        </td>
                        {tab === 'purchases' && (
                          <td className="text-end">
                            {o.canRefund ? (
                              <button type="button" className="btn btn-soft btn-sm" onClick={() => setRefund(o)}>
                                Refund
                              </button>
                            ) : (
                              o.status === 'paid' && <span className="small text-muted">Refund window closed</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <ConfirmModal
        show={!!refund}
        title="Ask for a refund?"
        body={refund?.mode === 'transfer' ? 'The project goes back to the seller and you lose access to it.' : 'You will lose access to the project files.'}
        confirmLabel="Refund"
        danger
        onConfirm={doRefund}
        onHide={() => setRefund(null)}
      >
        <label htmlFor="refund-reason" className="form-label">
          Reason (optional)
        </label>
        <input id="refund-reason" className="form-control" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </ConfirmModal>
    </div>
  );
}
