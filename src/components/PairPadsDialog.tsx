import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { getBasePath } from "../lib/basePath";
import type { PadRoomDto, PadSnapshot } from "../../shared/pad";
import { CloseIcon, Spinner } from "./icons";

interface PairPadsDialogProps {
  open: boolean;
  room: PadRoomDto | null;
  snapshot: PadSnapshot;
  creating: boolean;
  error: string | null;
  onCreate(): void;
  onDisconnect(): void;
  onClose(): void;
}

export function PairPadsDialog({
  open,
  room,
  snapshot,
  creating,
  error,
  onCreate,
  onDisconnect,
  onClose,
}: PairPadsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [serverBase, setServerBase] = useState(
    () => `${window.location.origin}${getBasePath()}`,
  );
  const [qr, setQr] = useState({ left: "", right: "" });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) {
      dialog.close();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
  }, [open]);

  const base = serverBase.trim().replace(/\/+$/, "");
  const leftUrl = useMemo(
    () => (room && base ? `${base}/pad?code=${encodeURIComponent(room.code)}&side=left` : ""),
    [base, room],
  );
  const rightUrl = useMemo(
    () => (room && base ? `${base}/pad?code=${encodeURIComponent(room.code)}&side=right` : ""),
    [base, room],
  );

  useEffect(() => {
    if (!open || !room || !leftUrl || !rightUrl) {
      setQr({ left: "", right: "" });
      return;
    }
    let active = true;
    const options = {
      margin: 1,
      width: 220,
      color: { dark: "#111217", light: "#ffffff" },
    };
    void Promise.all([QRCode.toDataURL(leftUrl, options), QRCode.toDataURL(rightUrl, options)])
      .then(([left, right]) => {
        if (active) setQr({ left, right });
      })
      .catch(() => {
        if (active) setQr({ left: "", right: "" });
      });
    return () => {
      active = false;
    };
  }, [open, room, leftUrl, rightUrl]);

  const localHost =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

  return (
    <dialog
      ref={dialogRef}
      className="modal pair-pads-modal"
      aria-label="Phone pads"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="modal-card pair-pads-card">
        <div className="session-setup-top">
          <div>
            <div className="eyebrow">Phone pads</div>
            <h2>Pair two phones</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close phone pads"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          <p className="session-setup-lead">
            Open one link on one or both phones. With two pads: hold both to arm, lift both to
            start, touch either to stop — inspection is skipped. With one pad: hold and lift to
            start; if 15s inspection is on it runs first, then hold and lift again to start the
            solve.
          </p>

          <label className="pair-server-address">
            <span className="eyebrow">Server address for phones</span>
            <input
              value={serverBase}
              onChange={(event) => setServerBase(event.target.value)}
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          {localHost ? (
            <p className="pair-warning">
              The page is on localhost, so phones cannot use this address. Replace it with the
              server's LAN address, for example http://192.168.1.x:3010.
            </p>
          ) : null}

          {error ? (
            <div className="page-error pair-error">
              <p>{error}</p>
              {!room ? (
                <button type="button" className="btn btn--outline" onClick={onCreate}>
                  Try again
                </button>
              ) : null}
            </div>
          ) : null}

          {creating || (!room && !error) ? (
            <div className="pair-loading">
              <Spinner />
              <span>Creating pairing room…</span>
            </div>
          ) : room ? (
            <>
              <div className="pair-room-code">
                <span className="eyebrow">Pairing code</span>
                <strong>{room.code}</strong>
                <span className={`pair-status${snapshot.displayConnected ? " is-on" : ""}`}>
                  {snapshot.displayConnected ? "Timer screen connected" : "Connecting timer screen…"}
                </span>
              </div>

              <div className="pair-pads-grid">
                {(
                  [
                    { side: "left", label: "Left pad", url: leftUrl, image: qr.left },
                    { side: "right", label: "Right pad", url: rightUrl, image: qr.right },
                  ] as const
                ).map((pad) => {
                  const connected = snapshot.connected[pad.side];
                  return (
                    <section className={`pair-pad-card pair-pad-card--${pad.side}`} key={pad.side}>
                      <div className="pair-pad-head">
                        <strong>{pad.label}</strong>
                        <span className={`pair-status${connected ? " is-on" : ""}`}>
                          {connected ? "Connected" : "Waiting"}
                        </span>
                      </div>
                      {pad.image ? (
                        <img className="pair-qr" src={pad.image} alt={`${pad.label} QR code`} />
                      ) : (
                        <div className="pair-qr pair-qr--empty">QR unavailable</div>
                      )}
                      <code className="pair-link">{pad.url}</code>
                    </section>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>

        <div className="modal-actions pair-actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onDisconnect}
            disabled={!room}
          >
            Disconnect pads
          </button>
          <button type="button" className="btn btn--accent" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
