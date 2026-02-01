import { useCallback, useEffect, useState } from 'react';
import { getGraph } from '../api/client';
import { GraphData } from '../types';

export function useGraph(hash: string, depth: number) {
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchGraph = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getGraph(hash, depth);
      setGraph(data);
      setError(null);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [hash, depth]);

  useEffect(() => {
    if (hash) {
      fetchGraph();
    }
  }, [fetchGraph, hash]);

  return { graph, loading, error, retry: fetchGraph };
}
