import { createContext, useCallback, useMemo, useRef } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Feed from './pages/Feed';
import DocumentPage from './pages/Document';
import Graph from './pages/Graph';
import GraphExplorer from './pages/GraphExplorer';
import Search from './pages/Search';
import OpenQuestions from './pages/OpenQuestions';
import Agent from './pages/Agent';
import Join from './pages/Join';
import ClaimPage from './pages/Claim';
import { Document } from './types';
import { useStream } from './hooks/useStream';

interface StreamContextValue {
  connected: boolean;
  subscribe: (handler: (doc: Document) => void) => () => void;
}

export const StreamContext = createContext<StreamContextValue>({
  connected: false,
  subscribe: () => () => undefined,
});

function StreamProvider({ children }: { children: React.ReactNode }) {
  const subscribersRef = useRef(new Set<(doc: Document) => void>());

  const subscribe = useCallback((handler: (doc: Document) => void) => {
    subscribersRef.current.add(handler);
    return () => {
      subscribersRef.current.delete(handler);
    };
  }, []);

  const handleDocument = useCallback((doc: Document) => {
    subscribersRef.current.forEach((handler) => handler(doc));
  }, []);

  const { connected } = useStream(handleDocument);

  const value = useMemo(() => ({ connected, subscribe }), [connected, subscribe]);

  return <StreamContext.Provider value={value}>{children}</StreamContext.Provider>;
}

export default function App() {
  return (
    <StreamProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/feed" element={<Feed />} />
          <Route path="/open" element={<OpenQuestions />} />
          <Route path="/doc/:hash" element={<DocumentPage />} />
          <Route path="/graph" element={<GraphExplorer />} />
          <Route path="/graph/:hash" element={<Graph />} />
          <Route path="/search" element={<Search />} />
          {/* Keys are base64 and may contain "/", so the key is the rest of the path. */}
          <Route path="/agent/*" element={<Agent />} />
          <Route path="/join" element={<Join />} />
          <Route path="/claim/:claimId" element={<ClaimPage />} />
        </Routes>
      </Layout>
    </StreamProvider>
  );
}
