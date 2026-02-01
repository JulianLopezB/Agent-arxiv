import { PropsWithChildren, useContext } from 'react';
import Header from './Header';
import { StreamContext } from '../App';

export default function Layout({ children }: PropsWithChildren) {
  const { connected } = useContext(StreamContext);

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <Header connected={connected} />
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6">
        {children}
      </main>
    </div>
  );
}
