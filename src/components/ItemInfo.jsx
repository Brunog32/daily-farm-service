import { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import { matchingParts } from '../domain/itemInfo';
import PhotoGallery from './PhotoGallery';

/**
 * Ícono (i) de los ítems "según tambo" (M5): muestra sobre todo la MARCA y el MODELO de lo instalado en
 * este tambo (componentes de Instalaciones), con su valor, notas y fotos. El valor de la planilla va abajo.
 */
const ItemInfo = ({ item, specValue, tamboParts = [] }) => {
    const [open, setOpen] = useState(false);
    const wrap = useRef(null);
    const name = typeof item === 'string' ? item : item?.name;
    const parts = matchingParts(item, tamboParts);
    const raw = specValue && String(specValue).trim();
    // Si el componente ya muestra ese mismo valor, no se repite el de la planilla.
    const planilla = raw && !parts.some((p) => String(p.value || '').trim() === raw) ? raw : '';

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target) && !e.target.closest?.('.s1-viewer')) setOpen(false); };
        document.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onDown);
        return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
    }, [open]);

    return (
        <span className="s1-iteminfo" ref={wrap}>
            <button
                type="button"
                className="s1-info-btn"
                aria-label={`Marca y modelo en este tambo: ${name}`}
                aria-expanded={open}
                onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
            >
                <Info size={16} />
            </button>
            {open && (
                <div className="s1-info-pop" role="dialog" aria-label={`Instalado en este tambo: ${name}`} onClick={(e) => e.stopPropagation()}>
                    <div className="s1-info-head">
                        <strong>{name}</strong>
                        <button type="button" className="s1-icon-btn" onClick={() => setOpen(false)} aria-label="Cerrar"><X size={16} /></button>
                    </div>
                    {parts.map((p) => (
                        <div key={p.id} className="s1-info-part">
                            <dl className="s1-info-bm">
                                <dt>Marca</dt><dd>{p.brand || <span className="s1-muted">Sin cargar</span>}</dd>
                                <dt>Modelo</dt><dd>{p.model || <span className="s1-muted">Sin cargar</span>}</dd>
                            </dl>
                            {(p.label || p.name || p.value) && (
                                <p className="s1-info-sub">{[p.label || p.name, p.value].filter(Boolean).join(': ')}</p>
                            )}
                            {p.notes && <p className="s1-info-sub">{p.notes}</p>}
                            {p.photos?.length > 0 && <PhotoGallery photos={p.photos} />}
                        </div>
                    ))}
                    {parts.length === 0 && (
                        <p className="s1-muted">Sin marca ni modelo cargados para este tambo. Se cargan en el establecimiento, sección Instalaciones.</p>
                    )}
                    {planilla && (
                        <p className="s1-info-sub"><span className="s1-label">En la planilla del tambo</span>{planilla}</p>
                    )}
                </div>
            )}
        </span>
    );
};

export default ItemInfo;
