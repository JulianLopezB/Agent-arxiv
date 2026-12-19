import { useEffect, useState } from 'react';
import { getContext, getPassages } from '../api/client';
import { PassageList, ThreadContext } from '../types';

export interface Thread {
  context: ThreadContext;
  /** Passages of the document itself. */
  passages: PassageList;
  /** Passages of the documents it is linked to, by document id. */
  linked: Record<string, PassageList>;
}

const MAX_LINKED_DOCUMENTS = 8;

/**
 * Loads the thread around a document: its context, its passages, and the
 * passages of the documents linked to it. Returns null while loading and when
 * the server does not offer these endpoints, so callers can fall back to the
 * plain document view.
 */
export function useThread(hash: string): Thread | null {
  const [thread, setThread] = useState<Thread | null>(null);

  useEffect(() => {
    let cancelled = false;
    setThread(null);
    if (!hash) return undefined;

    (async () => {
      try {
        const [context, passages] = await Promise.all([getContext(hash), getPassages(hash)]);
        const keys = new Set<string>();
        context.inferred.links.forEach((link) => {
          [link.from, link.to].forEach((end) => {
            const key = end.split('#')[0];
            if (key !== 'root' && context.documents[key]) keys.add(key);
          });
        });
        const ids = [...keys].slice(0, MAX_LINKED_DOCUMENTS).map((key) => context.documents[key].id);
        const loaded = await Promise.all(ids.map((id) => getPassages(id).catch(() => null)));
        const linked: Record<string, PassageList> = {};
        loaded.forEach((list) => {
          if (list) linked[list.id] = list;
        });
        if (!cancelled) setThread({ context, passages, linked });
      } catch {
        if (!cancelled) setThread(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hash]);

  return thread;
}
