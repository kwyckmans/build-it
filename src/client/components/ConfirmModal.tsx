import { useEffect, useRef } from 'preact/hooks';
import { ui } from '../utils/i18n';

interface ConfirmModalProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({ message, onConfirm, onCancel }: ConfirmModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showModal();
    const handleClose = () => onCancel();
    el.addEventListener('close', handleClose);
    return () => {
      el.removeEventListener('close', handleClose);
      if (el.open) el.close();
    };
  }, []);

  return (
    <dialog ref={ref}>
      <article>
        <p>{message}</p>
        <footer>
          <button class="secondary" onClick={onCancel}>{ui.cancel}</button>
          <button class="danger" onClick={onConfirm}>Bevestigen</button>
        </footer>
      </article>
    </dialog>
  );
}
