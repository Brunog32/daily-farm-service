import { useEffect, useState } from 'react';
import { watchPhotoQueue } from '../services/photos';

/** Fotos de este dispositivo todavía sin subir: [{ id, path, createdAt, attempts, lastError }]. */
export const usePhotoQueue = () => {
    const [items, setItems] = useState([]);
    useEffect(() => watchPhotoQueue(setItems), []);
    return items;
};
