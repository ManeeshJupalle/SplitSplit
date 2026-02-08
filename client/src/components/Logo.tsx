import React from 'react';
import './Logo.css';

interface LogoProps {
  size?: number;
  className?: string;
}

const Logo: React.FC<LogoProps> = ({ size = 100, className = '' }) => {
  return (
    <div className={`logo-wrapper ${className}`} style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outer glow effect */}
        <defs>
          {/* Gradient for the S shape - Lime green to teal */}
          <linearGradient id="sGradient" x1="50" y1="20" x2="50" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7FE87F" />
            <stop offset="25%" stopColor="#5FDA5F" />
            <stop offset="50%" stopColor="#4CAF50" />
            <stop offset="75%" stopColor="#3D9C42" />
            <stop offset="100%" stopColor="#2E7D35" />
          </linearGradient>

          {/* Inner glow for S */}
          <filter id="innerGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="2" result="blur"/>
            <feOffset in="blur" dx="0" dy="0" result="offsetBlur"/>
            <feFlood floodColor="#A5D6A7" floodOpacity="0.8"/>
            <feComposite in2="offsetBlur" operator="in" result="glow"/>
            <feMerge>
              <feMergeNode in="glow"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>

          {/* Outer glow for S */}
          <filter id="outerGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur"/>
            <feFlood floodColor="#66BB6A" floodOpacity="0.6"/>
            <feComposite in2="blur" operator="in" result="glow"/>
            <feMerge>
              <feMergeNode in="glow"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>

          {/* Glass container shadow */}
          <filter id="glassShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="4"/>
            <feOffset dx="0" dy="4" result="offsetblur"/>
            <feFlood floodColor="#000000" floodOpacity="0.12"/>
            <feComposite in2="offsetblur" operator="in"/>
            <feMerge>
              <feMergeNode/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>

        {/* Glass container circle with shadow */}
        <circle
          cx="50"
          cy="50"
          r="45"
          className="logo-glass-container"
          filter="url(#glassShadow)"
        />

        {/* Inner white border for glass effect */}
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="white"
          strokeWidth="0.5"
          opacity="0.4"
        />

        {/* Stylized flowing 'S' shape - Mobius strip style */}
        <g filter="url(#outerGlow)">
          <path
            d="M 50 25
               C 58 25, 65 28, 65 35
               C 65 42, 60 45, 50 48
               C 40 45, 35 42, 35 35
               C 35 28, 42 25, 50 25 Z

               M 50 52
               C 40 55, 35 58, 35 65
               C 35 72, 42 75, 50 75
               C 58 75, 65 72, 65 65
               C 65 58, 60 55, 50 52 Z"
            fill="url(#sGradient)"
            filter="url(#innerGlow)"
            className="logo-s-shape"
          />
        </g>

        {/* Highlight on top curve for luminescence */}
        <ellipse
          cx="50"
          cy="30"
          rx="8"
          ry="4"
          fill="white"
          opacity="0.3"
          className="logo-highlight"
        />

        {/* Highlight on bottom curve */}
        <ellipse
          cx="50"
          cy="70"
          rx="8"
          ry="4"
          fill="white"
          opacity="0.2"
          className="logo-highlight"
        />

        {/* Central connecting glow */}
        <ellipse
          cx="50"
          cy="50"
          rx="6"
          ry="3"
          fill="#A5D6A7"
          opacity="0.4"
          className="logo-center-glow"
        />
      </svg>
    </div>
  );
};

export default Logo;
