import { createContext, useCallback, useContext, useState } from 'react';
import { Toast, ToastContainer } from 'react-bootstrap';

const ToastContext = createContext(null);
let nextId = 1;

const ICON = { success: 'bi-check-circle-fill text-success', error: 'bi-exclamation-circle-fill text-danger', info: 'bi-info-circle-fill text-primary' };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // toast('Saved') / toast('Oops', 'error') / toast('Deleted', 'info', { label: 'Undo', onClick })
  const toast = useCallback((message, type = 'success', action = null, delay = 4500) => {
    const id = nextId++;
    setToasts((t) => [...t.slice(-3), { id, message, type, action, delay }]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer position="bottom-center" className="p-3 toast-container" aria-live="polite">
        {toasts.map((t) => (
          <Toast key={t.id} onClose={() => remove(t.id)} delay={t.delay} autohide className="dc-glass">
            <Toast.Body className="d-flex align-items-center gap-2">
              <i className={`bi ${ICON[t.type] || ICON.info}`} aria-hidden="true" />
              <span className="flex-grow-1">{t.message}</span>
              {t.action && (
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  onClick={() => {
                    t.action.onClick();
                    remove(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button type="button" className="btn-close btn-close-sm ms-1" aria-label="Close" onClick={() => remove(t.id)} />
            </Toast.Body>
          </Toast>
        ))}
      </ToastContainer>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
