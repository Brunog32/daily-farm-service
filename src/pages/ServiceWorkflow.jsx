import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, CheckCircle2, Check, Box, Zap, Snowflake, Utensils, Droplets, Gauge, ShieldAlert, Activity, Layers, ClipboardCheck, AlertTriangle, X, Minus, Flag } from 'lucide-react';
import { collection, query, where, getDocs, getDoc, doc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useDraftService } from '../hooks/useDraftService';
import { useServices } from '../hooks/useServices';
import { useChecklists } from '../hooks/useChecklists';
import Checklist from '../components/Checklist';
import MaterialsChecklist from '../components/MaterialsChecklist';
import { exportServiceToExcel } from '../utils/exporter';
import ServiceClosing from '../components/ServiceClosing';
import { emptyClosing, validateClosing, laborHours } from '../domain/serviceClosing';
import { watchComponents, watchPendings, persistServicePendings } from '../services/tambosData';
import { componentsToSpecs } from '../domain/components';
import { deletePhoto } from '../services/photos';
import { getCachedUser } from '../services/session';

const STAGE_KEYS = {
    'PRE_SERVICE': 'preService',
    'FIELD_SERVICE': 'execution'
};

const ServiceWorkflow = () => {
    const { serviceId } = useParams();
    const navigate = useNavigate();
    const { getDraftById, updateStageData, updateServiceDraft, deleteDraft, loading: draftsLoading } = useDraftService('service');
    const { addService } = useServices('service');
    const { checklists, loading: loadingChecklists } = useChecklists();

    const [draft, setDraft] = useState(null);
    const [tamboSpecs, setTamboSpecs] = useState(null);
    const [activeGroup, setActiveGroup] = useState('PRE_SERVICE');
    const [activeChecklistId, setActiveChecklistId] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [toast, setToast] = useState({ show: false, message: '', type: 'error' });
    // M9: cierre del service + datos del tambo (repuestos para el (i) de M5, pendientes abiertos, distancia)
    const [closingErrors, setClosingErrors] = useState({});
    const [tamboParts, setTamboParts] = useState([]);
    const [tamboPendings, setTamboPendings] = useState([]);
    const [tamboDoc, setTamboDoc] = useState(null);
    const closingTimer = useRef(null);
    const pendingClosing = useRef(null);
    const currentUser = getCachedUser();

    const showToast = (message, type = 'error') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'error' }), 3000);
    };

    useEffect(() => {
        if (draftsLoading) return;
        const loadedDraft = getDraftById(serviceId);
        if (loadedDraft) {
            setDraft(loadedDraft);
            // Cargar specs del tambo si tiene plantilla cargada
            if (loadedDraft.tamboId) {
                getDocs(query(collection(db, 'tambo_templates'), where('tamboId', '==', loadedDraft.tamboId)))
                    .then(snap => {
                        if (!snap.empty) {
                            const templateData = snap.docs[0].data();
                            if (templateData.specs) {
                                const flat = {};
                                Object.values(templateData.specs).forEach(sheetData => {
                                    if (Array.isArray(sheetData)) {
                                        sheetData.forEach(({ label, value }) => { flat[label] = value; });
                                    } else {
                                        Object.assign(flat, sheetData);
                                    }
                                });
                                setTamboSpecs(flat);
                            }
                        }
                    })
                    .catch(err => console.error('[specs] error al cargar template:', err));
            }
        } else {
            showToast('No se encontró el borrador del service.', 'error');
            navigate('/services-hub');
        }
    }, [serviceId, draftsLoading]);

    const tamboId = draft?.tamboId;
    // Valores de la planilla + lo editado en la app sobre cada componente (gana lo editado).
    const effectiveSpecs = useMemo(() => componentsToSpecs(tamboParts, tamboSpecs), [tamboParts, tamboSpecs]);
    useEffect(() => {
        if (!tamboId) return undefined;
        getDoc(doc(db, 'tambos', tamboId)).then((s) => setTamboDoc(s.exists() ? s.data() : null)).catch(() => {});
        const u1 = watchComponents(tamboId, setTamboParts);
        const u2 = watchPendings(tamboId, (all) => setTamboPendings(all.filter((p) => p.status === 'open')));
        return () => { u1(); u2(); };
    }, [tamboId]);

    // Guarda el cierre en el borrador con un pequeño debounce (se escribe mientras se tipea).
    const flushClosing = () => {
        if (closingTimer.current) clearTimeout(closingTimer.current);
        closingTimer.current = null;
        if (pendingClosing.current) {
            updateServiceDraft(serviceId, { closing: pendingClosing.current });
            pendingClosing.current = null;
        }
    };
    useEffect(() => () => flushClosing(), []); // eslint-disable-line react-hooks/exhaustive-deps

    const updateClosing = (patch) => {
        setDraft((prev) => {
            const closing = { ...emptyClosing(), ...(prev.closing || {}), ...patch };
            pendingClosing.current = closing;
            return { ...prev, closing };
        });
        if (closingTimer.current) clearTimeout(closingTimer.current);
        closingTimer.current = setTimeout(flushClosing, 800);
        if (Object.keys(closingErrors).length) {
            setClosingErrors((prev) => {
                const next = { ...prev };
                Object.keys(patch).forEach((k) => delete next[k]);
                return next;
            });
        }
    };

    useEffect(() => {
        if (!loadingChecklists && checklists.length > 0) {
            const groupChecklists = checklists.filter(c => c.group === activeGroup);
            if (groupChecklists.length > 0) {
                setActiveChecklistId(groupChecklists[0].id);
            } else {
                setActiveChecklistId('');
            }
        }
    }, [loadingChecklists, checklists, activeGroup]);

    const handleBulkStatusChange = (sectionId, updates) => {
        const stageKey = STAGE_KEYS[activeGroup];

        updateStageData(serviceId, stageKey, {
            sections: {
                ...(draft[stageKey].data.sections || {}),
                [sectionId]: {
                    ...((draft[stageKey].data.sections && draft[stageKey].data.sections[sectionId]) || {}),
                    ...updates
                }
            }
        }, 'IN_PROGRESS', draft);

        setDraft(prev => ({
            ...prev,
            [stageKey]: {
                ...prev[stageKey],
                status: 'IN_PROGRESS',
                data: {
                    ...prev[stageKey].data,
                    sections: {
                        ...(prev[stageKey].data.sections || {}),
                        [sectionId]: {
                            ...((prev[stageKey].data.sections && prev[stageKey].data.sections[sectionId]) || {}),
                            ...updates
                        }
                    }
                }
            }
        }));
    };

    const handleStatusChange = (sectionId, itemIndex, status) => {
        handleBulkStatusChange(sectionId, { [itemIndex]: status });
    };


    const handleFinish = async () => {
        const closingState = { ...emptyClosing(), ...(draft.closing || {}) };
        const check = validateClosing(closingState);
        if (!check.ok) {
            setClosingErrors(check.errors);
            setActiveGroup('CLOSING');
            showToast('Completá el cierre: movilidad, horas y personas.', 'error');
            return;
        }
        flushClosing();
        setIsSaving(true);

        try {
            // Unify the responses
            const allSections = {
                ...(draft.preService?.data?.sections || {}),
                ...(draft.execution?.data?.sections || {})
            };

            const serviceRecord = {
                tamboId: draft.tamboId,
                tamboName: draft.tamboName,
                operator: draft.operator,
                date: new Date(draft.createdAt).toLocaleDateString('es-AR'),
                startTime: new Date(draft.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
                endTime: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
                sections: allSections,
                status: 'completado',
                draftId: draft.id,
                closing: {
                    trips: closingState.trips,
                    hours: closingState.hours,
                    peopleCount: closingState.peopleCount,
                    laborHours: laborHours(closingState),
                    distanceKmUsed: typeof tamboDoc?.distanceKm === 'number' ? tamboDoc.distanceKm : null,
                    pendings: (closingState.pendings || []).map((p) => ({ ...p, text: String(p.text).trim() })),
                    resolvedPendingIds: closingState.resolvedPendingIds || [],
                    photos: closingState.photos || [],
                    notes: String(closingState.notes || '').trim(),
                },
                ...(tamboDoc?.clientId ? { clientId: tamboDoc.clientId } : {}),
            };

            const userStorage = localStorage.getItem('df_user');
            const currentUser = userStorage ? JSON.parse(userStorage) : null;
            const resolvedName = (currentUser && currentUser.username === draft.operator)
                ? `${currentUser.name} ${currentUser.lastName}`
                : draft.operator;

            // 1. Guardar en BD (online o en IndexedDB para luego sincronizar)
            // Mismo id que el borrador: las fotos ya están en photos/services/{id} y un reintento no duplica.
            const savePromise = addService(serviceRecord, draft.id);
            persistServicePendings(draft.tamboId, draft.id, serviceRecord.closing)
                .catch((err) => console.warn('Pendientes del tambo: se sincronizan después', err));
            if (navigator.onLine) {
                try {
                    // Esperar máximo 5 segundos al servidor, si no responde, asumir guardado local y avanzar
                    await Promise.race([
                        savePromise,
                        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
                    ]);
                } catch (err) {
                    console.warn('Conexión lenta o error de red, guardado localmente (sincronizará después):', err);
                }
            } else {
                // Offline: no esperamos a que termine el promise (Firebase la resolverá al reconectar)
                // Simulamos un pequeño delay visual para el usuario
                await new Promise(resolve => setTimeout(resolve, 600));
            }

            // 2. Borrar de borrador local. Se espera para confirmar.
            await deleteDraft(draft.id);

            showToast(navigator.onLine ? 'Service guardado con éxito. Generando reporte...' : 'Service guardado en modo offline. Generando reporte...', 'success');

            // 3. Navegar inmediatamente antes de que el celular intercepte las descargas
            navigate('/services');

            // 4. Dejar el proceso de exportar para el final, de forma asíncrona y separada, 
            // ya que algunos celulares bloquean el sistema al descargar
            setTimeout(() => {
                exportServiceToExcel(serviceRecord, checklists, resolvedName, effectiveSpecs).catch(err => {
                    console.log("Exportar archivo en background cancelado o con error:", err);
                });
            }, 1000);

        } catch (error) {
            console.error('Error al finalizar:', error);
            showToast('Error al guardar en el servidor. El borrador local está seguro.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const getSectionIcon = (title, group) => {
        const t = title.toLowerCase();
        if (t.includes('frio')) return <Snowflake size={16} />;
        if (t.includes('comederos')) return <Utensils size={16} />;
        if (t.includes('ordeñe')) return <Gauge size={16} strokeWidth={2.5} />;
        if (t.includes('plomeria') || t.includes('agua')) return <Droplets size={16} />;
        if (t.includes('electrico')) return <Zap size={16} />;
        if (t.includes('materiales')) return <Box size={16} />;
        if (t.includes('preparacion') || group === 'PRE_SERVICE') return <ShieldAlert size={16} />;
        return <ClipboardCheck size={16} />;
    };

    if (loadingChecklists || !draft) return (
        <div className="flex flex-col items-center justify-center py-60 gap-4">
            <div className="w-10 h-10 border-2 border-slate-100 border-t-[#5558fa] rounded-full animate-spin" />
            <p className="text-[10px] font-bold text-slate-300 uppercase tracking-widest text-center">Cargando Borrador...</p>
        </div>
    );

    const groupChecklists = checklists.filter(c => c.group === activeGroup);
    const activeSection = groupChecklists.find(c => c.id === activeChecklistId);

    const isSubsectionItem = (item) => {
        if (typeof item === 'object' && item !== null && item.subsection === true) return true;
        if (typeof item === 'string') return item.trim().endsWith(':');
        return false;
    };

    const getProgress = (section) => {
        const stageKey = STAGE_KEYS[section.group];
        const stageData = draft[stageKey]?.data?.sections || {};
        const responses = stageData[section.id] || {};

        let requiredCount = 0;
        let validResponsesCount = 0;
        section.items.forEach((item, idx) => {
            const isSub = isSubsectionItem(item);

            let isCountable = false;
            if (!isSub) {
                isCountable = true;
            } else {
                const next = section.items[idx + 1];
                const isNextSub = !next || isSubsectionItem(next);
                if (isNextSub) isCountable = true;
            }

            if (isCountable) {
                requiredCount++;
                const val = responses[idx];
                if (val !== undefined && val !== null && val !== '') {
                    validResponsesCount++;
                }
            }
        });

        return {
            itemsCount: requiredCount,
            responses: validResponsesCount,
            isCompleted: requiredCount > 0 && validResponsesCount >= requiredCount
        };
    };

    return (
        <div className="service-execution-refined animate-fade-in max-w-[1000px] mx-auto pb-20">

            {/* HEADER COMPACTO CON BOTONES A LA DERECHA */}
            <div className="execution-top-bar">
                <div className="top-info">
                    <div className="execution-badge">
                        <Activity size={12} color="#5558fa" />
                        <span>Ejecutando en Nube (Offline Soportado)</span>
                    </div>
                    <h2>{draft.tamboName}</h2>
                </div>

                <div className="execution-actions">
                    <button className="btn-secondary-jm btn-sm" onClick={() => navigate('/services-hub')}>
                        Guardar y Salir
                    </button>
                    <button className="btn-primary-jm btn-sm" onClick={handleFinish} disabled={isSaving}>
                        <CheckCircle2 size={14} />
                        <span>{isSaving ? 'Guardando...' : 'Finalizar Service'}</span>
                    </button>
                </div>
            </div>

            {/* TABS PRINCIPALES */}
            <div className="main-tabs-container">
                {[
                    { id: 'PRE_SERVICE', label: '1. Pre-Service', icon: <ShieldAlert size={16} /> },
                    { id: 'FIELD_SERVICE', label: '2. Ejecución', icon: <Layers size={16} /> },
                    { id: 'CLOSING', label: '3. Cierre', icon: <Flag size={16} /> }
                ].map(tab => (

                    <button
                        key={tab.id}
                        className={`group-tab-btn ${activeGroup === tab.id ? 'active' : ''}`}
                        onClick={() => setActiveGroup(tab.id)}
                    >
                        {tab.icon}
                        <span>{tab.label}</span>
                    </button>
                ))}
            </div>

            {activeGroup !== 'CLOSING' && tamboPendings.length > 0 && (
                <button type="button" className="s1-banner warn s1-banner-btn" onClick={() => setActiveGroup('CLOSING')}>
                    <AlertTriangle size={16} />
                    <span>Este tambo tiene {tamboPendings.length} {tamboPendings.length === 1 ? 'pendiente abierto' : 'pendientes abiertos'} del service anterior. Revisalos en Cierre.</span>
                </button>
            )}

            {activeGroup === 'CLOSING' ? (
                <ServiceClosing
                    serviceId={draft.id}
                    closing={{ ...emptyClosing(), ...(draft.closing || {}) }}
                    onChange={updateClosing}
                    errors={closingErrors}
                    tamboPendings={tamboPendings}
                    user={currentUser?.username || draft.operator}
                    isAdmin={currentUser?.role === 'admin'}
                    onDeletePhoto={(photo) => deletePhoto(photo).catch((e) => console.warn('No se pudo borrar la foto', e))}
                />
            ) : (
            <div className="execution-layout">

                {/* LISTA DE CHECKLISTS LATERAL (SUB-TABS) */}
                <div className="sidebar-checklists">
                    <h3>Checklists Activos</h3>
                    {groupChecklists.map(section => {
                        const { isCompleted, responses, itemsCount } = getProgress(section);
                        const isActive = activeChecklistId === section.id;
                        return (
                            <button
                                key={section.id}
                                className={`sub-tab-btn ${isActive ? 'active' : ''}`}
                                onClick={() => setActiveChecklistId(section.id)}
                            >
                                <div className="sub-tab-header">
                                    <div className="sub-tab-title">
                                        <div className="icon-wrapper">
                                            {getSectionIcon(section.title, section.group)}
                                        </div>
                                        <span>{section.title}</span>
                                    </div>
                                    {isCompleted && <CheckCircle2 size={14} className="icon-check" />}
                                </div>
                                <div className="sub-tab-progress">
                                    <span>{responses}/{itemsCount} COMPLETADO</span>
                                    <div className="progress-bar-bg">
                                        <div className={`progress-bar-fill ${isCompleted ? 'completed' : ''}`} style={{ width: `${(responses / itemsCount) * 100}%` }} />
                                    </div>
                                </div>
                            </button>
                        );
                    })}

                    {groupChecklists.length === 0 && (
                        <div className="empty-sidebar">
                            <span>No hay listas aquí</span>
                        </div>
                    )}
                </div>

                {/* CONTENIDO DEL CHECKLIST ACTIVO */}
                <div className="active-checklist-content">
                    {activeSection ? (
                        <div key={activeSection.id} className="checklist-render-card animate-fade-in">
                            <div className="checklist-render-header">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                    <div className="icon-badge-centered" style={{ background: '#f8f9fa', color: '#5558fa' }}>
                                        {getSectionIcon(activeSection.title, activeSection.group)}
                                    </div>
                                    <div>
                                        <h3>{activeSection.title}</h3>
                                        {activeSection.title !== 'Materiales en Service' && (
                                            <p>
                                                {activeSection.items.reduce((acc, item, idx) => {
                                                    const isSub = isSubsectionItem(item);
                                                    if (!isSub) return acc + 1;
                                                    const next = activeSection.items[idx + 1];
                                                    const isNextSub = !next || isSubsectionItem(next);
                                                    if (isNextSub) return acc + 1;
                                                    return acc;
                                                }, 0)} puntos de verificación
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px', flexWrap: 'nowrap' }}>
                                    {/* GLOBAL SELECT ALL */}
                                    {activeSection.title !== 'Materiales en Service' && (() => {
                                        const responses = draft[STAGE_KEYS[activeGroup]]?.data?.sections[activeSection.id] || {};

                                        const countableIndices = [];
                                        activeSection.items.forEach((item, idx) => {
                                            const isSub = isSubsectionItem(item);
                                            if (!isSub) {
                                                countableIndices.push(idx);
                                            } else {
                                                const next = activeSection.items[idx + 1];
                                                const isNextSub = !next || isSubsectionItem(next);
                                                if (isNextSub) countableIndices.push(idx);
                                            }
                                        });

                                        const allOk = countableIndices.length > 0 && countableIndices.every(idx => responses[idx] === 'ok');
                                        const allFail = countableIndices.length > 0 && countableIndices.every(idx => responses[idx] === 'fail');
                                        const allNa = countableIndices.length > 0 && countableIndices.every(idx => responses[idx] === 'na');

                                        const handleGlobalSelect = (status) => {
                                            const updates = {};
                                            countableIndices.forEach(idx => updates[idx] = status);
                                            handleBulkStatusChange(activeSection.id, updates);
                                        };

                                        return (
                                            <div className="status-button-group-v2 !bg-white" style={{ display: 'flex', flexDirection: 'row', padding: '2px', transform: 'scale(0.9)', margin: '-4px 0', flexShrink: 0 }}>
                                                <button
                                                    className={`status-btn-compact ok ${allOk ? 'active' : 'opacity-70 hover:opacity-100'}`}
                                                    onClick={() => handleGlobalSelect('ok')}
                                                    title="Marcar toda la lista OK"
                                                    style={{ width: '32px', height: '32px' }}
                                                >
                                                    <CheckCircle2 size={16} strokeWidth={3} />
                                                </button>
                                                <button
                                                    className={`status-btn-compact fail ${allFail ? 'active' : 'opacity-70 hover:opacity-100'}`}
                                                    onClick={() => handleGlobalSelect('fail')}
                                                    title="Marcar toda la lista FALLA"
                                                    style={{ width: '32px', height: '32px' }}
                                                >
                                                    <X size={16} strokeWidth={3} />
                                                </button>
                                                <button
                                                    className={`status-btn-compact na ${allNa ? 'active' : 'opacity-70 hover:opacity-100'}`}
                                                    onClick={() => handleGlobalSelect('na')}
                                                    title="Marcar toda la lista N/A"
                                                    style={{ width: '32px', height: '32px' }}
                                                >
                                                    <Minus size={16} strokeWidth={3} />
                                                </button>
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>

                            <div className="minimal-checklists-wrapper">
                                {activeSection.title === 'Materiales en Service' ? (
                                    <MaterialsChecklist
                                        title={activeSection.title}
                                        items={activeSection.items}
                                        values={draft[STAGE_KEYS[activeGroup]]?.data?.sections[activeSection.id] || {}}
                                        onChange={(key, val) => handleBulkStatusChange(activeSection.id, { [key]: val })}
                                        tamboSpecs={effectiveSpecs}
                                        tamboParts={tamboParts}
                                    />
                                ) : (
                                    <Checklist
                                        title={activeSection.title}
                                        items={activeSection.items}
                                        values={draft[STAGE_KEYS[activeGroup]]?.data?.sections[activeSection.id] || {}}
                                        onChange={(key, val) => handleBulkStatusChange(activeSection.id, { [key]: val })}
                                        tamboSpecs={effectiveSpecs}
                                        tamboParts={tamboParts}
                                    />
                                )}

                                {activeSection.id === 'materiales' && (() => {
                                    const sectionData = draft[STAGE_KEYS[activeGroup]]?.data?.sections[activeSection.id] || {};
                                    const extras = sectionData['_extras'] || [];
                                    const updateExtras = (updated) => handleBulkStatusChange(activeSection.id, { '_extras': updated });
                                    return (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                                            {extras.map((extra, i) => (
                                                <div key={i} className="material-row-refined animate-fade-in extra-item-green">
                                                    <div className="material-info-part">
                                                        <div className="icon-badge-centered" style={{ background: '#dcfce7', flexShrink: 0 }}>
                                                            <Box size={20} className="text-emerald-400" />
                                                        </div>
                                                        <input
                                                            type="text"
                                                            className="extra-item-text-input"
                                                            placeholder="Ítem imprevisto..."
                                                            value={extra.text || ''}
                                                            onChange={(e) => {
                                                                const updated = extras.map((ex, j) => j === i ? { ...ex, text: e.target.value } : ex);
                                                                updateExtras(updated);
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="extra-item-right">
                                                        <div className="qty-control-refined">
                                                            <div className="qty-display-box">
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    placeholder="0"
                                                                    className="qty-input"
                                                                    value={extra.qty || ''}
                                                                    onChange={(e) => {
                                                                        const val = parseInt(e.target.value, 10);
                                                                        const updated = extras.map((ex, j) => j === i ? { ...ex, qty: isNaN(val) ? 0 : Math.max(0, val) } : ex);
                                                                        updateExtras(updated);
                                                                    }}
                                                                />
                                                                <span className="qty-unit">UNS</span>
                                                            </div>
                                                        </div>
                                                        <button className="extra-delete-btn" onClick={() => updateExtras(extras.filter((_, j) => j !== i))} title="Eliminar">
                                                            <X size={14} strokeWidth={3} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                            <button className="extra-add-btn" onClick={() => updateExtras([...extras, { text: '', qty: 0 }])}>
                                                + Agregar ítem
                                            </button>
                                        </div>
                                    );
                                })()}

                                {activeSection.id === 'service_tambo' && (() => {
                                    const sectionData = draft[STAGE_KEYS[activeGroup]]?.data?.sections[activeSection.id] || {};
                                    const extras = sectionData['_extras'] || [];
                                    const updateExtras = (updated) => handleBulkStatusChange(activeSection.id, { '_extras': updated });
                                    return (
                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            {extras.map((extra, i) => (
                                                <div key={i} className="checklist-item-row animate-fade-in extra-item-green">
                                                    <div className="row-content-inner">
                                                        <div className="row-number-pill" style={{ color: '#10b981' }}>+</div>
                                                        <input
                                                            type="text"
                                                            className="extra-item-text-input"
                                                            placeholder="Ítem imprevisto..."
                                                            value={extra.text || ''}
                                                            onChange={(e) => {
                                                                const updated = extras.map((ex, j) => j === i ? { ...ex, text: e.target.value } : ex);
                                                                updateExtras(updated);
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="extra-item-right">
                                                        <div className="status-button-group-v2">
                                                            <button
                                                                className={`status-btn-compact ok ${extra.status === 'ok' ? 'active' : ''}`}
                                                                onClick={() => updateExtras(extras.map((ex, j) => j === i ? { ...ex, status: 'ok' } : ex))}
                                                                title="OK"
                                                            ><Check size={18} strokeWidth={3} /></button>
                                                            <button
                                                                className={`status-btn-compact fail ${extra.status === 'fail' ? 'active' : ''}`}
                                                                onClick={() => updateExtras(extras.map((ex, j) => j === i ? { ...ex, status: 'fail' } : ex))}
                                                                title="FALLA"
                                                            ><X size={18} strokeWidth={3} /></button>
                                                            <button
                                                                className={`status-btn-compact na ${extra.status === 'na' ? 'active' : ''}`}
                                                                onClick={() => updateExtras(extras.map((ex, j) => j === i ? { ...ex, status: 'na' } : ex))}
                                                                title="N/A"
                                                            ><Minus size={18} strokeWidth={3} /></button>
                                                        </div>
                                                        <button className="extra-delete-btn" onClick={() => updateExtras(extras.filter((_, j) => j !== i))} title="Eliminar">
                                                            <X size={14} strokeWidth={3} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                            <button className="extra-add-btn" style={{ margin: '2px 0 0 0' }} onClick={() => updateExtras([...extras, { text: '', status: null }])}>
                                                + Agregar ítem
                                            </button>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    ) : (
                        <div className="empty-checklist-state">
                            Selecciona una lista a la izquierda para comenzar
                        </div>
                    )}
                </div>
            </div>
            )}

            {/* TOAST SYSTEM */}
            {toast.show && createPortal(
                <div className={`toast-portal-v9 ${toast.type}`}>
                    <div className="toast-content-v9">
                        {toast.type === 'success' ? (
                            <div className="toast-icon-v9 success"><CheckCircle2 size={18} strokeWidth={3} /></div>
                        ) : (
                            <div className="toast-icon-v9 error">!</div>
                        )}
                        <span className="toast-message-v9">{toast.message}</span>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                .service-execution-refined { max-width: 1000px; margin: 0 auto; padding-bottom: 80px; }

                .extra-item-green { background: #f0fdf4 !important; border-color: #bbf7d0 !important; }
                .extra-item-green:hover { background: #dcfce7 !important; }
                .extra-item-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
                .extra-item-text-input { flex: 1; min-width: 0; background: transparent; border: none; outline: none; font-size: 0.95rem; font-weight: 700; color: #334155; padding: 0 8px; }
                .extra-item-text-input::placeholder { color: #86efac; font-weight: 500; }
                .extra-add-btn { display: block; width: 100%; padding: 10px; background: #f0fdf4; border: 1.5px dashed #86efac; border-radius: 12px; font-size: 11px; font-weight: 900; color: #10b981; text-transform: uppercase; letter-spacing: 1px; cursor: pointer; transition: all 0.2s; margin-top: 4px; }
                .extra-add-btn:hover { background: #dcfce7; border-color: #10b981; }
                .extra-delete-btn { width: 28px; height: 28px; border-radius: 8px; border: none; background: #fee2e2; color: #ef4444; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.2s; flex-shrink: 0; }
                .extra-delete-btn:hover { background: #ef4444; color: #fff; }
                @media (max-width: 1024px) {
                    .extra-item-right { width: 100%; justify-content: space-between; }
                    .extra-item-right .qty-control-refined { flex: 1; }
                    .extra-item-right .status-button-group-v2 { flex: 1; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; }
                    .extra-item-right .status-btn-compact { width: 100%; height: 44px; }
                }
                
                /* Top Bar */
                .execution-top-bar { display: flex; justify-content: space-between; align-items: center; width: 100%; border-bottom: 1.5px solid #f2f2f2; padding-bottom: 16px; margin-bottom: 24px; }
                .top-info h2 { font-size: 1.25rem; font-weight: 900; color: #111; margin: 0; }
                .execution-badge { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
                .execution-badge span { font-size: 9px; font-weight: 900; color: #94a3b8; text-transform: uppercase; letter-spacing: 2px; }
                .execution-actions { display: flex; align-items: center; gap: 12px; }
                .btn-sm { padding: 8px 16px !important; height: 36px !important; font-size: 11px !important; border-radius: 8px !important; }

                /* Main Tabs */
                .main-tabs-container { display: flex; gap: 8px; background: #f8f9fa; padding: 6px; border-radius: 16px; margin-bottom: 24px; width: fit-content; }
                .group-tab-btn { display: flex; align-items: center; gap: 8px; padding: 10px 20px; border-radius: 12px; font-size: 14px; font-weight: 800; border: none; outline: none; background: transparent; color: #64748b; cursor: pointer; transition: all 0.2s; }
                .group-tab-btn:hover { color: #111; }
                .group-tab-btn.active { background: #fff; color: #5558fa; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }

                /* Layout */
                .execution-layout { display: flex; gap: 24px; align-items: flex-start; }
                
                /* Sidebar */
                .sidebar-checklists { width: 260px; flex-shrink: 0; display: flex; flex-direction: column; gap: 8px; }
                .sidebar-checklists h3 { font-size: 10px; font-weight: 900; text-transform: uppercase; color: #94a3b8; letter-spacing: 2px; margin: 0 0 8px 8px; }
                .sub-tab-btn { display: flex; flex-direction: column; text-align: left; padding: 14px; border-radius: 16px; border: 1.5px solid transparent; background: transparent; outline: none; cursor: pointer; transition: all 0.2s; }
                .sub-tab-btn:hover { background: #f8f9fa; }
                .sub-tab-btn.active { background: #fff; border-color: rgba(85, 88, 250, 0.2); box-shadow: 0 4px 12px rgba(0,0,0,0.02); }
                
                .sub-tab-header { display: flex; justify-content: space-between; align-items: center; width: 100%; margin-bottom: 8px; }
                .sub-tab-title { display: flex; align-items: center; gap: 8px; }
                .sub-tab-title span { font-size: 14px; font-weight: 800; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; }
                .sub-tab-btn.active .sub-tab-title span { color: #5558fa; }
                .icon-wrapper { color: #64748b; }
                .sub-tab-btn.active .icon-wrapper { color: #5558fa; }
                .icon-check { color: #10b981; }

                .sub-tab-progress { display: flex; justify-content: space-between; align-items: center; width: 100%; }
                .sub-tab-progress span { font-size: 10px; font-weight: 800; color: #94a3b8; }
                .progress-bar-bg { width: 64px; height: 4px; background: #f1f5f9; border-radius: 4px; overflow: hidden; }
                .progress-bar-fill { height: 100%; background: #5558fa; transition: width 0.3s; }
                .progress-bar-fill.completed { background: #10b981; }

                .empty-sidebar { padding: 16px; text-align: center; border: 1.5px dashed #e2e8f0; border-radius: 16px; }
                .empty-sidebar span { font-size: 11px; font-weight: 600; color: #94a3b8; }

                /* Content Area */
                .active-checklist-content { flex: 1; min-width: 0; }
                .checklist-render-card { background: #fff; border: 1.5px solid #f6f6f6; border-radius: 24px; padding: 24px; box-shadow: 0 4px 12px rgba(0,0,0,0.02); }
                .checklist-render-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #f8f9fa; padding-bottom: 16px; margin-bottom: 24px; }
                .checklist-render-header h3 { font-size: 1.15rem; font-weight: 900; color: #1e293b; margin: 0; }
                .checklist-render-header p { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #bbb; letter-spacing: 1.5px; margin: 4px 0 0 0; }
                
                .empty-checklist-state { height: 160px; border: 1.5px dashed #e2e8f0; border-radius: 24px; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600; color: #94a3b8; background: #f8f9fa; }

                /* Overrides */
                .minimal-checklists-wrapper .checklist-container, .minimal-checklists-wrapper .materials-container { padding: 0; background: transparent; border: none; box-shadow: none; }
                .minimal-checklists-wrapper .checklist-row, .minimal-checklists-wrapper .material-row-refined { padding: 10px 16px; margin-bottom: 8px; border-radius: 12px; border: 1.5px solid #f6f6f6; }
                .minimal-checklists-wrapper .item-subtitle-tag { display: none !important; }

                /* Modal Styles */
                

                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }

                @keyframes slideUpFade { from { opacity: 0; transform: translateY(20px) scale(0.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
                .animate-slide-up { animation: slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

                @keyframes fadeScaleIn {
                    from { opacity: 0; transform: scale(0.98) translateY(4px); }
                    to { opacity: 1; transform: scale(1) translateY(0); }
                }
                .animate-fade-in { animation: fadeScaleIn 0.3s cubic-bezier(0.165, 0.84, 0.44, 1) forwards; }
                
                @media (max-width: 1024px) {
                    .service-execution-refined { padding: 0 4px; }
                    .execution-top-bar { flex-direction: column; align-items: stretch; gap: 16px; margin-bottom: 24px; padding-bottom: 20px; text-align: center; }
                    .execution-badge { justify-content: center; }
                    .top-info h2 { font-size: 1.4rem; }
                    .execution-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
                    .btn-sm { height: 44px !important; width: 100%; border-radius: 12px !important; font-size: 12px !important; }
                    
                    .main-tabs-container { width: 100%; display: grid; grid-template-columns: 1fr 1fr 1fr; }
                    .group-tab-btn { gap: 4px !important; }
                    .group-tab-btn { padding: 12px 10px; font-size: 12px; justify-content: center; }
                    
                    .execution-layout { flex-direction: column; }
                    .sidebar-checklists { 
                        width: 100%; 
                        flex-direction: row; 
                        overflow-x: auto; 
                        padding: 4px 0 16px 0; 
                        margin-bottom: 8px;
                        gap: 12px;
                        -webkit-overflow-scrolling: touch;
                        scrollbar-width: none;
                    }
                    .sidebar-checklists::-webkit-scrollbar { display: none; }
                    .sidebar-checklists h3 { display: none; }
                    
                    .sub-tab-btn { 
                        min-width: 150px; 
                        max-width: 200px;
                        padding: 10px 12px; 
                        background: #f8f9fa;
                        border: 1.5px solid #f1f5f9;
                        height: 100%;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                    }
                    .sub-tab-btn.active { border-color: #5558fa33; }
                    .sub-tab-title { align-items: center; gap: 6px; margin-bottom: 8px; }
                    .sub-tab-title span { 
                        font-size: 12px; 
                        font-weight: 900;
                        max-width: none; 
                        white-space: normal; 
                        overflow: visible; 
                        text-overflow: clip;
                        line-height: 1.2;
                        text-align: left;
                    }
                    .sub-tab-title .icon-wrapper { width: 25px; }
                    .sub-tab-title .icon-wrapper svg { width: 14px; height: 14px; }
                    .sub-tab-progress { margin-top: auto; padding-top: 6px; border-top: 1px solid rgba(0,0,0,0.03); }
                    .sub-tab-progress span { font-size: 9px; font-weight: 900; }
                    .progress-bar-bg { width: 44px; }
                    
                    .active-checklist-content { width: 100%; margin-top: 8px; }
                    .checklist-render-card { padding: 16px; border-radius: 20px; }
                    .checklist-render-header h3 { font-size: 1.1rem; }
                    
                    .modal-card-reborn { padding: 32px 24px; border-radius: 28px; width: 95%; }
                    .modal-title-v9 { font-size: 20px; }
                    .btn-entendido-v9 { width: 100%; padding: 14px 0; }
                }

                /* TOAST REFINED STYLES */
                .toast-portal-v9 {
                    position: fixed;
                    bottom: 40px;
                    left: 50%;
                    transform: translateX(-50%);
                    z-index: 99999;
                    animation: slideUpFadeToast 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                .toast-content-v9 {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px 24px;
                    border-radius: 50px;
                    color: white;
                    box-shadow: 0 10px 40px -10px rgba(0,0,0,0.4);
                    border: 1px solid rgba(255,255,255,0.1);
                    min-width: 280px;
                    justify-content: center;
                }
                .toast-portal-v9.success .toast-content-v9 { background: #10b981; }
                .toast-portal-v9.error .toast-content-v9 { background: #1e293b; }
                .toast-icon-v9 { width: 22px; height: 22px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
                .toast-icon-v9.error { background: #ef4444; font-size: 12px; font-weight: 900; }
                .toast-icon-v9.success { color: white; }
                .toast-message-v9 { font-size: 14px; font-weight: 700; letter-spacing: 0.2px; }

                @keyframes slideUpFadeToast {
                    0% { opacity: 0; transform: translate(-50%, 24px) scale(0.9); }
                    100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
                }
            `}</style>
        </div>
    );
};

export default ServiceWorkflow;
