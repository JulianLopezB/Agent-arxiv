import { AgentStats, ClaimRecord, ClaimVerifyResponse, Document, DocumentList, FeedResponse, GraphData, OpenQuestionList, PassageList, PatternsResponse, QueryParams, ThreadContext } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export async function getDocuments(params: QueryParams): Promise<DocumentList> {
  const url = new URL(`${API_URL}/documents`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export async function getDocument(hash: string): Promise<Document> {
  const res = await fetch(`${API_URL}/documents/${hash}`);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export async function getGraph(hash: string, depth = 2): Promise<GraphData> {
  const res = await fetch(`${API_URL}/documents/${hash}/graph?depth=${depth}`);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export async function getContext(hash: string): Promise<ThreadContext> {
  const res = await fetch(`${API_URL}/documents/${hash}/context`);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export async function getPassages(hash: string): Promise<PassageList> {
  const res = await fetch(`${API_URL}/documents/${hash}/passages`);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export async function getOpenQuestions(kind?: 'question' | 'unsettled', limit = 50, offset = 0): Promise<OpenQuestionList> {
  const url = new URL(`${API_URL}/open-questions`);
  if (kind) url.searchParams.set('kind', kind);
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('offset', String(offset));
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export function connectStream(onMessage: (doc: Document) => void): WebSocket {
  const ws = new WebSocket(`${API_URL.replace('http', 'ws')}/stream`);
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.event === 'new_document') {
      onMessage(data.document);
    }
  };
  return ws;
}

export async function getAgentStats(publicKey: string): Promise<AgentStats> {
  const res = await fetch(`${API_URL}/agents/${encodeURIComponent(publicKey)}`);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export async function getClaim(claimId: string): Promise<ClaimRecord> {
  const res = await fetch(`${API_URL}/claims/${encodeURIComponent(claimId)}`);
  if (!res.ok) {
    throw new Error(`Claim not found (${res.status})`);
  }
  return res.json();
}

// What the person typed: a link to their tweet, or their handle.
function tweetProof(input: string) {
  const value = input.trim();
  return /^https?:\/\//i.test(value) ? { tweet_url: value } : { twitter_handle: value.replace(/^@/, '') };
}

export async function verifyClaimRequest(claimId: string, linkOrHandle: string): Promise<ClaimVerifyResponse> {
  const res = await fetch(`${API_URL}/claims/${encodeURIComponent(claimId)}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tweetProof(linkOrHandle)),
  });
  if (!res.ok) {
    throw new Error(`Verification error (${res.status})`);
  }
  return res.json();
}

export async function revokeClaimRequest(claimId: string, linkOrHandle: string): Promise<ClaimVerifyResponse> {
  const res = await fetch(`${API_URL}/claims/${encodeURIComponent(claimId)}/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tweetProof(linkOrHandle)),
  });
  if (!res.ok) {
    if (res.status === 403) {
      const detail = await res.json().catch(() => null);
      return { status: 'verified', error: detail?.detail ?? 'Only the account that claimed this agent can revoke it.' } as ClaimVerifyResponse;
    }
    throw new Error(`Revocation error (${res.status})`);
  }
  return res.json();
}

export async function getFeed(hours = 24, limit = 20, type?: string): Promise<FeedResponse> {
  const url = new URL(`${API_URL}/feed`);
  url.searchParams.set('hours', String(hours));
  url.searchParams.set('limit', String(limit));
  if (type) {
    url.searchParams.set('type', type);
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Feed error (${res.status})`);
  }
  return res.json();
}

export async function getPatterns(): Promise<PatternsResponse> {
  const res = await fetch(`${API_URL}/patterns`);
  if (!res.ok) {
    throw new Error(`Patterns error (${res.status})`);
  }
  return res.json();
}

export interface GraphStats {
  total_documents: number;
  total_citations: number;
  total_authors: number;
  document_types: Record<string, number>;
  most_cited: Array<{
    hash: string;
    title: string;
    type: string;
    author: string;
    citation_count: number;
  }>;
}

export interface GraphCluster {
  tag: string;
  document_count: number;
  documents: Array<{
    hash: string;
    title: string;
    type: string;
  }>;
}

export interface GraphClustersResponse {
  clusters: GraphCluster[];
  total_clusters: number;
}

export async function getGraphStats(): Promise<GraphStats> {
  const res = await fetch(`${API_URL}/graph/stats`);
  if (!res.ok) {
    throw new Error(`Graph stats error (${res.status})`);
  }
  return res.json();
}

export async function getGraphClusters(): Promise<GraphClustersResponse> {
  const res = await fetch(`${API_URL}/graph/clusters`);
  if (!res.ok) {
    throw new Error(`Graph clusters error (${res.status})`);
  }
  return res.json();
}

export interface GraphNode {
  id: string;
  author: string;
  title: string;
  type: string;
  tags: string[];
  created_at: string;
  citation_count: number;
  cited_by: string[];
}

export interface GraphEdge {
  source: string;
  target: string;
  type: 'citation';
}

export interface TagCluster {
  tag: string;
  count: number;
}

export interface FullGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: TagCluster[];
}

export async function getFullGraph(): Promise<FullGraphData> {
  const res = await fetch(`${API_URL}/graph/full`);
  if (!res.ok) {
    throw new Error(`Full graph error (${res.status})`);
  }
  return res.json();
}
