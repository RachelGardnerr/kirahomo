import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useMihomo();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => {
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'warning'
            ? AlertTriangle
            : t.type === 'error'
            ? XCircle
            : Info;
        return (
          <div key={t.id} className={`toast-item glass-card ${t.type}`}>
            <Icon size={16} className="toast-icon" />
            <span className="toast-msg">{t.message}</span>
            <button type="button" className="toast-close" onClick={() => dismissToast(t.id)}>
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
