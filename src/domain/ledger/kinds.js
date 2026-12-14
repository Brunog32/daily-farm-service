// Convención de signos del ledger (definida una sola vez):
//   amount > 0  => aumenta lo que el tercero nos debe (cliente) / lo que le debemos (proveedor, visto desde su cuenta)
//   amount < 0  => lo disminuye
// En cuentas de cliente: factura +, pago -, retención -, nota de crédito -, nota de débito +.
// En cuentas de proveedor se usa la misma convención "desde la cuenta": su factura + (le debemos más), nuestro pago -.

export const MOVEMENT_KINDS = {
    invoice: { sign: +1, label: 'Factura' },
    debit_note: { sign: +1, label: 'Nota de débito' },
    earthwork: { sign: +1, label: 'Movimiento de suelos' },
    payment: { sign: -1, label: 'Pago' },
    withholding: { sign: -1, label: 'Retención' },
    credit_note: { sign: -1, label: 'Nota de crédito' },
    check_in: { sign: -1, label: 'Cheque recibido' },
    check_out: { sign: -1, label: 'Cheque entregado' },
    adjustment: { sign: 0, label: 'Ajuste' }, // el signo lo da quien lo carga
};

export const PARTY_TYPES = ['client', 'supplier'];

/**
 * Aplica el signo del tipo de movimiento a un importe positivo.
 * Para 'adjustment' se respeta el signo recibido.
 */
export const signedAmount = (kind, cents) => {
    const def = MOVEMENT_KINDS[kind];
    if (!def) throw new Error(`Tipo de movimiento desconocido: ${kind}`);
    if (!Number.isSafeInteger(cents) || cents === 0) throw new Error('El importe debe ser un entero distinto de 0 (centavos)');
    if (def.sign === 0) return cents;
    return def.sign * Math.abs(cents);
};
