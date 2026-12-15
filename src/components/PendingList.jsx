import { useState } from 'react';
import { Plus, Trash2, CheckCircle2, Circle } from 'lucide-react';

/**
 * Lista editable de pendientes. items: [{ id, text, status }].
 * - onAdd(text), onToggle(id), onRemove(id) (opcional), onEdit(id, text) (opcional)
 */
const PendingList = ({ items, onAdd, onToggle, onRemove, onEdit, placeholder = 'Agregar pendiente y Enter…', emptyText = 'Sin pendientes.', readOnly = false }) => {
    const [text, setText] = useState('');
    const add = () => {
        const t = text.trim();
        if (!t) return;
        onAdd(t);
        setText('');
    };
    return (
        <div className="s1-pendings">
            {items.length === 0 && <p className="s1-muted">{emptyText}</p>}
            <ul>
                {items.map((p) => (
                    <li key={p.id} className={p.status === 'done' ? 'done' : ''}>
                        <button
                            type="button"
                            className="s1-check"
                            onClick={() => onToggle?.(p.id)}
                            disabled={readOnly || !onToggle}
                            aria-pressed={p.status === 'done'}
                            aria-label={p.status === 'done' ? `Reabrir: ${p.text}` : `Marcar resuelto: ${p.text}`}
                        >
                            {p.status === 'done' ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                        </button>
                        {onEdit && !readOnly ? (
                            <input value={p.text} onChange={(e) => onEdit(p.id, e.target.value)} aria-label="Texto del pendiente" />
                        ) : (
                            <span>{p.text}{p.meta && <small>{p.meta}</small>}</span>
                        )}
                        {onRemove && !readOnly && (
                            <button type="button" className="s1-icon-btn" onClick={() => onRemove(p.id)} aria-label={`Quitar: ${p.text}`}>
                                <Trash2 size={16} />
                            </button>
                        )}
                    </li>
                ))}
            </ul>
            {onAdd && !readOnly && (
                <div className="s1-add-row">
                    <input
                        value={text}
                        placeholder={placeholder}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
                        aria-label="Nuevo pendiente"
                    />
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={add} disabled={!text.trim()}>
                        <Plus size={16} /> Agregar
                    </button>
                </div>
            )}
        </div>
    );
};

export default PendingList;
