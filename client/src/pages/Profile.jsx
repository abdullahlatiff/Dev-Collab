import { useRef, useState } from 'react';
import Img from '../components/Img';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import api, { imageUrl } from '../lib/api';
import { IMAGE_ACCEPT } from '../lib/files';
import useFetch from '../hooks/useFetch';
import useProfileImage from '../hooks/useProfileImage';
import { useAuth } from '../context/AuthContext';
import ProjectCard from '../components/ProjectCard';
import PostCard from '../components/PostCard';
import ReportModal from '../components/ReportModal';
import ImageViewer from '../components/ImageViewer';
import { FollowButton } from '../components/UserCard';
import { Avatar, EmptyState, Loader } from '../components/ui';
import { gradientFor } from '../lib/format';

const LINK_ICONS = { github: 'bi-github', linkedin: 'bi-linkedin', website: 'bi-globe', twitter: 'bi-twitter-x' };

function Posts({ username }) {
  const { data, setData, loading } = useFetch(`/feed?author=${username}`, [], { keep: true });
  if (loading) return <Loader />;
  if (!data?.items.length) return <EmptyState icon="bi-chat-square-text" title="No posts yet" />;
  return (
    <div className="d-flex flex-column gap-3" style={{ maxWidth: 720 }}>
      {data.items.map((p) => (
        <PostCard
          key={p._id}
          post={p}
          onChange={(id, change) => setData((d) => ({ ...d, items: d.items.map((x) => (x._id === id ? change(x) : x)) }))}
          onDeleted={(id) => setData((d) => ({ ...d, items: d.items.filter((x) => x._id !== id) }))}
        />
      ))}
    </div>
  );
}

