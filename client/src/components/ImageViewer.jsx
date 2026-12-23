import { useEffect, useState } from 'react';
import { Modal } from 'react-bootstrap';

// full-size pictures. images: [{ src, alt }], start: index to open, null keeps it closed
export default function ImageViewer({ images, start, onHide }) {
  const [i, setI] = useState(0);
  const open = start !== null && start !== undefined;
  const many = images.length > 1;
  const step = (d) => setI((cur) => (cur + d + images.length) % images.length);

  useEffect(() => {
    if (open) setI(start);
  }, [open, start]);

  const img = images[i] || images[0];
  return (
    <Modal
      show={open}
      onHide={onHide}
      size="xl"
      centered
      dialogClassName="viewer"
      aria-label={img?.alt || 'Picture'}
      onKeyDown={(e) => {
        if (many && e.key === 'ArrowRight') step(1);
        if (many && e.key === 'ArrowLeft') step(-1);
      }}
    >
      <button type="button" className="viewer-btn viewer-close" onClick={onHide} aria-label="Close picture">
        <i className="bi bi-x-lg" aria-hidden="true" />
      </button>
      {img && <img src={img.src} alt={img.alt} />}
      {many && (
        <>
          <button type="button" className="viewer-btn viewer-prev" onClick={() => step(-1)} aria-label="Previous picture">
            <i className="bi bi-chevron-left" aria-hidden="true" />
          </button>
          <button type="button" className="viewer-btn viewer-next" onClick={() => step(1)} aria-label="Next picture">
            <i className="bi bi-chevron-right" aria-hidden="true" />
          </button>
          <div className="viewer-count" aria-live="polite">
            {i + 1} of {images.length}
          </div>
        </>
      )}
    </Modal>
  );
}
