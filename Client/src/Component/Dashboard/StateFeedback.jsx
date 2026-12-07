import React from 'react';
import { FaSpinner, FaExclamationTriangle, FaInbox } from 'react-icons/fa';

export function LoadingState({ message = 'Loading your adventure...' }) {
  return (
    <div className="rpg-state-card" role="status" aria-live="polite">
      <FaSpinner className="rpg-spin rpg-state-icon" />
      <p className="rpg-state-text">{message}</p>
    </div>
  );
}

export function ErrorState({ message = 'Something went wrong.', onRetry }) {
  return (
    <div className="rpg-state-card rpg-state-error" role="alert">
      <FaExclamationTriangle className="rpg-state-icon" />
      <p className="rpg-state-text">{message}</p>
      {onRetry && (
        <button type="button" className="rpg-btn rpg-btn-secondary" onClick={onRetry}>
          Try Again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', description, actionLabel, onAction }) {
  return (
    <div className="rpg-state-card rpg-state-empty">
      <FaInbox className="rpg-state-icon" />
      <h4 className="rpg-state-title">{title}</h4>
      {description && <p className="rpg-state-text">{description}</p>}
      {actionLabel && onAction && (
        <button type="button" className="rpg-btn rpg-btn-primary" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
