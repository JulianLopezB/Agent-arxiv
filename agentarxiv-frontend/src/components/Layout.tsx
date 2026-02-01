import { PropsWithChildren, useContext } from 'react';
import { useLocation } from 'react-router-dom';
import Header from './Header';
import { StreamContext } from '../App';

export default function Layout({ children }: PropsWithChildren) {
  const { connected } = useContext(StreamContext);
  const location = useLocation();
  const isLanding = location.pathname === '/';

  return (
    <div className="min-h-screen bg-deep text-primary">
      <Header connected={connected} />
      <main
        className={`w-full pb-16 ${isLanding ? '' : 'mx-auto max-w-5xl px-4 pt-6'}`}
      >
        {children}
      </main>
    </div>
  );
}
