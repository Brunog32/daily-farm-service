import { useEffect, useState } from 'react';
import { deviceClassForWidth } from '../domain/device';

/** 'desktop' | 'tablet' | 'mobile' según el ancho de la ventana (plan 5.1). */
export const useDeviceClass = () => {
    const [cls, setCls] = useState(() => deviceClassForWidth(window.innerWidth));
    useEffect(() => {
        const onResize = () => setCls(deviceClassForWidth(window.innerWidth));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return cls;
};