export default function Profile() {
  const { username } = useParams();
  const { user: me } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, setData } = useFetch(`/users/${username}`);
  const [tab, setTab] = useState('projects');
  const [report, setReport] = useState(false);
  const [viewing, setViewing] = useState(null); // 'avatar' or 'cover'
  const pickers = { avatar: useRef(null), cover: useRef(null) };
  const photo = useProfileImage((u) => setData((d) => ({ ...d, user: { ...d.user, avatar: u.avatar, cover: u.cover }, completeness: u.completeness })));

  if (loading) return <Loader />;
  if (error) return <EmptyState icon="bi-person-x" title="User not found" />;

  const { user, projects, isMe, isFollowing, postsCount, completeness } = data;

  const message = async () => {
    if (!me) return navigate('/login');
    const { data: c } = await api.post('/chat/conversations/direct', { userId: user._id });
    navigate(`/messages/${c.conversation._id}`);
  };

  return (
    <div className="d-flex flex-column gap-4">
      <section className="dc-card overflow-hidden">
        <div className="profile-cover" style={{ background: gradientFor(user.username) }}>
          {user.cover && (
            <button type="button" className="open-cover" onClick={() => setViewing('cover')} aria-label={`View ${user.name}'s cover`}>
              <Img src={imageUrl(user.cover)} />
            </button>
          )}
          {isMe && (
            <div className="tools">
              <button type="button" className="btn btn-sm on-image" onClick={() => pickers.cover.current.click()} disabled={!!photo.busy}>
                <i className="bi bi-image me-1" aria-hidden="true" /> {photo.busy === 'cover' ? 'Saving…' : user.cover ? 'Change cover' : 'Add cover'}
              </button>
              {user.cover && (
                <button type="button" className="btn btn-sm on-image" onClick={() => photo.remove('cover')} disabled={!!photo.busy} aria-label="Remove cover">
                  <i className="bi bi-trash" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
        {isMe &&
          ['avatar', 'cover'].map((kind) => (
            <input
              key={kind}
              ref={pickers[kind]}
              type="file"
              accept={IMAGE_ACCEPT}
              hidden
              onChange={(e) => {
                photo.upload(kind, e.target.files[0]);
                e.target.value = ''; // lets the same file be picked again
              }}
            />
          ))}
        <div className="px-3 px-md-4 pb-4">
          <div className="position-relative d-flex flex-wrap align-items-end gap-3" style={{ marginTop: -48 }}>
            <div className="profile-photo">
              {user.avatar ? (
                <button type="button" className="open-photo" onClick={() => setViewing('avatar')} aria-label={`View ${user.name}'s photo`}>
                  <Avatar user={user} size={104} ring />
                </button>
              ) : (
                <Avatar user={user} size={104} ring />
              )}
              {isMe && (
                <button type="button" className="btn btn-icon on-image change-photo" onClick={() => pickers.avatar.current.click()} disabled={!!photo.busy} aria-label="Change photo" title="Change photo">
                  <i className={`bi ${photo.busy === 'avatar' ? 'bi-hourglass-split' : 'bi-camera'}`} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="ms-auto d-flex gap-2 mb-1">
              {isMe ? (
                <Link to="/settings" className="btn btn-soft">
                  <i className="bi bi-pencil me-1" aria-hidden="true" /> Edit profile
                </Link>
              ) : (
                <>
                  <FollowButton userId={user._id} initial={isFollowing} size="md" onChange={(f) => setData({ ...data, isFollowing: f, user: { ...user, followersCount: user.followersCount + (f ? 1 : -1) } })} />
                  <button type="button" className="btn btn-soft" onClick={message}>
                    <i className="bi bi-chat-dots me-1" aria-hidden="true" /> Message
                  </button>
                  {me && (
                    <Dropdown align="end">
                      <Dropdown.Toggle as="button" className="btn btn-soft btn-icon" aria-label="More options">
                        <i className="bi bi-three-dots" aria-hidden="true" />
                      </Dropdown.Toggle>
                      <Dropdown.Menu>
                        <Dropdown.Item onClick={() => setReport(true)}>Report user</Dropdown.Item>
                      </Dropdown.Menu>
                    </Dropdown>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="mt-3">
            <h1 className="h3 mb-0">{user.name}</h1>
            <div className="text-muted">
              @{user.username} · <span className="text-capitalize">{user.kind}</span>
              {user.location && (
                <>
                  {' '}
                  · <i className="bi bi-geo-alt" aria-hidden="true" /> {user.location}
                </>
              )}
            </div>
            {user.headline && <p className="mt-2 mb-1 fw-semibold">{user.headline}</p>}
            {user.bio && <p className="text-muted mb-2" style={{ maxWidth: 680, whiteSpace: 'pre-wrap' }}>{user.bio}</p>}
            <div className="d-flex flex-wrap align-items-center gap-3 mt-2 small">
              <span className={`chip ${user.availability === 'open' ? 'chip-accent' : ''}`}>
                <i className={`bi ${user.availability === 'open' ? 'bi-circle-fill text-success' : 'bi-moon'}`} style={{ fontSize: '0.5rem' }} aria-hidden="true" />
                {user.availability === 'open' ? 'Open to collaborate' : 'Busy right now'}
              </span>
              <span>
                <strong>{user.followersCount}</strong> <span className="text-muted">followers</span>
              </span>
              <span>
                <strong>{user.followingCount}</strong> <span className="text-muted">following</span>
              </span>
              {Object.entries(user.links || {})
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <a key={k} href={v} target="_blank" rel="noopener noreferrer me" className="text-muted" aria-label={k}>
                    <i className={`bi ${LINK_ICONS[k]} fs-5`} aria-hidden="true" />
                  </a>
                ))}
            </div>
            {user.skills?.length > 0 && (
              <div className="d-flex flex-wrap gap-1 mt-3">
                {user.skills.map((s) => (
                  <span key={s} className="chip">
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <ImageViewer images={[{ src: imageUrl(user[viewing || 'avatar']), alt: viewing === 'cover' ? `${user.name}'s cover` : `${user.name}'s photo` }]} start={viewing ? 0 : null} onHide={() => setViewing(null)} />

      {isMe && completeness?.percent < 100 && (
        <section className="dc-card p-3 p-md-4 d-flex flex-wrap gap-3 align-items-center">
          <div style={{ minWidth: 200 }} className="flex-grow-1">
            <div className="d-flex justify-content-between small mb-1">
              <strong>Profile {completeness.percent}% complete</strong>
            </div>
            <div className="progress mb-2">
              <div className="progress-bar" style={{ width: `${completeness.percent}%` }} />
            </div>
            <div className="small text-muted">Next: {completeness.tips[0]}</div>
          </div>
          <Link to="/settings" className="btn btn-primary btn-sm">
            Complete profile
          </Link>
        </section>
      )}

      <ul className="nav nav-pills dc-tabs gap-1" role="tablist">
        {[
          ['projects', `Projects (${projects.length})`],
          ['posts', `Posts (${postsCount})`],
          ['about', 'Experience'],
        ].map(([v, label]) => (
          <li key={v} className="nav-item" role="presentation">
            <button type="button" role="tab" aria-selected={tab === v} className={`nav-link ${tab === v ? 'active' : ''}`} onClick={() => setTab(v)}>
              {label}
            </button>
          </li>
        ))}
      </ul>

      {tab === 'projects' &&
        (projects.length ? (
          <div className="row g-3">
            {projects.map((p) => (
              <div key={p._id} className="col-sm-6 col-xl-4">
                <ProjectCard project={{ ...p, owner: String(p.owner) === user._id ? user : p.owner }} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon="bi-folder2" title="No public projects yet" />
        ))}

      {tab === 'posts' && <Posts username={user.username} />}

      {tab === 'about' &&
        (user.experience?.length ? (
          <div className="dc-card p-4 d-flex flex-column gap-3" style={{ maxWidth: 720 }}>
            {user.experience.map((x) => (
              <div key={x._id} className="d-flex gap-3">
                <div className="d-grid rounded-3 flex-shrink-0" style={{ width: 40, height: 40, placeItems: 'center', background: 'var(--dc-surface-2)' }}>
                  <i className="bi bi-briefcase" aria-hidden="true" />
                </div>
                <div>
                  <div className="fw-semibold">{x.title}</div>
                  <div className="small text-muted">
                    {x.company} · {x.from || '?'} – {x.current ? 'Present' : x.to || '?'}
                  </div>
                  {x.description && <p className="small mb-0 mt-1">{x.description}</p>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon="bi-briefcase" title="No experience added" />
        ))}

      <ReportModal show={report} onHide={() => setReport(false)} targetType="user" targetId={user._id} />
    </div>
  );
}
