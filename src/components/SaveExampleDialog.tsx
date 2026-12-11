import { useEffect, useRef, useState } from "react";

interface SaveExampleDialogProps {
  open: boolean;
  defaultName: string;
  busy: boolean;
  error: string | null;
  onSave(name: string): void;
  onCancel(): void;
}

export function SaveExampleDialog({
  open,
  defaultName,
  busy,
  error,
  onSave,
  onCancel,
}: SaveExampleDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setName(defaultName);
      if (!dialog.open) dialog.showModal();
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, defaultName]);

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !busy) onCancel();
      }}
    >
      <div className="modal-card">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSave(name);
          }}
        >
          <div className="modal-top">
            <div className="eyebrow">Save example</div>
            <h2>Name this scramble</h2>
          </div>
          <div className="modal-body">
            <p>Saved examples stay private to your account and can be loaded back into the schematic.</p>
            <label className="field">
              <span>Example name</span>
              <input
                ref={inputRef}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                placeholder="Blindfolded practice scramble"
                required
              />
            </label>
            <p className="modal-hint">{name.trim().length}/60 characters</p>
            {error ? <p className="form-error">{error}</p> : null}
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--accent"
              disabled={busy || name.trim().length === 0}
            >
              {busy ? "Saving…" : "Save example"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
