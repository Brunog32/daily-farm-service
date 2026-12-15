import { Camera, ClipboardList, CloudOff } from 'lucide-react';
import { closingSummary } from '../domain/serviceClosing';
import { usePhotoQueue } from '../hooks/usePhotoQueue';

/** Resumen del cierre en el historial (M9). Services viejos sin cierre: "—". */
const ClosingSummary = ({ closing }) => {
    const queue = usePhotoQueue();
    const text = closingSummary(closing);
    if (!text) return <div className="s1-closing-sum muted">Cierre: —</div>;
    const photos = closing.photos || [];
    const pendingHere = photos.filter((p) => queue.some((q) => q.id === p.id)).length;
    const pendings = (closing.pendings || []).length;
    return (
        <div className="s1-closing-sum">
            <span>{text}</span>
            {photos.length > 0 && <span title="Fotos"><Camera size={12} /> {photos.length}</span>}
            {pendings > 0 && <span title="Pendientes"><ClipboardList size={12} /> {pendings}</span>}
            {pendingHere > 0 && <span className="warn" title="Fotos sin subir en este dispositivo"><CloudOff size={12} /> {pendingHere}</span>}
        </div>
    );
};

export default ClosingSummary;
