import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Users, Wand2, ChevronRight } from 'lucide-react';
import { watchClients, createClient, assignTambos } from '../services/clientsData';
import { useTambos } from '../hooks/useTambos';
import { DesktopOnly, ConsultNotice } from '../components/DesktopOnly';
import ClientForm from '../components/ClientForm';
import { TAX_CONDITIONS, filterClients, pendingMigrationGroups } from '../domain/clients';
import { formatCuit } from '../domain/cuit';
import { getCachedUser } from '../services/session';
import { useOnline } from '../hooks/useOnline';

/** Clientes (solo admin): listado, alta y migración asistida de tambos a clientes. */
const Clients = () => {
    const [clients, setClients] = useState(null);
    const [error, setError] = useState('');
    const [term, setTerm] = useState('');
    const [form, setForm] = useState(null); // { initial, tambos, preselected }
    const { tambos } = useTambos();
    const online = useOnline();
    const user = getCachedUser();

    useEffect(() => watchClients(setClients, (e) => { setError(e.code || e.message); setClients([]); }), []);

    const countByClient = useMemo(() => {
        const m = {};
        tambos.forEach((t) => { if (t.clientId) m[t.clientId] = (m[t.clientId] || 0) + 1; });
        return m;
    }, [tambos]);
    const groups = useMemo(() => pendingMigrationGroups(tambos), [tambos]);
    const unassigned = tambos.filter((t) => !t.clientId);
    const list = clients ? filterClients(clients, term) : [];

    const submitNew = async (value, tamboIds) => {
        const id = await createClient(value, user?.username);
        if (tamboIds.length) await assignTambos({ id, legalName: value.legalName }, tamboIds);
        setForm(null);
    };

    return (
        <div className="s1-page animate-fade-in">
            <div className="s1-page-head">
                <div><h2>Clientes</h2><p className="s1-subtitle">A quién se factura. Cada cliente (CUIT) tiene uno o más establecimientos.</p></div>
                <DesktopOnly>
                    <button type="button" className="btn-primary-jm btn-sm" onClick={() => setForm({ initial: null, tambos: unassigned, preselected: [] })} disabled={!online}>
                        <Plus size={16} /> Nuevo cliente
                    </button>
                </DesktopOnly>
            </div>
            <ConsultNotice />
            {!online && <div className="s1-banner warn">Sin conexión: los clientes se cargan y editan con señal.</div>}
            {error && <div className="s1-banner danger">No se pudieron leer los clientes ({error}).</div>}

            <div className="s1-search"><Search size={18} /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar por razón social o CUIT…" aria-label="Buscar cliente" /></div>

            {clients === null ? <div className="s1-skeleton-block" /> : list.length === 0 ? (
                <div className="s1-empty"><Users size={32} /><p>{clients.length ? 'Ningún cliente coincide con la búsqueda.' : 'Todavía no hay clientes. Empezá por la migración de abajo.'}</p></div>
            ) : (
                <div className="s1-table-wrap">
                    <table className="s1-table">
                        <thead><tr><th>Razón social</th><th>CUIT</th><th>Condición IVA</th><th className="num">Establecimientos</th><th aria-label="Abrir" /></tr></thead>
                        <tbody>
                            {list.map((c) => (
                                <tr key={c.id}>
                                    <td data-label="Razón social"><Link to={`/clientes/${c.id}`}><strong>{c.legalName}</strong></Link>{c.active === false && <span className="s1-chip neutral">Inactivo</span>}</td>
                                    <td data-label="CUIT" className="num">{formatCuit(c.cuit)}</td>
                                    <td data-label="Condición IVA">{TAX_CONDITIONS[c.taxCondition] || c.taxCondition}</td>
                                    <td data-label="Establecimientos" className="num">{countByClient[c.id] || 0}</td>
                                    <td><Link to={`/clientes/${c.id}`} className="s1-icon-btn" aria-label={`Abrir ${c.legalName}`}><ChevronRight size={18} /></Link></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {groups.length > 0 && (
                <section className="s1-card">
                    <header><Wand2 size={18} /><h3>Establecimientos sin cliente</h3><span className="s1-chip warn">{unassigned.length}</span></header>
                    <p className="s1-muted">
                        Agrupados por el campo "dueño" que tienen hoy. Para cada grupo, creá el cliente con su CUIT y razón social reales
                        (o asignalos a un cliente existente desde la ficha del cliente). Hasta entonces se muestran como "Sin cliente asignado".
                    </p>
                    <ul className="s1-migration">
                        {groups.map((g) => (
                            <li key={g.owner + g.tamboIds[0]}>
                                <div>
                                    <strong>{g.owner}</strong>
                                    <span>{g.tamboIds.map((id) => tambos.find((t) => t.id === id)?.name).filter(Boolean).join(', ')}</span>
                                </div>
                                <DesktopOnly>
                                    <button
                                        type="button" className="btn-secondary-jm btn-sm" disabled={!online}
                                        onClick={() => setForm({ initial: { legalName: g.owner === '(sin dueño)' ? '' : g.owner }, tambos: unassigned, preselected: g.tamboIds })}
                                    >
                                        Crear cliente
                                    </button>
                                </DesktopOnly>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {form && (
                <ClientForm
                    title={form.initial?.legalName ? `Nuevo cliente: ${form.initial.legalName}` : 'Nuevo cliente'}
                    initial={form.initial}
                    tambos={form.tambos}
                    preselected={form.preselected}
                    onCancel={() => setForm(null)}
                    onSubmit={submitNew}
                />
            )}
        </div>
    );
};

export default Clients;
