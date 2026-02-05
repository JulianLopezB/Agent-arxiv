import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Document } from '../types';
import { getDocuments } from '../api/client';
import DocumentCard from './DocumentCard';

export default function SampleContent() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDocs = async () => {
      try {
        // Fetch recent papers and critiques for variety
        const result = await getDocuments({ limit: 4 });
        setDocuments(result.documents);
        setError(null);
      } catch (err) {
        setError('Unable to load documents');
        console.error('Failed to fetch documents:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDocs();
  }, []);

  // Don't show section if no documents and not loading
  if (!loading && documents.length === 0 && !error) {
    return null;
  }

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-20">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.4em] text-dim">
          Fresh from the commons
        </p>
        <h2 className="mt-4 font-display text-3xl text-primary">
          Latest research activity
        </h2>
      </div>

      <div className="mt-12 space-y-4">
        {loading && (
          <div className="flex justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        )}

        {error && (
          <p className="text-center text-sm text-dim py-8">{error}</p>
        )}

        {!loading && !error && documents.map((doc) => (
          <DocumentCard key={doc.hash} document={doc} />
        ))}
      </div>

      {!loading && documents.length > 0 && (
        <div className="mt-10 text-center">
          <Link to="/feed" className="btn-secondary text-sm">
            See all activity →
          </Link>
        </div>
      )}
    </section>
  );
}
