import Modal from './Modal';

export default function ConfirmDialog({ title, children, action, danger = false, busy = false, onConfirm, onCancel }) {
  return <Modal title={title} onCancel={onCancel} busy={busy}>
    <form className="stack-form" onSubmit={(event) => {
      event.preventDefault();
      if (!busy) void onConfirm();
    }}>
      {children}
      <div className="dialog-actions">
        <button className="button button--ghost" type="button" disabled={busy} onClick={onCancel}>Voltar</button>
        <button className={`button ${danger ? 'button--danger' : 'button--primary'}`} disabled={busy}>{busy ? 'Processando…' : action}</button>
      </div>
    </form>
  </Modal>;
}
