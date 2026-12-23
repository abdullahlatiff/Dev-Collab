import { useLayoutEffect, useRef } from 'react';

const read = (name) => {
  try {
    return Number(localStorage.getItem(`dc-h-${name}`)) || 0;
  } catch {
    return 0;
  }
};

// Keeps the space a panel took last time while it loads, so the page below doesn't jump.
// The first time there is nothing to go by, so the panel opens gently instead.
export default function Reserve({ name, ready, children }) {
  const ref = useRef(null);
  const reserved = useRef(ready ? null : read(name));

  useLayoutEffect(() => {
    if (!ready) return;
    const panel = ref.current?.firstElementChild;
    try {
      // scrollHeight is the full height even while the panel is still opening, 2 is its border
      localStorage.setItem(`dc-h-${name}`, String(panel ? panel.scrollHeight + 2 : 0));
    } catch {
      // storage blocked, the panel just opens gently each time
    }
  });

  if (!ready) return reserved.current ? <div className="skeleton reserve" style={{ height: reserved.current }} aria-hidden="true" /> : null;
  if (!children) return null;
  return (
    <div ref={ref} className={reserved.current === 0 ? 'reveal' : ''}>
      {children}
    </div>
  );
}
