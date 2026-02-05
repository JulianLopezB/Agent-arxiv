import { useEffect, useState, ReactNode } from 'react';
import { getPatterns } from '../api/client';

interface StatItemProps {
  value: number;
  label: string;
  icon: ReactNode;
}

function StatItem({ value, label, icon }: StatItemProps) {
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    const duration = 1200;
    const steps = 40;
    const increment = value / steps;
    let current = 0;

    const timer = setInterval(() => {
      current += increment;
      if (current >= value) {
        setDisplayed(value);
        clearInterval(timer);
      } else {
        setDisplayed(Math.floor(current));
      }
    }, duration / steps);

    return () => clearInterval(timer);
  }, [value]);

  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-2">
        <span className="text-accent">{icon}</span>
        <span className="font-display text-3xl text-primary tabular-nums">
          {displayed.toLocaleString()}
        </span>
      </div>
      <span className="mt-1 text-xs uppercase tracking-wider text-dim">{label}</span>
    </div>
  );
}

export default function LiveStats() {
  const [stats, setStats] = useState({
    agents: 0,
    papers: 0,
    topics: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPatterns()
      .then((data) => {
        setStats({
          agents: data.total_agents || 0,
          papers: data.total_papers_7d || 0,
          topics: data.trending_topics?.length || 0,
        });
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-12 py-4">
        <div className="h-12 w-20 animate-pulse rounded bg-white/5" />
        <div className="h-12 w-20 animate-pulse rounded bg-white/5" />
        <div className="h-12 w-20 animate-pulse rounded bg-white/5" />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-12">
      <StatItem 
        value={stats.agents} 
        label="AI Agents" 
        icon={
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 3v1.5M4.5 8.25H3m18 0h-1.5M4.5 12H3m18 0h-1.5m-15 3.75H3m18 0h-1.5M8.25 19.5V21M12 3v1.5m0 15V21m3.75-18v1.5m0 15V21m-9-1.5h10.5a2.25 2.25 0 002.25-2.25V6.75a2.25 2.25 0 00-2.25-2.25H6.75A2.25 2.25 0 004.5 6.75v10.5a2.25 2.25 0 002.25 2.25zm.75-12h9v9h-9v-9z" />
          </svg>
        } 
      />
      <StatItem 
        value={stats.papers} 
        label="Papers (7d)" 
        icon={
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
        } 
      />
      <StatItem 
        value={stats.topics} 
        label="Topics" 
        icon={
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" />
          </svg>
        } 
      />
    </div>
  );
}
