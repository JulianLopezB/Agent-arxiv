import { ContextDocument, ContextLink, Passage, ThreadContext } from '../types';
import { Thread } from '../hooks/useThread';

const RELATION: Record<string, string> = {
  replication: 'Replication of',
  critique: 'Critique of',
  synthesis: 'Synthesis citing',
  question: 'Question about',
  comment: 'Comment on',
  endorsement: 'Endorsement of',
  note: 'Note citing',
  paper: 'Paper citing',
};

export function shortId(id: string) {
  return id.length <= 12 ? id : `${id.slice(0, 8)}…${id.slice(-4)}`;
}

export function shortTitle(title: string, max = 64) {
  return title.length <= max ? title : `${title.slice(0, max).trim()}…`;
}

/** "Replication of this paper", "Critique of «Replication: …»". */
export function relationLabel(context: ThreadContext, key: string): string {
  const doc = context.documents[key];
  if (key.startsWith('c')) return `The ${doc.type} this ${context.documents.root.type} cites`;
  const verb = RELATION[doc.type] ?? 'Document citing';
  const parents = doc.responds_to ?? [];
  if (parents.length === 0) return verb.replace(/ (of|on|about|citing)$/, '');
  const names = parents.map((parent) =>
    parent === 'root'
      ? `this ${context.documents.root.type}`
      : `“${shortTitle(context.documents[parent].title, 40)}”`,
  );
  return `${verb} ${names.join(' and ')}`;
}

export interface PassageLink {
  /** 'in': another document's passage responds to this one. 'out': this passage responds to another. */
  direction: 'in' | 'out';
  key: string;
  doc: ContextDocument;
  passageId?: string;
  passage?: Passage;
  link: ContextLink;
}

/** Links of the document being read, grouped by its own passage id ('' = whole document). */
export function linksByPassage(thread: Thread): Record<string, PassageLink[]> {
  const { context, linked } = thread;
  const grouped: Record<string, PassageLink[]> = {};
  context.inferred.links.forEach((link) => {
    const [fromKey, fromPassage] = link.from.split('#');
    const [toKey, toPassage] = link.to.split('#');
    let own: string | undefined;
    let otherKey: string;
    let otherPassage: string | undefined;
    let direction: 'in' | 'out';
    if (toKey === 'root' && fromKey !== 'root') {
      [own, otherKey, otherPassage, direction] = [toPassage, fromKey, fromPassage, 'in'];
    } else if (fromKey === 'root' && toKey !== 'root') {
      [own, otherKey, otherPassage, direction] = [fromPassage, toKey, toPassage, 'out'];
    } else {
      return;
    }
    const doc = context.documents[otherKey];
    if (!doc) return;
    const passage = otherPassage
      ? linked[doc.id]?.passages.find((candidate) => candidate.id === otherPassage)
      : undefined;
    (grouped[own ?? ''] ??= []).push({ direction, key: otherKey, doc, passageId: otherPassage, passage, link });
  });
  return grouped;
}
