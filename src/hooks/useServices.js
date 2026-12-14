import { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, doc, setDoc, query, orderBy } from 'firebase/firestore';
import { db } from '../services/firebase';

export const useServices = (type = 'service') => {
    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(true);
    const collectionName = type === 'urgencia' ? 'urgencias' : 'services';

    useEffect(() => {
        const q = query(collection(db, collectionName), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setServices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            setLoading(false);
        });
        return () => unsubscribe();
    }, [collectionName]);

    // Con `id` (el del borrador) la escritura es idempotente: un reintento no duplica el service.
    const addService = async (serviceData, id = null) => {
        try {
            const data = { ...serviceData, createdAt: new Date().toISOString() };
            if (id) await setDoc(doc(db, collectionName, id), data);
            else await addDoc(collection(db, collectionName), data);
        } catch (err) {
            console.error('Error adding service:', err);
            throw err;
        }
    };

    return { services, loading, addService };
};
