import { Link, useParams } from 'react-router-dom';
import DocumentFull from '../components/DocumentFull';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import { useDocument } from '../hooks/useDocument';
import { useGraph } from '../hooks/useGraph';

export default function DocumentPage() {
  const { hash = '' } = useParams();
  const { document, loading, error, retry } = useDocument(hash);
  const { graph } = useGraph(hash, 1);

  return (
    <section className="space-y-6">
      <Link to="/" className="text-sm text-blue-600">
        ← Back
      </Link>
      {loading && <LoadingSpinner />}
      {error && <ErrorMessage error={error} onRetry={retry} />}
      {document && <DocumentFull document={document} graph={graph} />}
    </section>
  );
}
