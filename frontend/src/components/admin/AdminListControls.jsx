import { useEffect, useRef, useState } from 'react';
import Modal from '../ui/Modal';

export function AdminPagination({ label, page, totalPages, total, onPageChange, pageSize, onPageSizeChange, busy = false }) {
  if (!total) return null;
  return <nav className="admin-list-pagination" aria-label={label}>
    <span role="status">Página {page} de {totalPages} · {total} {total === 1 ? 'registro' : 'registros'}</span>
    <div className="admin-list-pagination__controls">
      {onPageSizeChange && <label className="admin-list-page-size">Por página
        <select value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))} disabled={busy}>
          {[10, 20, 50].map((limit) => <option key={limit} value={limit}>{limit}</option>)}
        </select>
      </label>}
      <button type="button" className="button button--ghost button--small" disabled={busy || page <= 1} onClick={() => onPageChange(page - 1)}>Anterior</button>
      <button type="button" className="button button--ghost button--small" disabled={busy || page >= totalPages} onClick={() => onPageChange(page + 1)}>Próxima</button>
    </div>
  </nav>;
}

export function AdminListFeedback({ loading, loadingText = 'Carregando registros…', error, onRetry, children }) {
  if (loading) return <p className="admin-panel__message admin-list-progress" role="status"><span className="admin-list-spinner" aria-hidden="true" />{loadingText}</p>;
  if (error) return <div className="admin-panel__message admin-list-error">
    <p role="alert">{error}</p>
    {onRetry && <button type="button" className="button button--ghost button--small" onClick={onRetry}>Tentar novamente</button>}
  </div>;
  if (!children) return null;
  return <div className="admin-empty admin-list-empty">{children}</div>;
}

export function AdminRecordDialog({ title, fields, onClose }) {
  return <Modal title={title} variant="drawer" className="admin-record-drawer" onCancel={onClose}>
    <dl className="admin-record-fields">{fields.map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd>{value ?? 'Não informado'}</dd>
    </div>)}</dl>
    <div className="dialog-actions"><button className="button button--ghost" type="button" onClick={onClose}>Fechar</button></div>
  </Modal>;
}

export function AdminDraftDialog({ title, dirty, busy, variant = 'drawer', className = '', onCancel, children }) {
  const [step, setStep] = useState('initial');
  const heading = useRef(null);
  const discarding = step === 'discard';

  useEffect(() => {
    if (step !== 'initial') heading.current?.focus({ preventScroll: true });
  }, [step]);

  const requestClose = () => {
    if (busy) return;
    if (discarding) setStep('editing');
    else if (dirty) setStep('discard');
    else onCancel();
  };

  return <Modal title={discarding ? 'Descartar alterações?' : title} busy={busy} onCancel={requestClose} variant={variant} className={className} headingRef={heading}>
    {discarding ? <div className="stack-form">
      <p>Os dados preenchidos serão perdidos se você fechar este formulário.</p>
      <div className="dialog-actions">
        <button className="button button--ghost" type="button" onClick={() => setStep('editing')}>Continuar editando</button>
        <button className="button button--danger" type="button" onClick={onCancel}>Descartar alterações</button>
      </div>
    </div> : children(requestClose)}
  </Modal>;
}
