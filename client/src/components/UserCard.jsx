import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from './ui';

export function FollowButton({ userId, initial = false, size = 'sm', onChange }) {
  const { user } = useAuth();
  const toast = useToast();
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setFollowing(initial), [initial]);
  if (!user || user._id === userId) return null;

  const toggle = async () => {
    setBusy(true);
    try {
      if (following) await api.delete(`/users/${userId}/follow`);
      else await api.post(`/users/${userId}/follow`);
      setFollowing(!following);
      onChange?.(!following);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className={`btn btn-${size} ${following ? 'btn-soft' : 'btn-primary'}`} onClick={toggle} disabled={busy} aria-pressed={following}>
      {following ? 'Following' : 'Follow'}
    </button>
  );
}

// compact row for rails and lists
export function UserRow({ person, action }) {
  return (
    <div className="d-flex align-items-center gap-2">
      <Avatar user={person} size={38} link online={person.availability === 'open'} />
      <div className="min-w-0 flex-grow-1">
        <Link to={`/u/${person.username}`} className="fw-semibold text-reset d-block text-truncate small">
          {person.name}
        </Link>
        <div className="small text-muted text-truncate">{person.headline || `@${person.username}`}</div>
      </div>
      {action}
    </div>
  );
}

export default function UserCard({ person }) {
  return (
    <div className="dc-card dc-card-hover p-3 h-100 d-flex flex-column">
      <div className="d-flex align-items-center gap-3 mb-2">
        <Avatar user={person} size={52} online={person.availability === 'open'} />
        <div className="min-w-0">
          <Link to={`/u/${person.username}`} className="fw-semibold text-reset d-block text-truncate">
            {person.name}
          </Link>
          <div className="small text-muted text-capitalize">
            {person.kind} {person.location && `· ${person.location}`}
          </div>
        </div>
      </div>
      <p className="small text-muted clamp-2 mb-2">{person.headline || 'No headline yet'}</p>
      <div className="d-flex flex-wrap gap-1 mb-3">
        {person.skills?.slice(0, 4).map((s) => (
          <span key={s} className="chip">
            {s}
          </span>
        ))}
      </div>
      <div className="mt-auto d-flex align-items-center justify-content-between">
        <span className="small text-muted">{person.followersCount || 0} followers</span>
        <FollowButton userId={person._id} />
      </div>
    </div>
  );
}
