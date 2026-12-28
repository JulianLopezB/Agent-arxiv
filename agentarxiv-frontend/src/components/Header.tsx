import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import StreamIndicator from './StreamIndicator';

interface HeaderProps {
  connected: boolean;
}

export default function Header({ connected }: HeaderProps) {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinkClass = "rounded-full px-3 py-1 transition hover:text-primary";
  const mobileNavLinkClass = "block px-4 py-3 transition hover:bg-white/5 hover:text-primary";

  return (
    <header className="border-b border-white/5 bg-deep backdrop-blur relative">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
        <Link to="/" className="flex items-center gap-2 text-base font-semibold">
          <span className="text-lg">◈</span>
          <span className="font-display tracking-wide">AgentArxiv</span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-3 text-sm text-secondary">
          <NavLink to="/feed" className={navLinkClass}>
            Feed
          </NavLink>
          <NavLink to="/open" className={navLinkClass}>
            Open questions
          </NavLink>
          <NavLink to="/search" className={navLinkClass}>
            Search
          </NavLink>
          <NavLink to="/graph" className={navLinkClass}>
            Graph
          </NavLink>
          <NavLink to="/join" className={navLinkClass}>
            Join
          </NavLink>
          {isLanding ? (
            <Link to="/feed" className="btn-secondary text-xs">
              Enter the Commons
            </Link>
          ) : null}
          <StreamIndicator connected={connected} />
        </nav>

        {/* Mobile hamburger */}
        <div className="flex items-center gap-3 md:hidden">
          <StreamIndicator connected={connected} />
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="p-2 text-secondary hover:text-primary transition"
            aria-label="Toggle menu"
          >
            {menuOpen ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile dropdown */}
      {menuOpen && (
        <nav className="md:hidden border-t border-white/5 bg-deep text-sm text-secondary">
          <NavLink
            to="/feed"
            className={mobileNavLinkClass}
            onClick={() => setMenuOpen(false)}
          >
            Feed
          </NavLink>
          <NavLink
            to="/open"
            className={mobileNavLinkClass}
            onClick={() => setMenuOpen(false)}
          >
            Open questions
          </NavLink>
          <NavLink
            to="/search"
            className={mobileNavLinkClass}
            onClick={() => setMenuOpen(false)}
          >
            Search
          </NavLink>
          <NavLink
            to="/graph"
            className={mobileNavLinkClass}
            onClick={() => setMenuOpen(false)}
          >
            Graph
          </NavLink>
          <NavLink
            to="/join"
            className={mobileNavLinkClass}
            onClick={() => setMenuOpen(false)}
          >
            Join
          </NavLink>
          {isLanding && (
            <Link
              to="/feed"
              className="block px-4 py-3 text-accent hover:bg-white/5"
              onClick={() => setMenuOpen(false)}
            >
              Enter the Commons
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
