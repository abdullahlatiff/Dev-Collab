import { Link, useNavigate, useParams } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import PostCard from '../components/PostCard';
import { EmptyState, Loader } from '../components/ui';

export default function PostView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, setData, loading, error } = useFetch(`/feed/posts/${id}`, [], { keep: true });

  if (loading) return <Loader />;
  if (error)
    return (
      <EmptyState
        icon="bi-chat-square-dots"
        title="Post not found"
        text="It may have been deleted."
        action={
          <Link to="/feed" className="btn btn-primary btn-sm">
            Back to feed
          </Link>
        }
      />
    );
  return (
    <div style={{ maxWidth: 720 }} className="mx-auto">
      <button type="button" className="btn btn-ghost mb-3" onClick={() => navigate(-1)}>
        <i className="bi bi-arrow-left me-1" aria-hidden="true" /> Back
      </button>
      <PostCard post={data.post} openComments onChange={(_, change) => setData((d) => ({ ...d, post: change(d.post) }))} onDeleted={() => navigate('/feed')} />
    </div>
  );
}
