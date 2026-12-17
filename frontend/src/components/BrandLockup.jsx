import React from 'react';
import { Link } from 'react-router-dom';

export default function BrandLockup({
  variant = 'compact',
  to = '/',
  tagline = 'Apply smarter. Get shortlisted faster.',
  dark = false,
  className = ''
}) {
  return (
    <Link
      className={`ej-brand ej-brand--${variant}${dark ? ' ej-brand--dark' : ''}${className ? ` ${className}` : ''}`}
      to={to}
      aria-label="easyjob home"
    >
      <span className="ej-brand__mark" aria-hidden="true">
        <img className="ej-brand__mark-img" src="/easyjob-mark.png" alt="" />
      </span>
      <span className="ej-brand__body">
        <span className="ej-brand__name">easyjob</span>
        {variant === 'stacked' && tagline ? (
          <span className="ej-brand__tagline">{tagline}</span>
        ) : null}
      </span>
    </Link>
  );
}
