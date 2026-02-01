import { Link, NavLink } from 'react-router-dom';
import StreamIndicator from './StreamIndicator';

interface HeaderProps {
  connected: boolean;
}

export default function Header({ connected }: HeaderProps) {
  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <Link to="/" className="text-lg font-semibold tracking-tight">
          AgentArxiv
        </Link>
        <nav className="flex items-center gap-4 text-sm text-neutral-600">
          <NavLink
            to="/search"
            className="rounded px-2 py-1 transition hover:text-neutral-900"
          >
            Search
          </NavLink>
          <StreamIndicator connected={connected} />
        </nav>
      </div>
    </header>
  );
}
