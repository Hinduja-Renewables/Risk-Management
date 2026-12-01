import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Plus, Edit2, Trash2, X, GitBranch, GripVertical } from 'lucide-react';
import SectionCard from '../../components/common/SectionCard';
import MultiSelect from '../../components/common/MultiSelect';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import clsx from 'clsx';

// This page manages PSP projects whatever the top-bar switcher currently shows.
const PSP_HEADERS = { 'X-Portfolio': 'psp' };

let keySeq = 0;
const newStage = (n, over = {}) => ({ key: `s${keySeq++}`, label: `Approver ${n}`, approvers: [], sla_hours: 24, tat_days: 1, ...over });
const emptyForm = () => ({ name: '', project_ids: [], stages: [newStage(1)] });

const displayName = (u) => `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username;

const AdminPspApprovalFlows = () => {
    const { canSystemApprove } = useAuth();
    const { pushToast } = useToast();
    const canManage = canSystemApprove();

    const [flows, setFlows] = useState([]);
    const [pspUsers, setPspUsers] = useState([]);
    const [pspProjects, setPspProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(null); // null = closed, {} = new, flow = edit
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [dragKey, setDragKey] = useState(null);

    const fetchData = useCallback(async () => {
        try {
            const [flowRes, profileRes, projectRes] = await Promise.all([
                axios.get('/api/psp-approval-flows/'),
                axios.get('/api/profiles/'),
                axios.get('/api/projects/', { headers: PSP_HEADERS }),
            ]);
            setFlows(flowRes.data);
            setPspUsers(profileRes.data
                .filter(p => (p.psp_access || p.user?.is_superuser)
                    && (p.role_details?.name || '').trim().toLowerCase() !== 'risk analyst')
                .map(p => p.user));
            setPspProjects(projectRes.data.filter(p => p.is_psp));
        } catch {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to load PSP approval flows.' });
        } finally {
            setLoading(false);
        }
    }, [pushToast]);

    useEffect(() => { fetchData(); }, [fetchData]);

    const userOptions = useMemo(() => pspUsers.map(u => ({ id: u.id, label: displayName(u) })), [pspUsers]);

    const projectFlow = useMemo(() => {
        const map = {};
        flows.forEach(f => (f.project_ids || []).forEach(id => { map[id] = f; }));
        return map;
    }, [flows]);

    const openEditor = (flow) => {
        setEditing(flow || {});
        setForm(flow ? {
            name: flow.name,
            project_ids: flow.project_ids || [],
            stages: flow.stages.map(s => newStage(s.order, {
                label: s.label, approvers: s.approvers, sla_hours: s.sla_hours, tat_days: s.tat_days,
            })),
        } : emptyForm());
    };

    const toggleProject = (id) => setForm(f => ({
        ...f,
        project_ids: f.project_ids.includes(id) ? f.project_ids.filter(x => x !== id) : [...f.project_ids, id],
    }));

    const patchStage = (key, patch) => setForm(f => ({ ...f, stages: f.stages.map(s => (s.key === key ? { ...s, ...patch } : s)) }));
    const addStage = () => setForm(f => ({ ...f, stages: [...f.stages, newStage(f.stages.length + 1)] }));
    const removeStage = (key) => setForm(f => ({ ...f, stages: f.stages.filter(s => s.key !== key) }));

    const dropOn = (targetKey) => {
        if (!dragKey || dragKey === targetKey) return;
        setForm(f => {
            const stages = [...f.stages];
            const from = stages.findIndex(s => s.key === dragKey);
            const to = stages.findIndex(s => s.key === targetKey);
            stages.splice(to, 0, stages.splice(from, 1)[0]);
            return { ...f, stages };
        });
        setDragKey(null);
    };

    const save = async (e) => {
        e.preventDefault();
        if (form.stages.length === 0) {
            pushToast({ type: 'error', title: 'Stage required', message: 'Add at least one approval stage.' });
            return;
        }
        const missing = form.stages.findIndex(s => s.approvers.length === 0);
        if (missing >= 0) {
            pushToast({ type: 'error', title: 'Approver required', message: `Stage ${missing + 1} needs at least one approver.` });
            return;
        }
        setSaving(true);
        try {
            const body = {
                name: form.name.trim(),
                project_ids: form.project_ids,
                stages: form.stages.map(s => ({
                    label: s.label.trim(),
                    approvers: s.approvers,
                    sla_hours: Number(s.sla_hours) || 0,
                    tat_days: Number(s.tat_days) || 0,
                })),
            };
            if (editing.id) await axios.put(`/api/psp-approval-flows/${editing.id}/`, body);
            else await axios.post('/api/psp-approval-flows/', body);
            pushToast({ type: 'success', title: 'Saved', message: 'Approval flow saved.' });
            setEditing(null);
            fetchData();
        } catch (err) {
            const data = err.response?.data;
            const first = (v) => (Array.isArray(v) ? v[0] : v);
            const msg = data?.detail || first(data?.name) || first(data?.stages) || first(data?.project_ids) || 'Failed to save approval flow.';
            pushToast({ type: 'error', title: 'Error', message: typeof msg === 'string' ? msg : JSON.stringify(msg) });
        } finally {
            setSaving(false);
        }
    };

    const remove = async (flow) => {
        if (!window.confirm(`Delete the flow "${flow.name}"? Its projects will go back to the standard approvers.`)) return;
        try {
            await axios.delete(`/api/psp-approval-flows/${flow.id}/`);
            pushToast({ type: 'success', title: 'Deleted', message: 'Approval flow removed.' });
            fetchData();
        } catch {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to delete approval flow.' });
        }
    };

    const labelCls = 'mb-1 block text-[11px] font-semibold text-slate-500';

    const modal = editing && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm">
            <div className="flex max-h-[92vh] w-full max-w-6xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{editing.id ? 'Edit approval flow' : 'New approval flow'}</h2>
                    <button type="button" onClick={() => setEditing(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><X size={20} /></button>
                </div>
                <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
                    <div className="flex-1 space-y-6 overflow-y-auto p-6">
                        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                            <div>
                                <label className="field-label">Flow name *</label>
                                <input className="field-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. PSP North region" />
                            </div>
                            <div>
                                <label className="field-label">Projects using this flow</label>
                                <div className="max-h-28 space-y-0.5 overflow-y-auto rounded-lg border border-slate-200 p-1.5 dark:border-slate-800">
                                    {pspProjects.length === 0 && <p className="p-1 text-xs italic text-slate-400">No PSP projects yet.</p>}
                                    {pspProjects.map(p => {
                                        const other = projectFlow[p.id] && projectFlow[p.id].id !== editing.id ? projectFlow[p.id] : null;
                                        return (
                                            <label key={p.id} className={clsx('flex items-center gap-2 rounded px-1.5 py-1', other ? 'opacity-50' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800')}>
                                                <input type="checkbox" className="h-4 w-4 rounded border-slate-300" disabled={!!other}
                                                    checked={form.project_ids.includes(p.id)} onChange={() => toggleProject(p.id)} />
                                                <span className="text-[12px] font-bold text-slate-900 dark:text-white">{p.name} <span className="font-mono font-normal text-slate-500">({p.code})</span></span>
                                                {other && <span className="ml-auto text-[10px] italic text-slate-400">in {other.name}</span>}
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        <section className="rounded-xl border border-slate-200 dark:border-slate-800">
                            <div className="border-b border-slate-200 px-4 py-3 text-[13px] font-bold text-slate-900 dark:border-slate-800 dark:text-white">
                                Approval Sequence &amp; Performance Controls
                            </div>
                            <div className="space-y-3 p-4">
                                {form.stages.map((stage, i) => (
                                    <div
                                        key={stage.key}
                                        onDragOver={e => e.preventDefault()}
                                        onDrop={() => dropOn(stage.key)}
                                        className={clsx('flex items-start gap-3 rounded-xl border bg-white p-3 dark:bg-slate-900',
                                            dragKey === stage.key ? 'border-blue-300 opacity-60' : 'border-slate-200 dark:border-slate-800')}
                                    >
                                        <span
                                            draggable
                                            onDragStart={() => setDragKey(stage.key)}
                                            onDragEnd={() => setDragKey(null)}
                                            className="mt-7 cursor-grab text-slate-300 hover:text-slate-500"
                                            title="Drag to reorder"
                                        >
                                            <GripVertical size={16} />
                                        </span>
                                        <div className="grid flex-1 grid-cols-1 gap-3 md:grid-cols-[2fr_2fr_7rem_7rem]">
                                            <div>
                                                <label className={labelCls}>Step Label</label>
                                                <input className="field-input" value={stage.label} onChange={e => patchStage(stage.key, { label: e.target.value })} />
                                                <span className="mt-1 flex items-center gap-1 text-[9px] font-bold uppercase text-slate-500">
                                                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />Sequence order {i + 1}
                                                </span>
                                            </div>
                                            <div>
                                                <label className={labelCls}>Assigned Approver(s)</label>
                                                <MultiSelect
                                                    options={userOptions}
                                                    selected={stage.approvers}
                                                    onChange={approvers => patchStage(stage.key, { approvers })}
                                                    placeholder="Select User(s)..."
                                                    emptyLabel="No users have PSP access yet"
                                                />
                                            </div>
                                            <div>
                                                <label className={labelCls}>SLA (Hrs)</label>
                                                <input type="number" min="0" className="field-input" value={stage.sla_hours} onChange={e => patchStage(stage.key, { sla_hours: e.target.value })} />
                                            </div>
                                            <div>
                                                <label className={labelCls}>TAT (Days)</label>
                                                <input type="number" min="0" className="field-input" value={stage.tat_days} onChange={e => patchStage(stage.key, { tat_days: e.target.value })} />
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removeStage(stage.key)}
                                            disabled={form.stages.length === 1}
                                            className="mt-6 rounded-lg p-2 text-rose-400 hover:bg-rose-50 disabled:opacity-30 dark:hover:bg-rose-500/10"
                                            aria-label={`Remove stage ${i + 1}`}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={addStage}
                                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-5 text-[13px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800"><Plus size={14} /></span>
                                    Add Approval Stage
                                </button>
                            </div>
                        </section>
                    </div>
                    <div className="flex justify-end gap-2.5 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
                        <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
                        <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Saving...' : 'Save flow'}</button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );

    return (
        <div className="flex-1 min-h-0 overflow-y-auto">
            <SectionCard
                title="PSP approval flows"
                rightNode={canManage && (
                    <button type="button" onClick={() => openEditor(null)} className="btn-primary flex items-center gap-2">
                        <Plus size={16} /> Add flow
                    </button>
                )}
            >
                {loading ? (
                    <p className="p-4 text-sm text-slate-400">Loading…</p>
                ) : flows.length === 0 ? (
                    <p className="p-4 text-sm italic text-slate-400">No flows yet. PSP projects currently use the standard approvers.</p>
                ) : (
                    <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-2">
                        {flows.map(flow => (
                            <div key={flow.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><GitBranch size={16} className="text-violet-500" />{flow.name}</div>
                                    {canManage && (
                                        <div className="flex gap-1">
                                            <button type="button" onClick={() => openEditor(flow)} className="rounded p-1.5 text-slate-400 hover:bg-slate-50 hover:text-blue-600 dark:hover:bg-slate-800" aria-label="Edit flow"><Edit2 size={14} /></button>
                                            <button type="button" onClick={() => remove(flow)} className="rounded p-1.5 text-slate-400 hover:bg-slate-50 hover:text-rose-600 dark:hover:bg-slate-800" aria-label="Delete flow"><Trash2 size={14} /></button>
                                        </div>
                                    )}
                                </div>
                                <ol className="mt-3 space-y-1.5">
                                    {flow.stages.map(st => (
                                        <li key={st.id} className="flex flex-wrap items-center gap-1.5 text-[12px]">
                                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-50 text-[10px] font-black text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{st.order}</span>
                                            <span className="font-bold text-slate-800 dark:text-slate-100">{st.label || `Stage ${st.order}`}</span>
                                            <span className="text-slate-500">— {st.approver_details.map(a => a.full_name).join(', ')}</span>
                                            <span className="text-[10px] text-slate-400">SLA {st.sla_hours}h · TAT {st.tat_days}d</span>
                                        </li>
                                    ))}
                                </ol>
                                <div className="mt-3 text-[12px] text-slate-500">
                                    <span className="font-bold text-slate-400">Projects: </span>
                                    {flow.project_ids.length
                                        ? flow.project_ids.map(id => pspProjects.find(p => p.id === id)?.code || `#${id}`).join(', ')
                                        : <span className="italic">none assigned</span>}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </SectionCard>
            {modal}
        </div>
    );
};

export default AdminPspApprovalFlows;
