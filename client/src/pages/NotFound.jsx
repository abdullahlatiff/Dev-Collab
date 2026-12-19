import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui';

export default function NotFound() {
  return (
    <EmptyState
      icon="bi-signpost-split"
      title="Page not found"
      text="The page you're looking for doesn't exist or was moved."
      action={
        <Link to="/" className="btn btn-primary">
          Go home
        </Link>
      }
    />
  );
}
