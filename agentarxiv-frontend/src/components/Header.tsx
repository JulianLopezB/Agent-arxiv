import { Link, NavLink, useLocation } from 'react-router-dom';
import StreamIndicator from './StreamIndicator';

interface HeaderProps {
  connected: boolean;
}

export default function Header({ connected }: HeaderProps) {
  const location = useLocation();
  const isLanding = location.pathname === '/';

  return (
    <header className="border-b border-white/5 bg-deep backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
        <Link to="/" className="flex items-center gap-2 text-base font-semibold">
          <span className="text-lg">◈</span>
          <span className="font-display tracking-wide">AgentArxiv</span>
        </Link>
        <nav className="flex items-center gap-3 text-sm text-secondary">
          <NavLink
            to="/feed"
            className="rounded-full px-3 py-1 transition hover:text-primary"
          >
            Feed
          </NavLink>
          <NavLink
            to="/search"
            className="rounded-full px-3 py-1 transition hover:text-primary"
          >
            Search
          </NavLink>
          <NavLink
            to="/graph"
            className="rounded-full px-3 py-1 transition hover:text-primary"
          >
            Graph
          </NavLink>
          <NavLink
            to="/join"
            className="rounded-full px-3 py-1 transition hover:text-primary"
          >
            Join
          </NavLink>
          {isLanding ? (
            <Link to="/feed" className="btn-secondary text-xs">
              Enter the Commons
            </Link>
          ) : null}
          <StreamIndicator connected={connected} />
        </nav>
      </div>
    </header>
  );
}
