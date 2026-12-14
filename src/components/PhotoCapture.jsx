import { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { queuePhoto } from '../services/photos';

/**
 * Botón que abre la cámara (o la galería). Comprime en el dispositivo, encola para subir
 * (funciona sin señal) y devuelve la referencia con onAdded(photoRef[]).
 */
const PhotoCapture = ({ entity, entityId, onAdded, label = 'Agregar foto', uploadedBy = '' }) => {
    const input = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const onFiles = async (files) => {
        const list = [...(files || [])].filter((f) => f.type.startsWith('image/'));
        if (!list.length) return;
        setBusy(true);
        setError('');
        try {
            const refs = [];
            for (const f of list) refs.push({ ...(await queuePhoto(f, { entity, entityId })), uploadedBy });
            onAdded(refs);
        } catch (e) {
            console.error('Foto', e);
            setError('No se pudo procesar la foto. Probá de nuevo.');
        } finally {
            setBusy(false);
            if (input.current) input.current.value = '';
        }
    };

    return (
        <div className="s1-photo-capture">
            <input
                ref={input}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                hidden
                onChange={(e) => onFiles(e.target.files)}
            />
            <button type="button" className="btn-secondary-jm btn-sm" onClick={() => input.current?.click()} disabled={busy}>
                {busy ? <Loader2 size={16} className="s1-spin" /> : <Camera size={16} />}
                <span>{busy ? 'Procesando…' : label}</span>
            </button>
            {error && <p className="s1-error">{error}</p>}
        </div>
    );
};

export default PhotoCapture;
