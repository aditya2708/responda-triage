import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { X } from 'lucide-react';
import { useUpdateIncidentCategory } from '../api/hooks';
import type { Category, Incident, Urgency } from '../api/types';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  URGENCY_LABELS,
  URGENCY_ORDER,
} from '../lib/constants';

interface OverrideDialogProps {
  incident: Incident | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function OverrideDialog({
  incident,
  onClose,
  onSaved,
}: OverrideDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [category, setCategory] = useState<Category>('GENERAL_INQUIRY');
  const [urgency, setUrgency] = useState<Urgency>('MEDIUM');
  const [formError, setFormError] = useState<string | null>(null);
  const mutation = useUpdateIncidentCategory();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (incident) {
      setCategory(incident.category ?? 'GENERAL_INQUIRY');
      setUrgency(incident.urgency ?? 'MEDIUM');
      setFormError(null);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [incident]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!incident) {
      return;
    }

    setFormError(null);
    mutation.mutate(
      { id: incident.id, payload: { category, urgency } },
      {
        onSuccess: (response) => {
          onSaved(
            response.syncTriggered
              ? 'Kategori diperbarui. Sinkronisasi ke Notion dan WhatsApp dimulai.'
              : 'Kategori diperbarui.',
          );
          onClose();
        },
        onError: (error: unknown) => {
          setFormError(
            error instanceof Error
              ? error.message
              : 'Gagal menyimpan perubahan.',
          );
        },
      },
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className="override-dialog"
      aria-labelledby="override-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      {incident ? (
        <form onSubmit={handleSubmit}>
          <header className="dialog__head">
            <div>
              <h2 id="override-title">Ubah kategori</h2>
              <p>
                Koreksi hasil triage AI. Perubahan akan ditandai sebagai
                override manual.
              </p>
            </div>
            <button
              type="button"
              className="dialog__close"
              aria-label="Tutup dialog"
              onClick={onClose}
            >
              <X size={17} />
            </button>
          </header>

          <div className="dialog__body">
            <div className="dialog__meta">
              <strong>{incident.customerName}</strong>
              <span>{incident.messageText}</span>
            </div>

            <div className="field">
              <label htmlFor="override-category">Kategori</label>
              <select
                id="override-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as Category)
                }
              >
                {CATEGORY_ORDER.map((code) => (
                  <option key={code} value={code}>
                    {CATEGORY_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="override-urgency">Urgensi</label>
              <select
                id="override-urgency"
                value={urgency}
                onChange={(event) =>
                  setUrgency(event.target.value as Urgency)
                }
              >
                {URGENCY_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {URGENCY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </div>

          <footer className="dialog__foot">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onClose}
              disabled={mutation.isPending}
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
          </footer>
        </form>
      ) : null}
    </dialog>
  );
}
