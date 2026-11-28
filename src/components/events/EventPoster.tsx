'use client';

import { useState, type ReactNode } from 'react';

/**
 * Event flyer in a fixed 9:16 frame so every event card is the same size.
 * The whole flyer stays visible (object-fit: contain); a blurred copy of the
 * same image fills any space left when a flyer has a different shape.
 */
export default function EventPoster({ src, alt, className, fallback, children }: {
  src?: string | null;
  alt: string;
  className?: string;
  fallback: ReactNode;
  children?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  return (
    <div style={{ position: 'relative', aspectRatio: '9 / 16', overflow: 'hidden', background: 'linear-gradient(135deg,var(--makay-sand-cream),var(--makay-peachy-rose))' }}>
      {show ? (
        <>
          <img src={src!} alt="" aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(24px) brightness(0.6)', transform: 'scale(1.15)' }} />
          <img className={className} src={src!} alt={alt} onError={() => setFailed(true)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
        </>
      ) : (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{fallback}</div>
      )}
      {children}
    </div>
  );
}
