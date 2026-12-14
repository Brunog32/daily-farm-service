import { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Loader2 } from 'lucide-react';
import { queuePhoto } from '../services/photos';

/**
 * Botón que abre la cámara (o la galería). Comprime en el dispositivo, encola para subir
 * (funciona sin señal) y devuelve la referencia con onAdded(photoRef[]).
 */
const PhotoCapture = ({ entity, entityId, onAdded, label = 'Agregar foto', uploadedBy = '' }) => {
    const input = useRef(null);
    const gallery = useRef(null);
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
            if (gallery.current) gallery.current.value = '';
        }
    };

    // En celular/tablet: dos opciones (cámara o galería). En la compu, un solo botón para elegir archivos.
    const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    const inputProps = { type: 'file', accept: 'image/*', multiple: true, hidden: true, onChange: (e) => onFiles(e.target.files) };

    return (
        <div className="s1-photo-capture">
            <input ref={input} capture="environment" {...inputProps} />
            <input ref={gallery} {...inputProps} />
            {touch ? (
                <>
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={() => input.current?.click()} disabled={busy}>
                        {busy ? <Loader2 size={16} className="s1-spin" /> : <Camera size={16} />}
                        <span>{busy ? 'Procesando…' : 'Sacar foto'}</span>
                    </button>
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={() => gallery.current?.click()} disabled={busy}>
                        <ImageIcon size={16} /><span>Galería</span>
                    </button>
                </>
            ) : (
                <button type="button" className="btn-secondary-jm btn-sm" onClick={() => gallery.current?.click()} disabled={busy}>
                    {busy ? <Loader2 size={16} className="s1-spin" /> : <Camera size={16} />}
                    <span>{busy ? 'Procesando…' : label}</span>
                </button>
            )}
            {error && <p className="s1-error">{error}</p>}
        </div>
    );
};

export default PhotoCapture;
