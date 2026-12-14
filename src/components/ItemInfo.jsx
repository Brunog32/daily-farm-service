import { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import { ITEM_TYPE_SPECS, itemInfoKey, matchingParts } from '../domain/itemInfo';
import PhotoGallery from './PhotoGallery';

/**
 * Ícono (i) de los ítems "según tambo" (M5): qué especificación mirar, el valor de la planilla
 * del tambo si existe y los repuestos/insumos cargados para ese tambo (con fotos).
 */
const ItemInfo = ({ item, specValue, tamboParts = [] }) => {
    const [open, setOpen] = useState(false);
    const wrap = useRef(null);
    const name = typeof item === 'string' ? item : item?.name;
    const spec = ITEM_TYPE_SPECS[itemInfoKey(item)];
    const parts = matchingParts(item, tamboParts);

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
                aria-label={`Especificación: ${name}`}
                aria-expanded={open}
                onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
            >
                <Info size={16} />
            </button>
            {open && (
                <div className="s1-info-pop" role="dialog" aria-label={`Especificación de ${name}`} onClick={(e) => e.stopPropagation()}>
                    <div className="s1-info-head">
                        <strong>{name}</strong>
                        <button type="button" className="s1-icon-btn" onClick={() => setOpen(false)} aria-label="Cerrar"><X size={16} /></button>
                    </div>
                    {specValue && String(specValue).trim() && (
                        <p><span className="s1-label">En la planilla del tambo</span>{String(specValue).trim()}</p>
                    )}
                    {spec ? <p><span className="s1-label">Qué mirar</span>{spec}</p> : !specValue && (
                        <p className="s1-muted">Sin especificación cargada para este ítem.</p>
                    )}
                    {parts.length > 0 && (
                        <div>
                            <span className="s1-label">Cargado en este tambo</span>
                            {parts.map((p) => (
                                <div key={p.id} className="s1-info-part">
                                    <p>{[p.label || p.name, p.value, p.brand, p.model].filter(Boolean).join(' · ')}{p.notes ? ` — ${p.notes}` : ''}</p>
                                    {p.photos?.length > 0 && <PhotoGallery photos={p.photos} />}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </span>
    );
};

export default ItemInfo;
