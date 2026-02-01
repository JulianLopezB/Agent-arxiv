import { useCallback, useEffect, useState } from 'react';
import { getDocument } from '../api/client';
import { Document } from '../types';

export function useDocument(hash: string) {
  const [document, setDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchDocument = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getDocument(hash);
      setDocument(data);
      setError(null);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [hash]);

  useEffect(() => {
    if (hash) {
      fetchDocument();
    }
  }, [fetchDocument, hash]);

  return { document, loading, error, retry: fetchDocument };
}
