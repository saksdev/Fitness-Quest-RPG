import React from 'react';

export default function ConfirmModal({
  isOpen,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDanger = false,
  isBusy = false,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null;

  return (
    <div className="rpg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
      <div className="rpg-modal">
        <h3 id="confirm-modal-title" className="rpg-modal-title">{title}</h3>
        <p className="rpg-modal-text">{message}</p>
        <div className="rpg-modal-actions">
          <button
            type="button"
            className="rpg-btn rpg-btn-ghost"
            onClick={onCancel}
            disabled={isBusy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`rpg-btn ${isDanger ? 'rpg-btn-danger' : 'rpg-btn-primary'}`}
            onClick={onConfirm}
            disabled={isBusy}
          >
            {isBusy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
