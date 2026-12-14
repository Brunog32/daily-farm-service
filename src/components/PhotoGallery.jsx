import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloudOff, X, Trash2, ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { getLocalPhotoUrl, getPhotoUrl } from '../services/photos';
import { usePhotoQueue } from '../hooks/usePhotoQueue';

// Miniatura: si la foto está en la cola de este dispositivo se muestra la copia local; si no, la de Storage.
const useSrc = (photo, pending, { thumb }) => {
    const key = `${photo.id}|${pending ? 'local' : 'remote'}|${thumb ? 't' : 'f'}`;
    const [state, setState] = useState({ key: null, src: null, failed: false });
    useEffect(() => {
        let alive = true;
        let local = null;
        (async () => {
            try {
                if (pending) {
                    local = await getLocalPhotoUrl(photo.id, { thumb });
                    if (alive && local) return setState({ key, src: local, failed: false });
                }
                const url = await getPhotoUrl(thumb ? photo.thumbPath : photo.path);
                if (alive) setState({ key, src: url, failed: false });
            } catch {
                if (alive) setState({ key, src: null, failed: true });
            }
        })();
        return () => { alive = false; if (local) URL.revokeObjectURL(local); };
    }, [key, photo.id, photo.path, photo.thumbPath, pending, thumb]);
    return state.key === key ? state : { src: null, failed: false };
};

const Thumb = ({ photo, pending, onOpen, onDelete }) => {
    const { src, failed } = useSrc(photo, pending, { thumb: true });
    return (
        <div className="s1-thumb">
            <button type="button" className="s1-thumb-img" onClick={onOpen} aria-label={`Ver foto${photo.caption ? `: ${photo.caption}` : ''}`}>
                {src ? <img src={src} alt={photo.caption || 'Foto'} loading="lazy" /> : failed ? <ImageOff size={20} /> : <span className="s1-skeleton" />}
            </button>
            {pending && (
                <span className="s1-thumb-state" title="Guardada en este dispositivo, se sube sola al volver la señal">
                    <CloudOff size={12} /> Pendiente de subir
                </span>
            )}
            {failed && !pending && <span className="s1-thumb-state warn">Subiendo desde otro equipo</span>}
            {onDelete && (
                <button type="button" className="s1-thumb-del" onClick={onDelete} aria-label="Borrar foto">
                    <Trash2 size={14} />
                </button>
            )}
        </div>
    );
};

const Viewer = ({ photos, index, pendingIds, onClose, onMove }) => {
    const photo = photos[index];
    const { src } = useSrc(photo, pendingIds.has(photo.id), { thumb: false });
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowRight') onMove(1);
            if (e.key === 'ArrowLeft') onMove(-1);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose, onMove]);
    return createPortal(
        <div className="s1-viewer" role="dialog" aria-modal="true" aria-label="Foto" onClick={onClose}>
            <button type="button" className="s1-viewer-close" onClick={onClose} aria-label="Cerrar"><X size={24} /></button>
            {photos.length > 1 && (
                <>
                    <button type="button" className="s1-viewer-nav left" onClick={(e) => { e.stopPropagation(); onMove(-1); }} aria-label="Anterior"><ChevronLeft size={28} /></button>
                    <button type="button" className="s1-viewer-nav right" onClick={(e) => { e.stopPropagation(); onMove(1); }} aria-label="Siguiente"><ChevronRight size={28} /></button>
                </>
            )}
            {src ? <img src={src} alt={photo.caption || 'Foto'} onClick={(e) => e.stopPropagation()} /> : <span className="s1-skeleton big" />}
            <p className="s1-viewer-caption">{index + 1} / {photos.length}{photo.caption ? ` · ${photo.caption}` : ''}</p>
        </div>,
        document.body,
    );
};

/** Grilla de miniaturas + visor. onDelete(photo) solo para admin. */
const PhotoGallery = ({ photos = [], onDelete, emptyText = 'Sin fotos todavía.' }) => {
    const queue = usePhotoQueue();
    const pendingIds = new Set(queue.map((q) => q.id));
    const [open, setOpen] = useState(null);
    if (!photos.length) return <p className="s1-muted">{emptyText}</p>;
    return (
        <>
            <div className="s1-gallery">
                {photos.map((p, i) => (
                    <Thumb
                        key={p.id}
                        photo={p}
                        pending={pendingIds.has(p.id)}
                        onOpen={() => setOpen(i)}
                        onDelete={onDelete ? () => onDelete(p) : undefined}
                    />
                ))}
            </div>
            {open !== null && photos[open] && (
                <Viewer
                    photos={photos}
                    index={open}
                    pendingIds={pendingIds}
                    onClose={() => setOpen(null)}
                    onMove={(d) => setOpen((i) => (i + d + photos.length) % photos.length)}
                />
            )}
        </>
    );
};

export default PhotoGallery;
