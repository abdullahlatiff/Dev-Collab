import { fileSize } from '../lib/format';

const ICON = { pdf: 'bi-file-earmark-pdf', doc: 'bi-file-earmark-word', docx: 'bi-file-earmark-word', ppt: 'bi-file-earmark-slides', pptx: 'bi-file-earmark-slides', xls: 'bi-file-earmark-spreadsheet', xlsx: 'bi-file-earmark-spreadsheet', csv: 'bi-file-earmark-spreadsheet', txt: 'bi-file-earmark-text', md: 'bi-file-earmark-text', png: 'bi-file-earmark-image', jpg: 'bi-file-earmark-image', jpeg: 'bi-file-earmark-image', webp: 'bi-file-earmark-image', gif: 'bi-file-earmark-image' };
const iconFor = (name = '') => ICON[name.split('.').pop().toLowerCase()] || 'bi-file-earmark-zip';

const Label = ({ file }) => (
  <>
    <i className={`bi ${iconFor(file.name)} fs-5`} aria-hidden="true" />
    <span className="min-w-0">
      <span className="d-block text-truncate fw-semibold small">{file.name}</span>
      <span className="d-block file-size">{fileSize(file.size)}</span>
    </span>
  </>
);

// files that were already sent, click to download
export function FileLinks({ files, href }) {
  if (!files?.length) return null;
  return (
    <div className="d-flex flex-wrap gap-2 mb-2">
      {files.map((f) => (
        <a key={f.fileId} href={href(f)} className="file-chip" aria-label={`Download ${f.name}, ${fileSize(f.size)}`}>
          <Label file={f} />
          <i className="bi bi-download ms-auto" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}

// files picked but not sent yet
export function PendingFiles({ files, onRemove }) {
  if (!files.length) return null;
  return (
    <div className="d-flex flex-wrap gap-2 my-2">
      {files.map((f, i) => (
        <span key={`${f.name}-${i}`} className="file-chip">
          <Label file={f} />
          <button type="button" className="btn-close ms-auto" style={{ fontSize: '0.6rem' }} aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)} />
        </span>
      ))}
    </div>
  );
}
