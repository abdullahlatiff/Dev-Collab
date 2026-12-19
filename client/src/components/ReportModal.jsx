import { useState } from 'react';
import { Modal, Button } from 'react-bootstrap';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';

const REASONS = [
  ['spam', 'Spam or advertising'],
  ['abuse', 'Harassment or abuse'],
  ['scam', 'Scam or fraud'],
  ['copyright', 'Stolen work / copyright'],
  ['inappropriate', 'Inappropriate content'],
  ['other', 'Something else'],
];

export default function ReportModal({ show, onHide, targetType, targetId }) {
  const toast = useToast();
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/reports', { targetType, targetId, reason, details });
      toast(data.message);
      onHide();
      setDetails('');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h5">Report this {targetType}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <fieldset>
          <legend className="form-label fs-6">What's wrong?</legend>
          {REASONS.map(([v, label]) => (
            <div key={v} className="form-check">
              <input className="form-check-input" type="radio" id={`r-${v}`} name="reason" checked={reason === v} onChange={() => setReason(v)} />
              <label className="form-check-label" htmlFor={`r-${v}`}>
                {label}
              </label>
            </div>
          ))}
        </fieldset>
        <label htmlFor="report-details" className="form-label mt-3">
          Details (optional)
        </label>
        <textarea id="report-details" className="form-control" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </Modal.Body>
      <Modal.Footer>
        <Button variant="" className="btn-soft" onClick={onHide}>
          Cancel
        </Button>
        <Button variant="danger" onClick={submit} disabled={busy}>
          Send report
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
