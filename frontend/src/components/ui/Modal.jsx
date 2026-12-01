import { useEffect, useId, useRef } from 'react';

export default function Modal({ title, children, onCancel, busy = false, variant = 'dialog', className = '', headingRef }) {
  const dialog = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (opener instanceof HTMLElement && opener.isConnected && !opener.matches(':disabled')) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  return <dialog
    ref={dialog}
    className={`ds-modal ds-modal--${variant} ${className}`}
    aria-labelledby={titleId}
    onCancel={(event) => {
      event.preventDefault();
      if (!busy) onCancel();
    }}
  >
    <h2 id={titleId} ref={headingRef} tabIndex={-1}>{title}</h2>
    {children}
  </dialog>;
}
