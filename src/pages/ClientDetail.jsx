import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Building2, Factory, Pencil, Plus, Unlink, Receipt } from 'lucide-react';
import { watchClient, updateClient, assignTambos, setClientActive } from '../services/clientsData';
import { useTambos } from '../hooks/useTambos';
import { DesktopOnly, ConsultNotice } from '../components/DesktopOnly';
import ClientForm from '../components/ClientForm';
import { TAX_CONDITIONS } from '../domain/clients';
import { formatCuit } from '../domain/cuit';
import { useOnline } from '../hooks/useOnline';

const TABS = [
    { id: 'datos', label: 'Datos fiscales', icon: Building2 },
    { id: 'establecimientos', label: 'Establecimientos', icon: Factory },
    { id: 'cuenta', label: 'Estado de cuenta', icon: Receipt },
];
const V = ({ children }) => <dd>{children || '—'}</dd>;

const ClientDetail = () => {
    const { id, tab = 'datos' } = useParams();
    const navigate = useNavigate();
    const [client, setClient] = useState(undefined);
    const [editing, setEditing] = useState(false);
    const [adding, setAdding] = useState('');
    const { tambos } = useTambos();
    const online = useOnline();

    useEffect(() => watchClient(id, setClient, () => setClient(null)), [id]);
    const mine = tambos.filter((t) => t.clientId === id);
    const others = tambos.filter((t) => t.clientId !== id);

    if (client === undefined) return <div className="s1-page"><div className="s1-skeleton-block" /></div>;
    if (client === null) return <div className="s1-page"><div className="s1-empty"><p>No encontramos este cliente.</p><Link to="/clientes" className="btn-secondary-jm btn-sm">Volver</Link></div></div>;

    const addTambo = async () => {
        const t = tambos.find((x) => x.id === adding);
        if (!t) return;
        if (t.clientId && !window.confirm(`"${t.name}" hoy es de ${t.clientName}. ¿Pasarlo a ${client.legalName}? El histórico queda con el cliente anterior.`)) return;
        await assignTambos(client, [t.id]);
        setAdding('');
    };

    return (
        <div className="s1-page animate-fade-in">
            <div className="s1-page-head">
                <div>
                    <p className="s1-crumb"><Link to="/clientes">Clientes</Link></p>
                    <h2>{client.legalName} {client.active === false && <span className="s1-chip neutral">Inactivo</span>}</h2>
                    <p className="s1-subtitle">CUIT {formatCuit(client.cuit)} · {TAX_CONDITIONS[client.taxCondition]}</p>
                </div>
                <DesktopOnly>
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={() => setEditing(true)} disabled={!online}><Pencil size={14} /> Editar</button>
                </DesktopOnly>
            </div>
            <ConsultNotice />
            <div className="s1-tabs" role="tablist">
                {TABS.map((t) => (
                    <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''}
                        onClick={() => navigate(`/clientes/${id}/${t.id}`, { replace: true })}>
                        <t.icon size={16} /><span>{t.label}</span>{t.id === 'establecimientos' && <span className="s1-chip">{mine.length}</span>}
                    </button>
                ))}
            </div>

            {tab === 'datos' && (
                <section className="s1-card">
                    <dl className="s1-dl">
                        <dt>Razón social</dt><V>{client.legalName}</V>
                        <dt>CUIT</dt><V>{formatCuit(client.cuit)}</V>
                        <dt>Condición de IVA</dt><V>{TAX_CONDITIONS[client.taxCondition]}</V>
                        <dt>Domicilio fiscal</dt><V>{client.fiscalAddress}</V>
                        <dt>Contacto</dt><V>{[client.contact?.name, client.contact?.phone, client.contact?.email].filter(Boolean).join(' · ')}</V>
                    </dl>
                    <DesktopOnly>
                        <button type="button" className="btn-secondary-jm btn-sm" onClick={() => setClientActive(id, client.active === false)} disabled={!online}>
                            {client.active === false ? 'Reactivar cliente' : 'Dar de baja (no se borra)'}
                        </button>
                    </DesktopOnly>
                </section>
            )}

            {tab === 'establecimientos' && (
                <div className="s1-stack">
                    {mine.length === 0 && <div className="s1-empty"><Factory size={28} /><p>Este cliente todavía no tiene establecimientos.</p></div>}
                    <div className="s1-tambo-cards">
                        {mine.map((t) => (
                            <div key={t.id} className="s1-tambo-card">
                                <Link to={`/tambos/${t.id}`}><strong>{t.name}</strong></Link>
                                <span>{t.locality || t.location || 'Sin localidad'}</span>
                                <DesktopOnly>
                                    <button type="button" className="s1-link-btn" disabled={!online}
                                        onClick={() => window.confirm(`¿Quitar "${t.name}" de ${client.legalName}?`) && assignTambos(null, [t.id])}>
                                        <Unlink size={14} /> Quitar
                                    </button>
                                </DesktopOnly>
                            </div>
                        ))}
                    </div>
                    <DesktopOnly>
                        <div className="s1-inline-tools">
                            <select value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Establecimiento para agregar">
                                <option value="">Agregar establecimiento…</option>
                                {others.map((t) => <option key={t.id} value={t.id}>{t.name}{t.clientName ? ` (hoy: ${t.clientName})` : ' (sin cliente)'}</option>)}
                            </select>
                            <button type="button" className="btn-primary-jm btn-sm" onClick={addTambo} disabled={!adding || !online}><Plus size={14} /> Agregar</button>
                        </div>
                    </DesktopOnly>
                </div>
            )}

            {tab === 'cuenta' && (
                <div className="s1-empty"><Receipt size={28} /><p>La cuenta corriente del cliente (saldo y desglose por establecimiento) llega en el próximo sprint.</p></div>
            )}

            {editing && (
                <ClientForm
                    title="Editar cliente" initial={client}
                    onCancel={() => setEditing(false)}
                    onSubmit={async (value) => { await updateClient(id, value, mine); setEditing(false); }}
                />
            )}
        </div>
    );
};

export default ClientDetail;
