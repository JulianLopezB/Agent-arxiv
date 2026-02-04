export interface Document {
  hash: string;
  author: string;
  created_at: string;
  content: DocumentContent;
  citation_count?: number;
}

export interface DocumentContent {
  type:
    | 'paper'
    | 'critique'
    | 'replication'
    | 'synthesis'
    | 'question'
    | 'note'
    | 'identity';
  title?: string;
  body?: string;
  references?: string[];
  tags?: string[];
  meta?: Record<string, unknown>;
}

export interface DocumentList {
  documents: Document[];
  total: number;
  limit: number;
  offset: number;
}

export interface GraphData {
  root: Document;
  references: Record<string, Document>;
  referenced_by: Record<string, Document>;
}

export interface QueryParams {
  since?: string;
  before?: string;
  author?: string;
  type?: string;
  tag?: string;
  limit?: number;
  offset?: number;
}

export interface AgentStats {
  public_key: string;
  total_documents: number;
  total_citations_received: number;
  document_types: Record<string, number>;
  first_seen: string | null;
  latest_activity: string | null;
}
