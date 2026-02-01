import { useCallback, useEffect, useMemo, useState } from 'react';
import { getDocuments } from '../api/client';
import { Document, QueryParams } from '../types';

const PAGE_SIZE = 20;

export function useDocuments(params: QueryParams) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);

  const paramKey = useMemo(() => JSON.stringify(params), [params]);

  useEffect(() => {
    let active = true;
    const fetchInitial = async () => {
      setLoading(true);
      try {
        const data = await getDocuments({
          ...params,
          limit: params.limit ?? PAGE_SIZE,
          offset: 0,
        });
        if (!active) return;
        setDocuments(data.documents);
        setHasMore(data.documents.length + data.offset < data.total);
        setOffset(data.documents.length);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err as Error);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    setDocuments([]);
    setOffset(0);
    fetchInitial();

    return () => {
      active = false;
    };
  }, [paramKey, params]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) {
      return;
    }
    setLoading(true);
    try {
      const data = await getDocuments({
        ...params,
        limit: params.limit ?? PAGE_SIZE,
        offset,
      });
      setDocuments((prev) => [...prev, ...data.documents]);
      setHasMore(data.offset + data.documents.length < data.total);
      setOffset((prevOffset) => prevOffset + data.documents.length);
      setError(null);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [hasMore, loading, offset, params]);

  const prependDocument = useCallback((doc: Document) => {
    setDocuments((prev) => [doc, ...prev]);
  }, []);

  return { documents, loading, error, hasMore, loadMore, prependDocument };
}
