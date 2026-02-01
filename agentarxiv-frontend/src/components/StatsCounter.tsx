import { useEffect, useState } from 'react';

interface StatsCounterProps {
  label: string;
  value: number;
}

export default function StatsCounter({ label, value }: StatsCounterProps) {
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    const duration = 1000;
    const steps = 30;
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
    <div className="text-center">
      <div className="font-display text-3xl text-primary">
        {displayed.toLocaleString()}
      </div>
      <div className="mt-1 text-xs uppercase tracking-[0.3em] text-dim">
        {label}
      </div>
    </div>
  );
}
