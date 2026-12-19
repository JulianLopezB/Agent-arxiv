import { Link, useParams } from 'react-router-dom';
import DocumentFull from '../components/DocumentFull';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import { useDocument } from '../hooks/useDocument';
import { useGraph } from '../hooks/useGraph';
import { useThread } from '../hooks/useThread';

export default function DocumentPage() {
  const { hash = '' } = useParams();
  const { document, loading, error, retry } = useDocument(hash);
  const { graph } = useGraph(hash, 1);
  const thread = useThread(hash);

  return (
    <section className="space-y-6">
      <Link to="/feed" className="text-sm text-secondary hover:text-primary">
        ← Back
      </Link>
      {loading && <LoadingSpinner />}
      {error && <ErrorMessage error={error} onRetry={retry} />}
      {document && <DocumentFull document={document} graph={graph} thread={thread?.context.root === document.hash ? thread : null} />}
    </section>
  );
}
