import { useState, useEffect } from 'preact/hooks';
import type { Subtask } from '../../shared/types';
import { ui } from '../utils/i18n';
import ConfirmModal from './ConfirmModal';

interface SubtaskListProps {
  subtasks: Subtask[];
  editing: boolean;
  onChange: (updated: Subtask[]) => void;
}

export default function SubtaskList({ subtasks, editing, onChange }: SubtaskListProps) {
  const [local, setLocal] = useState<Subtask[]>(subtasks);
  const [newLabel, setNewLabel] = useState('');
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Sync when parent provides a fresh list (e.g. after server save)
  useEffect(() => { setLocal(subtasks); }, [subtasks]);

  const done = local.filter(s => s.done).length;

  function toggle(id: string) {
    const updated = local.map(s => s.id === id ? { ...s, done: !s.done } : s);
    setLocal(updated);
    onChange(updated);
  }

  function add() {
    if (!newLabel.trim()) return;
    const id = crypto.randomUUID().replace(/-/g, '');
    const updated = [...local, { id, label: newLabel.trim(), done: false }];
    setLocal(updated);
    onChange(updated);
    setNewLabel('');
  }

  function confirmRemove(id: string) {
    const updated = local.filter(s => s.id !== id);
    setLocal(updated);
    onChange(updated);
    setRemovingId(null);
  }

  function onDragStart(idx: number) {
    setDragFromIdx(idx);
  }

  function onDrop(idx: number) {
    const from = dragFromIdx;
    setDragOverIdx(null);
    setDragFromIdx(null);
    if (from === null || from === idx) return;
    const reordered = [...local];
    const [item] = reordered.splice(from, 1);
    reordered.splice(idx, 0, item!);
    setLocal(reordered);
    onChange(reordered);
  }

  return (
    <section class="subtask-list">
      <h3>
        {ui.subtasks}
        {local.length > 0 && (
          <span class="subtask-count"> ({done}/{local.length} voltooid)</span>
        )}
      </h3>
      {local.map((s, idx) => (
        <div
          key={s.id}
          class={`subtask-row${dragOverIdx === idx ? ' subtask-row--drag-over' : ''}`}
          draggable={editing}
          onDragStart={() => onDragStart(idx)}
          onDragOver={e => { e.preventDefault(); setDragOverIdx(idx); }}
          onDrop={() => onDrop(idx)}
          onDragLeave={() => setDragOverIdx(null)}
          onDragEnd={() => { setDragFromIdx(null); setDragOverIdx(null); }}
        >
          {editing && <span class="drag-handle" title="Versleep">⠿</span>}
          <input
            type="checkbox"
            checked={s.done}
            onChange={() => toggle(s.id)}
          />
          <span class={s.done ? 'subtask-label subtask-label--done' : 'subtask-label'}>
            {s.label}
          </span>
          {editing && (
            <button
              type="button"
              class="subtask-remove danger outline"
              onClick={() => setRemovingId(s.id)}
              aria-label="Verwijder subtaak"
            >
              ✕
            </button>
          )}
        </div>
      ))}
      {editing && (
        <div class="subtask-add">
          <input
            type="text"
            placeholder={ui.add_subtask}
            value={newLabel}
            onInput={e => setNewLabel((e.target as HTMLInputElement).value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          />
          <button type="button" class="outline" onClick={add}>{ui.add}</button>
        </div>
      )}
      {removingId && (
        <ConfirmModal
          message={ui.confirm_remove_subtask}
          onConfirm={() => confirmRemove(removingId!)}
          onCancel={() => setRemovingId(null)}
        />
      )}
    </section>
  );
}
