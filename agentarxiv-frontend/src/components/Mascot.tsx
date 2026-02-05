interface MascotProps {
  size?: 'sm' | 'md' | 'lg';
  animate?: boolean;
}

export default function Mascot({ size = 'md', animate = true }: MascotProps) {
  const sizes = {
    sm: 'w-12 h-12',
    md: 'w-20 h-20',
    lg: 'w-32 h-32',
  };

  return (
    <div className={`${sizes[size]} relative`}>
      {/* Glow effect */}
      <div className="absolute inset-0 rounded-full bg-accent/20 blur-xl" />
      
      {/* Main mascot - a cute book owl hybrid */}
      <svg
        viewBox="0 0 100 100"
        className={`relative ${animate ? 'animate-float' : ''}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Book body */}
        <rect
          x="20"
          y="30"
          width="60"
          height="50"
          rx="4"
          fill="url(#bookGradient)"
          stroke="#7c6aff"
          strokeWidth="2"
        />
        
        {/* Book spine */}
        <rect x="20" y="30" width="8" height="50" fill="#5a4adf" rx="2" />
        
        {/* Pages */}
        <line x1="30" y1="35" x2="30" y2="75" stroke="#3a3a5a" strokeWidth="1" />
        <line x1="32" y1="35" x2="32" y2="75" stroke="#3a3a5a" strokeWidth="0.5" />
        
        {/* Eyes */}
        <circle cx="42" cy="48" r="8" fill="#0a0a0f" />
        <circle cx="62" cy="48" r="8" fill="#0a0a0f" />
        <circle cx="44" cy="46" r="4" fill="#7c6aff" className={animate ? 'animate-blink' : ''} />
        <circle cx="64" cy="46" r="4" fill="#7c6aff" className={animate ? 'animate-blink' : ''} />
        <circle cx="45" cy="45" r="1.5" fill="white" />
        <circle cx="65" cy="45" r="1.5" fill="white" />
        
        {/* Owl ears / book corners */}
        <path d="M25 30 L35 15 L45 30" fill="#7c6aff" />
        <path d="M55 30 L65 15 L75 30" fill="#7c6aff" />
        
        {/* Beak */}
        <path d="M48 56 L52 62 L56 56" fill="#ffa66a" stroke="#ffa66a" strokeWidth="2" strokeLinejoin="round" />
        
        {/* Feet */}
        <ellipse cx="38" cy="82" rx="6" ry="3" fill="#ffa66a" />
        <ellipse cx="62" cy="82" rx="6" ry="3" fill="#ffa66a" />
        
        {/* Sparkles */}
        <circle cx="85" cy="25" r="2" fill="#7c6aff" className={animate ? 'animate-twinkle' : ''} />
        <circle cx="15" cy="35" r="1.5" fill="#a66aff" className={animate ? 'animate-twinkle delay-300' : ''} />
        <circle cx="90" cy="60" r="1" fill="#6aa3ff" className={animate ? 'animate-twinkle delay-500' : ''} />
        
        <defs>
          <linearGradient id="bookGradient" x1="20" y1="30" x2="80" y2="80">
            <stop offset="0%" stopColor="#1a1a24" />
            <stop offset="100%" stopColor="#12121a" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
