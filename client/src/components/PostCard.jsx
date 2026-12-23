import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import api, { imageUrl, postFileUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { timeAgo, money } from '../lib/format';
import { Avatar, Cover, StatusBadge, ConfirmModal } from './ui';
import Img from './Img';
import ReportModal from './ReportModal';
import ImageViewer from './ImageViewer';
import { FileLinks } from './Attachments';

// turn #tags and links in post text into clickable bits, everything else stays plain text
function RichText({ text }) {
  const parts = text.split(/(#[a-z0-9_]{2,30}|https?:\/\/[^\s]+)/gi);
  return (
    <p className="mb-2" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
      {parts.map((p, i) => {
        if (/^#[a-z0-9_]{2,30}$/i.test(p))
          return (
            <Link key={i} to={`/feed?tag=${p.slice(1).toLowerCase()}`} className="hashtag">
              {p}
            </Link>
          );
        if (/^https?:\/\//i.test(p))
          return (
            <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow">
              {p}
            </a>
          );
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </p>
  );
}

function Comments({ post, onCount }) {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [text, setText] = useState('');
  const [reporting, setReporting] = useState(null); // id of the comment being reported

  useEffect(() => {
    api
      .get(`/feed/posts/${post._id}/comments`)
      .then((r) => setItems(r.data.items))
      .catch(() => setItems([]));
  }, [post._id]);

  const add = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const { data } = await api.post(`/feed/posts/${post._id}/comments`, { text });
      setItems((c) => [...c, data.comment]);
      onCount(1);
      setText('');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const remove = async (id) => {
    await api.delete(`/feed/comments/${id}`);
    setItems((c) => c.filter((x) => x._id !== id));
    onCount(-1);
  };

  return (
    <div className="border-top pt-3 mt-2 d-flex flex-column gap-3">
      {items === null && <div className="skeleton" style={{ height: 36 }} />}
      {items?.map((c) => (
        <div key={c._id} className="d-flex gap-2">
          <Avatar user={c.author} size={30} link />
          <div className="flex-grow-1 min-w-0">
            <div className="rounded-3 px-3 py-2" style={{ background: 'var(--dc-surface-2)' }}>
              <div className="small">
                <Link to={`/u/${c.author?.username}`} className="fw-semibold text-reset">
                  {c.author?.name}
                </Link>{' '}
                <span className="text-muted">· {timeAgo(c.createdAt)}</span>
              </div>
              <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
                {c.text}
              </div>
            </div>
            {user && (user._id === c.author?._id || user._id === post.author?._id || user.role === 'admin') && (
              <button type="button" className="btn btn-link btn-sm text-muted p-0 ms-2" onClick={() => remove(c._id)}>
                Delete
              </button>
            )}
            {user && user._id !== c.author?._id && (
              <button type="button" className="btn btn-link btn-sm text-muted p-0 ms-2" onClick={() => setReporting(c._id)}>
                Report
              </button>
            )}
          </div>
        </div>
      ))}
      <ReportModal show={!!reporting} onHide={() => setReporting(null)} targetType="comment" targetId={reporting} />
      {user && (
        <form className="d-flex gap-2" onSubmit={add}>
          <Avatar user={user} size={30} />
          <input className="form-control form-control-sm" placeholder="Write a comment…" aria-label="Write a comment" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>
            Post
          </button>
        </form>
      )}
    </div>
  );
}

// the page owns the post: onChange(id, (post) => newPost) updates it there
export default function PostCard({ post, onChange, onDeleted, openComments = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const setPost = (change) => onChange(post._id, change);
  const [popped, setPopped] = useState(null); // the button that was just switched on
  const [showComments, setShowComments] = useState(openComments);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.text);
  const [confirm, setConfirm] = useState(false);
  const [report, setReport] = useState(false);
  const [viewing, setViewing] = useState(null);
  const mine = user && post.author?._id === user._id;

  const needLogin = () => {
    toast('Log in to do that', 'info');
    navigate('/login');
  };

  const toggleLike = async () => {
    if (!user) return needLogin();
    const liked = !post.likedByMe;
    setPopped(liked ? 'like' : null);
    setPost((p) => ({ ...p, likedByMe: liked, likesCount: p.likesCount + (liked ? 1 : -1) })); // optimistic
    try {
      const { data } = liked ? await api.post(`/feed/posts/${post._id}/like`) : await api.delete(`/feed/posts/${post._id}/like`);
      setPost((p) => ({ ...p, likesCount: data.likesCount }));
    } catch (e) {
      setPost((p) => ({ ...p, likedByMe: !liked, likesCount: p.likesCount + (liked ? -1 : 1) }));
      toast(e.message, 'error');
    }
  };

  const toggleSave = async () => {
    if (!user) return needLogin();
    const saved = !post.bookmarkedByMe;
    setPopped(saved ? 'save' : null);
    setPost((p) => ({ ...p, bookmarkedByMe: saved }));
    try {
      if (saved) await api.post(`/feed/posts/${post._id}/bookmark`);
      else await api.delete(`/feed/posts/${post._id}/bookmark`);
      toast(saved ? 'Saved to your bookmarks' : 'Removed from bookmarks', 'info', null, 2000);
    } catch (e) {
      setPost((p) => ({ ...p, bookmarkedByMe: !saved }));
      toast(e.message, 'error');
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/feed/post/${post._id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied', 'info', null, 2000);
    } catch {
      window.prompt('Copy this link', url);
    }
  };

  const saveEdit = async () => {
    try {
      const { data } = await api.patch(`/feed/posts/${post._id}`, { text: editText });
      setPost(() => data.post);
      setEditing(false);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/feed/posts/${post._id}`);
      toast('Post deleted');
      onDeleted?.(post._id);
    } catch (e) {
      toast(e.message, 'error');
    }
    setConfirm(false);
  };

  const imgs = (post.images || []).map((id, i) => ({ src: imageUrl(id), alt: `Image ${i + 1} from ${post.author?.name}'s post` }));
  return (
    <article className="dc-card p-3 p-md-4">
      <header className="d-flex align-items-center gap-2 mb-2">
        <Avatar user={post.author} size={42} link />
        <div className="min-w-0">
          <Link to={`/u/${post.author?.username}`} className="fw-semibold text-reset">
            {post.author?.name}
          </Link>
          <div className="small text-muted text-truncate">
            @{post.author?.username} · <Link to={`/feed/post/${post._id}`} className="text-muted">{timeAgo(post.createdAt)}</Link>
          </div>
        </div>
        {user && (
          <Dropdown align="end" className="ms-auto">
            <Dropdown.Toggle as="button" className="btn btn-ghost btn-icon border-0" aria-label="Post options">
              <i className="bi bi-three-dots" aria-hidden="true" />
            </Dropdown.Toggle>
            <Dropdown.Menu>
              {mine && <Dropdown.Item onClick={() => setEditing(true)}>Edit</Dropdown.Item>}
              {(mine || user.role === 'admin') && (
                <Dropdown.Item className="text-danger" onClick={() => setConfirm(true)}>
                  Delete
                </Dropdown.Item>
              )}
              {!mine && <Dropdown.Item onClick={() => setReport(true)}>Report</Dropdown.Item>}
            </Dropdown.Menu>
          </Dropdown>
        )}
      </header>

      {editing ? (
        <div className="mb-2">
          <textarea className="form-control mb-2" rows={4} value={editText} maxLength={2000} onChange={(e) => setEditText(e.target.value)} aria-label="Edit post" />
          <div className="d-flex gap-2 justify-content-end">
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={saveEdit}>
              Save
            </button>
          </div>
        </div>
      ) : (
        post.text && <RichText text={post.text} />
      )}

      {imgs.length > 0 && (
        <div className={`post-images n${Math.min(imgs.length, 4)} mb-2`}>
          {imgs.map((img, i) => (
            <button key={img.src} type="button" className="img-open" onClick={() => setViewing(i)} style={imgs.length === 3 && i === 0 ? { gridRow: 'span 2' } : undefined}>
              <Img src={img.src} alt={img.alt} />
            </button>
          ))}
        </div>
      )}
      <ImageViewer images={imgs} start={viewing} onHide={() => setViewing(null)} />
      <FileLinks files={post.files} href={(f) => postFileUrl(post._id, f.fileId)} />

      {post.project && (
        <Link to={`/projects/${post.project._id}`} className="d-flex gap-3 align-items-center p-2 rounded-3 border mb-2 text-reset" style={{ background: 'var(--dc-surface-2)' }}>
          <div style={{ width: 120, flexShrink: 0 }}>
            <Cover project={post.project} className="fs-6" />
          </div>
          <div className="min-w-0">
            <div className="d-flex align-items-center gap-2 mb-1">
              <StatusBadge status={post.project.status} />
              {post.project.sale?.mode !== 'none' && <span className="chip">{money(post.project.sale?.price)}</span>}
            </div>
            <div className="fw-semibold text-truncate">{post.project.title}</div>
            <div className="small text-muted clamp-2">{post.project.summary}</div>
          </div>
        </Link>
      )}

      <footer className="d-flex align-items-center gap-1 mt-1">
        <button type="button" className={`post-action ${post.likedByMe ? 'liked' : ''}`} onClick={toggleLike} aria-pressed={post.likedByMe} aria-label={`Like, ${post.likesCount} likes`}>
          <i className={`bi ${post.likedByMe ? 'bi-heart-fill' : 'bi-heart'} ${popped === 'like' ? 'pop' : ''}`} aria-hidden="true" /> {post.likesCount}
        </button>
        <button type="button" className="post-action" onClick={() => setShowComments((s) => !s)} aria-expanded={showComments} aria-label={`Comments, ${post.commentsCount}`}>
          <i className="bi bi-chat" aria-hidden="true" /> {post.commentsCount}
        </button>
        <button type="button" className="post-action" onClick={share} aria-label="Copy link">
          <i className="bi bi-link-45deg" aria-hidden="true" /> Share
        </button>
        <button type="button" className={`post-action ms-auto ${post.bookmarkedByMe ? 'saved' : ''}`} onClick={toggleSave} aria-pressed={post.bookmarkedByMe} aria-label="Bookmark">
          <i className={`bi ${post.bookmarkedByMe ? 'bi-bookmark-fill' : 'bi-bookmark'} ${popped === 'save' ? 'pop' : ''}`} aria-hidden="true" />
        </button>
      </footer>

      {showComments && <Comments post={post} onCount={(d) => setPost((p) => ({ ...p, commentsCount: p.commentsCount + d }))} />}

      <ConfirmModal show={confirm} title="Delete post?" body="This can't be undone." confirmLabel="Delete" danger onConfirm={remove} onHide={() => setConfirm(false)} />
      <ReportModal show={report} onHide={() => setReport(false)} targetType="post" targetId={post._id} />
    </article>
  );
}
