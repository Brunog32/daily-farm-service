import { useState } from 'react';
import { CloudUpload } from 'lucide-react';
import { usePhotoQueue } from '../hooks/usePhotoQueue';
import { processPhotoQueue } from '../services/photos';

const ENTITY_LABEL = { services: 'service', urgencias: 'urgencia', tambos: 'tambo', parts: 'repuesto', earthworks: 'parte de suelos' };

/** "3 fotos pendientes de subir", junto al indicador de offline. Al tocarlo lista qué falta. */
const UploadQueueBadge = () => {
    const items = usePhotoQueue();
    const [open, setOpen] = useState(false);
    if (!items.length) return null;
    return (
        <div className="s1-queue-badge-wrap">
            <button type="button" className="s1-queue-badge" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                <CloudUpload size={16} />
                <span>{items.length} {items.length === 1 ? 'foto pendiente' : 'fotos pendientes'}<span className="mobile-hidden"> de subir</span></span>
            </button>
            {open && (
                <div className="s1-queue-pop" role="dialog" aria-label="Fotos pendientes de subir">
                    <p>Están guardadas en este dispositivo y se suben solas cuando vuelve la señal. No cierres sesión hasta que terminen.</p>
                    <ul>
                        {items.map((it) => {
                            const [, entity, entityId] = it.path.split('/');
                            return (
                                <li key={it.id}>
                                    Foto de {ENTITY_LABEL[entity] || entity} <code>{entityId.slice(0, 14)}</code>
                                    {it.attempts > 0 && <small> · {it.attempts} intentos</small>}
                                </li>
                            );
                        })}
                    </ul>
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={() => processPhotoQueue()} disabled={!navigator.onLine}>
                        Reintentar ahora
                    </button>
                </div>
            )}
        </div>
    );
};

export default UploadQueueBadge;
