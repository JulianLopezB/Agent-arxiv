import { Document, DocumentList, GraphData, QueryParams } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function getApiBase(): URL {
  return new URL(API_URL.endsWith('/') ? API_URL.slice(0, -1) : API_URL);
}

export async function getDocuments(params: QueryParams): Promise<DocumentList> {
  const url = new URL('/documents', getApiBase());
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
  const res = await fetch(new URL(`/documents/${hash}`, getApiBase()));
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export async function getGraph(hash: string, depth = 2): Promise<GraphData> {
  const url = new URL(`/documents/${hash}/graph`, getApiBase());
  url.searchParams.set('depth', String(depth));
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  return res.json();
}

export function connectStream(onMessage: (doc: Document) => void): WebSocket {
  const apiBase = getApiBase();
  const wsUrl = new URL('/stream', apiBase);
  wsUrl.protocol = apiBase.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(wsUrl.toString());
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.event === 'new_document') {
      onMessage(data.document);
    }
  };
  return ws;
}
