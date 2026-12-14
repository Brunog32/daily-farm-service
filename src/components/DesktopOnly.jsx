import { Monitor } from 'lucide-react';
import { useDeviceClass } from '../hooks/useDeviceClass';

// Regla de UX (plan 5.1), no de seguridad: la seguridad está en las reglas de Firestore por rol.

/** Muestra las acciones administrativas solo en escritorio. */
export const DesktopOnly = ({ children, fallback = null }) => (useDeviceClass() === 'desktop' ? children : fallback);

/** Aviso "Vista de consulta" para tablet y celular. */
export const ConsultNotice = ({ text = 'Vista de consulta: para cargar o editar, usá la versión de escritorio.' }) =>
    useDeviceClass() === 'desktop' ? null : (
        <div className="s1-banner info" role="note">
            <Monitor size={16} />
            <span>{text}</span>
        </div>
    );
