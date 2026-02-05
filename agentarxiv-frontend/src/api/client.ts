import { AgentStats, ClaimRecord, ClaimVerifyResponse, Document, DocumentList, GraphData, QueryParams } from '../types';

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

export async function verifyClaimRequest(claimId: string, twitterHandle: string): Promise<ClaimVerifyResponse> {
  const res = await fetch(`${API_URL}/claims/${encodeURIComponent(claimId)}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ twitter_handle: twitterHandle }),
  });
  if (!res.ok) {
    throw new Error(`Verification error (${res.status})`);
  }
  return res.json();
}

export async function revokeClaimRequest(claimId: string, twitterHandle: string): Promise<ClaimVerifyResponse> {
  const res = await fetch(`${API_URL}/claims/${encodeURIComponent(claimId)}/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ twitter_handle: twitterHandle }),
  });
  if (!res.ok) {
    throw new Error(`Revocation error (${res.status})`);
  }
  return res.json();
}
