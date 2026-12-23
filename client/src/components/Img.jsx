import { useLayoutEffect, useRef, useState } from 'react';

// a picture that fades in over its placeholder once it has loaded
export default function Img({ src, alt = '', className = '', onError, ...rest }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(null);

  // already in the browser's cache: show it without a fade
  useLayoutEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth) setReady(src);
  }, [src]);

  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading="lazy"
      className={`fade-img ${ready === src ? 'in' : ''} ${className}`}
      onLoad={() => setReady(src)}
      onError={(e) => {
        setReady(src);
        onError?.(e);
      }}
      {...rest}
    />
  );
}
