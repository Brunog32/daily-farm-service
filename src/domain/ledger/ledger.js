import { collection, doc, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { signedAmount, PARTY_TYPES } from './kinds.js';

/**
 * Arma el documento de un movimiento (puro, testeable). `amountCents` es el importe positivo;
 * el signo lo pone el tipo (salvo 'adjustment').
 */
export const buildMovement = ({ account, accountId, kind, amountCents, date, dueDate, tamboId, description, refType, refId, reversalOf, uid }) => {
    if (!accountId) throw new Error('Falta accountId');
    if (!uid) throw new Error('Falta el usuario que registra el movimiento');
    if (!PARTY_TYPES.includes(account?.type)) throw new Error('Cuenta inválida');
    if (tamboId && account.type !== 'client') throw new Error('tamboId solo aplica a cuentas de cliente');
    const m = {
        accountId,
        partyType: account.type,
        kind,
        amount: signedAmount(kind, amountCents),
        date: date instanceof Date ? Timestamp.fromDate(date) : date || Timestamp.now(),
        description: description || '',
        createdBy: uid,
    };
    if (dueDate) m.dueDate = dueDate instanceof Date ? Timestamp.fromDate(dueDate) : dueDate;
    if (tamboId) m.tamboId = tamboId;
    if (refType) m.refType = refType;
    if (refId) m.refId = refId;
    if (reversalOf) m.reversalOf = reversalOf;
    return m;
};

/** Datos para anular un movimiento con un contramovimiento (nunca se edita ni borra historia). */
export const reversalInput = (original, originalId, uid, description) => ({
    accountId: original.accountId,
    kind: 'adjustment',
    amountCents: -original.amount,
    tamboId: original.tamboId,
    reversalOf: originalId,
    description: description || `Anulación de ${originalId}`,
    uid,
});

/**
 * Registra un movimiento y actualiza el saldo cacheado de la cuenta en UNA transacción.
 * Las transacciones fallan sin conexión: las pantallas financieras exigen estar online.
 * Las reglas de Firestore verifican que el saldo cambie exactamente por `amount`.
 */
export const postMovement = async (db, input) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Sin conexión: los movimientos contables requieren estar online');
    }
    const accountRef = doc(db, 'accounts', input.accountId);
    const movementRef = doc(collection(db, 'movements'));
    await runTransaction(db, async (tx) => {
        const accSnap = await tx.get(accountRef);
        if (!accSnap.exists()) throw new Error('La cuenta no existe');
        const account = accSnap.data();
        const movement = buildMovement({ ...input, account });
        tx.set(movementRef, { ...movement, createdAt: serverTimestamp() });
        tx.update(accountRef, {
            balance: (account.balance || 0) + movement.amount,
            lastMovementId: movementRef.id,
            updatedAt: serverTimestamp(),
        });
    });
    return movementRef.id;
};

/** Crea la cuenta corriente de un cliente o proveedor (saldo inicial 0). */
export const buildAccount = ({ type, partyId, name }) => {
    if (!PARTY_TYPES.includes(type)) throw new Error('Tipo de cuenta inválido');
    if (!partyId) throw new Error('Falta partyId');
    return { type, partyId, name: name || '', balance: 0, currency: 'ARS' };
};
