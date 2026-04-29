import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Edit2, Trash2, X, ChevronRight, Save, Plus, AlertCircle, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import PageTitleBar from '../components/common/PageTitleBar';
import clsx from 'clsx';

const RiskHeatmap = ({ risks }) => {
    // Initialize 5x5 grid
    const grid = Array(5).fill(0).map(() => Array(5).fill(0));
    
    risks.forEach(r => {
        const l = Math.min(5, Math.max(1, Math.round(r.likelihood))) - 1;
        const i = Math.min(5, Math.max(1, Math.round(r.impact))) - 1;
        grid[l][i]++;
    });

    const getColor = (l, i) => {
        const score = (l + 1) * (i + 1);
        if (score >= 15) return 'bg-red-500 text-white';
        if (score >= 8) return 'bg-amber-500 text-slate-900';
        return 'bg-emerald-500 text-white';
    };

    return (
        <div className="flex flex-col items-center p-6">
            <div className="text-[10px] font-bold text-slate-400 mb-6 uppercase tracking-widest">Likelihood vs Impact Heatmap</div>
            <div className="grid grid-cols-6 gap-2 w-full max-w-md aspect-square text-[10px]">
                {/* Empty top-left */}
                <div className="flex items-center justify-center font-bold text-slate-400 border border-transparent">L \ I</div>
                {/* Impact Headers */}
                {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="flex items-center justify-center font-bold text-slate-500 border border-transparent">I-{i}</div>
                ))}
                {/* Rows for Likelihood (5 down to 1) */}
                {[5, 4, 3, 2, 1].map((l, lIdx) => (
                    <React.Fragment key={l}>
                        <div className="flex items-center justify-center font-bold text-slate-500">L-{l}</div>
                        {[1, 2, 3, 4, 5].map((i, iIdx) => {
                            const count = grid[l-1][i-1];
                            return (
                                <div 
                                    key={i} 
                                    className={clsx(
                                        "aspect-square flex flex-col items-center justify-center font-black rounded-sm transition-all shadow-sm border border-slate-100",
                                        count > 0 ? getColor(l-1, i-1) : 'bg-slate-50 text-slate-300 opacity-40'
                                    )}
                                >
                                    <span className="text-lg">{count}</span>
                                    <span className="text-[7px] opacity-80 mt-0.5">Score {l * i}</span>
                                </div>
                            );
                        })}
                    </React.Fragment>
                ))}
            </div>
            <div className="flex gap-4 mt-6 text-[9px] font-bold uppercase tracking-wider">
                <div className="flex items-center gap-1.5"><div className="w-3 h-3 bg-emerald-500 rounded-sm"></div> Low (1-7)</div>
                <div className="flex items-center gap-1.5"><div className="w-3 h-3 bg-amber-500 rounded-sm"></div> Medium (8-14)</div>
                <div className="flex items-center gap-1.5"><div className="w-3 h-3 bg-red-500 rounded-sm"></div> High (15-25)</div>
            </div>
        </div>
    );
};

const ProjectRiskSheet = () => {
    const { id } = useParams();
    const { canEditColumn, canEdit } = useAuth();
    const { pushToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [project, setProject] = useState(null);
    const [risks, setRisks] = useState([]);
    const [categories, setCategories] = useState([]);
    const [editingRisk, setEditingRisk] = useState(null);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [riskFormData, setRiskFormData] = useState({});
    const [saving, setSaving] = useState(false);
    const [riskView, setRiskView] = useState('table');

    const fetchData = async () => {
        setLoading(true);
        try {
            const [projRes, riskRes, catRes] = await Promise.all([
                axios.get(`/api/projects/${id}/`),
                axios.get(`/api/risks/?project=${id}`),
                axios.get('/api/risk-categories/')
            ]);
            setProject(projRes.data);
            setRisks(riskRes.data);
            setCategories(catRes.data);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch project data", err);
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [id]);

    const handleDeleteRisk = async (riskId) => {
        if (!window.confirm("Are you sure you want to delete this risk entry?")) return;
        try {
            await axios.delete(`/api/risks/${riskId}/`);
            pushToast({ type: 'success', title: 'Deleted', message: 'Risk entry removed.' });
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to delete risk.' });
        }
    };

    const handleAddRisk = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/api/risks/', { ...riskFormData, project: id });
            pushToast({ type: 'success', title: 'Success', message: 'Risk entry added.' });
            setIsAddModalOpen(false);
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to add risk entry.' });
        } finally {
            setSaving(false);
        }
    };

    const handleRiskSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.patch(`/api/risks/${editingRisk.id}/`, riskFormData);
            pushToast({ type: 'success', title: 'Success', message: 'Risk updated successfully.' });
            setEditingRisk(null);
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to update risk.' });
        } finally {
            setSaving(false);
        }
    };

    const openAddModal = () => {
        setRiskFormData({
            sub_risk: '',
            description: '',
            likelihood: 1,
            impact: 1,
            weightage: '1.0',
            trend: 'stable',
            justification: '',
            existing_control: '',
            mitigation_action: '',
            owner: ''
        });
        setIsAddModalOpen(true);
    };

    const openEditModal = (risk) => {
        setEditingRisk(risk);
        setRiskFormData({
            description: risk.description,
            likelihood: risk.likelihood,
            impact: risk.impact,
            weightage: risk.weightage,
            trend: risk.trend,
            justification: risk.justification,
            existing_control: risk.existing_control,
            mitigation_action: risk.mitigation_action,
            owner: risk.owner
        });
    };

    const getScoreBadge = (score) => {
        const s = Number(score);
        if (s >= 15) return "bg-red-100 text-red-700 border-red-200";
        if (s >= 8) return "bg-amber-100 text-amber-700 border-amber-200";
        return "bg-emerald-100 text-emerald-700 border-emerald-200";
    };

    const getTrendIcon = (trend) => {
        switch (trend) {
            case 'up': return <TrendingUp size={14} className="text-red-500" />;
            case 'down': return <TrendingDown size={14} className="text-emerald-500" />;
            default: return <Minus size={14} className="text-slate-400" />;
        }
    };

    if (loading) return <div className="p-8 space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-96" /></div>;
    if (!project) return <div className="p-8 text-center text-red-500">Project not found</div>;

    const getRisksByCategory = (catId) => {
        return risks.filter(r => r.sub_risk_details.category === catId);
    };

    return (
        <div className="space-y-6 animate-slide-in">
            <PageTitleBar 
                title={project.name}
                subtitle={`Project Risk Matrix • ${project.code} • ${project.stage}`}
                rightNode={
                    <button 
                        onClick={openAddModal}
                        className="btn-primary flex items-center gap-2"
                    >
                        <Plus size={18} /> Add Risk Entry
                    </button>
                }
            />

            {/* Project Stats Banner */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: 'Current Stage', value: project.stage, color: 'text-blue-600' },
                    { label: 'Technology', value: project.technology || 'N/A', color: 'text-slate-600' },
                    { label: 'Assessment Date', value: project.assessment_date || 'Pending', color: 'text-slate-600' },
                    { label: 'Next Review', value: project.next_review_date || 'TBD', color: 'text-slate-600' },
                ].map((stat, i) => (
                    <div key={i} className="bg-white p-4 rounded-md border border-slate-200 shadow-sm">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">{stat.label}</p>
                        <p className={clsx("text-sm font-bold truncate", stat.color)}>{stat.value}</p>
                    </div>
                ))}
            </div>

            <SectionCard className="border border-slate-200 shadow-sm rounded-md overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Risk Matrix Data</h3>
                        <p className="text-[10px] text-slate-500 mt-0.5">Detailed risk assessments and controls</p>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                        <button 
                            onClick={() => setRiskView('table')}
                            className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", riskView === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                        >
                            Table
                        </button>
                        <button 
                            onClick={() => setRiskView('viz')}
                            className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", riskView === 'viz' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                        >
                            Heatmap
                        </button>
                    </div>
                </div>

                {riskView === 'viz' ? (
                    <RiskHeatmap risks={risks} />
                ) : (
                    <div className="max-h-[500px] overflow-y-auto overflow-x-auto">
                        <table className="w-full text-[11px] border-collapse">
                            <thead>
                                <tr className="bg-slate-900 text-white text-[10px]">
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-left font-bold uppercase tracking-wider w-40 pl-4">Sub-Risk</th>
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-left font-bold uppercase tracking-wider">Risk Description</th>
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-center font-bold uppercase tracking-wider w-20">L × I</th>
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-center font-bold uppercase tracking-wider w-20">Score</th>
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-center font-bold uppercase tracking-wider w-16">Trend</th>
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-left font-bold uppercase tracking-wider">Mitigation Action</th>
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-left font-bold uppercase tracking-wider w-32">Owner</th>
                                    <th className="sticky top-0 bg-slate-900 z-10 p-2 py-1.5 text-center font-bold uppercase tracking-wider w-24 pr-4">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {categories.map(cat => {
                                    const catRisks = getRisksByCategory(cat.id);
                                    if (catRisks.length === 0) return null;

                                    return (
                                        <React.Fragment key={cat.id}>
                                            <tr className="bg-slate-50/80">
                                                <td colSpan={8} className="p-2 py-1 px-4 font-black text-[9px] uppercase tracking-[0.2em] text-slate-500 border-y border-slate-100">
                                                    {cat.name}
                                                </td>
                                            </tr>
                                            {catRisks.map((risk, idx) => (
                                                <tr key={risk.id} className={`hover:bg-blue-50/30 transition-colors group ${idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}`}>
                                                    <td className="py-1.5 px-4 font-bold text-slate-900 align-top pl-4">
                                                        {risk.sub_risk_details.name}
                                                    </td>
                                                    <td className="py-1.5 px-4 text-slate-600 leading-relaxed align-top">
                                                        {risk.description}
                                                        {risk.justification && (
                                                            <div className="mt-1 p-1.5 bg-slate-50 rounded-sm text-[10px] italic border-l-2 border-slate-200">
                                                                {risk.justification}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-1.5 px-4 text-center align-top">
                                                        <div className="inline-flex flex-col gap-1">
                                                            <span className="font-bold text-slate-900">{risk.likelihood} × {risk.impact}</span>
                                                            <span className="text-[9px] text-slate-400 font-bold uppercase">w: {risk.weightage}</span>
                                                        </div>
                                                    </td>
                                                    <td className="py-1.5 px-4 text-center align-top">
                                                        <span className={clsx(
                                                            "inline-block px-2 py-0.5 rounded-sm font-black text-xs border shadow-sm",
                                                            getScoreBadge(risk.risk_score)
                                                        )}>
                                                            {Number(risk.risk_score).toFixed(1)}
                                                        </span>
                                                    </td>
                                                    <td className="py-1.5 px-4 text-center align-top">
                                                        <div className="inline-flex h-6 w-6 items-center justify-center bg-slate-50 rounded-sm">
                                                            {getTrendIcon(risk.trend)}
                                                        </div>
                                                    </td>
                                                    <td className="py-1.5 px-4 align-top">
                                                        <p className="text-blue-700 font-bold leading-relaxed">{risk.mitigation_action}</p>
                                                        {risk.existing_control && (
                                                            <p className="mt-1 text-[10px] text-slate-400 font-medium">Control: {risk.existing_control}</p>
                                                        )}
                                                    </td>
                                                    <td className="py-1.5 px-4 align-top">
                                                        <div className="flex items-center gap-2">
                                                            <div className="h-6 w-6 rounded-sm bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-500 uppercase">
                                                                {risk.owner?.[0] || 'U'}
                                                            </div>
                                                            <span className="font-bold text-slate-700 truncate max-w-[80px]">{risk.owner}</span>
                                                        </div>
                                                    </td>
                                                    <td className="py-1.5 px-4 text-center align-top pr-4">
                                                        <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                            <button 
                                                                onClick={() => openEditModal(risk)}
                                                                className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition"
                                                            >
                                                                <Edit2 size={14} />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleDeleteRisk(risk.id)}
                                                                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm transition"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </SectionCard>

            {/* Modals remain structurally similar but with pretty UI updates */}
            {(editingRisk || isAddModalOpen) && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="w-full max-w-2xl bg-white rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300">
                        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">{editingRisk ? 'Update Risk Entry' : 'New Risk Entry'}</h2>
                                <p className="text-xs text-slate-500 mt-1">{editingRisk ? editingRisk.sub_risk_details.name : 'Select a taxonomy sub-risk to begin'}</p>
                            </div>
                            <button onClick={() => { setEditingRisk(null); setIsAddModalOpen(false); }} className="p-1.5 hover:bg-white rounded-sm transition shadow-sm"><X size={18} /></button>
                        </div>
                        <form onSubmit={editingRisk ? handleRiskSave : handleAddRisk} className="p-8 overflow-y-auto space-y-6">
                            {!editingRisk && (
                                <div>
                                    <label className="field-label">Select Sub-Risk</label>
                                    <select 
                                        className="field-input"
                                        required
                                        value={riskFormData.sub_risk}
                                        onChange={e => setRiskFormData({...riskFormData, sub_risk: e.target.value})}
                                    >
                                        <option value="">-- Choose from Taxonomy --</option>
                                        {categories.map(cat => (
                                            <optgroup key={cat.id} label={cat.name}>
                                                {cat.sub_risks?.map(sub => (
                                                    <option key={sub.id} value={sub.id}>{sub.name}</option>
                                                ))}
                                            </optgroup>
                                        ))}
                                    </select>
                                </div>
                            )}
                            
                            <div className="space-y-4">
                                <div>
                                    <label className="field-label">Risk Description</label>
                                    <textarea 
                                        className="field-input" 
                                        rows={3}
                                        value={riskFormData.description}
                                        onChange={e => setRiskFormData({...riskFormData, description: e.target.value})}
                                        placeholder="Detailed description of the risk event..."
                                    />
                                </div>

                                <div className="grid grid-cols-3 gap-6">
                                    <div>
                                        <label className="field-label">Likelihood (1-5)</label>
                                        <input 
                                            type="number" min="1" max="5"
                                            className="field-input text-center font-bold" 
                                            value={riskFormData.likelihood}
                                            onChange={e => setRiskFormData({...riskFormData, likelihood: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label">Impact (1-5)</label>
                                        <input 
                                            type="number" min="1" max="5"
                                            className="field-input text-center font-bold" 
                                            value={riskFormData.impact}
                                            onChange={e => setRiskFormData({...riskFormData, impact: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label">Weightage</label>
                                        <select 
                                            className="field-input font-bold"
                                            value={riskFormData.weightage}
                                            onChange={e => setRiskFormData({...riskFormData, weightage: e.target.value})}
                                        >
                                            <option value="0.75">0.75 (Low)</option>
                                            <option value="1.0">1.0 (Standard)</option>
                                            <option value="1.25">1.25 (High)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-6">
                                    <div>
                                        <label className="field-label">Trend</label>
                                        <select 
                                            className="field-input"
                                            value={riskFormData.trend}
                                            onChange={e => setRiskFormData({...riskFormData, trend: e.target.value})}
                                        >
                                            <option value="up">Worsening (↑)</option>
                                            <option value="stable">Stable (→)</option>
                                            <option value="down">Improving (↓)</option>
                                            <option value="new">New Entry</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="field-label">Owner / HOD</label>
                                        <input 
                                            className="field-input" 
                                            value={riskFormData.owner}
                                            onChange={e => setRiskFormData({...riskFormData, owner: e.target.value})}
                                            placeholder="Department Head"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label className="field-label">Mitigation Action</label>
                                        <textarea 
                                            className="field-input border-blue-200 focus:ring-blue-500/20" 
                                            rows={2}
                                            value={riskFormData.mitigation_action}
                                            onChange={e => setRiskFormData({...riskFormData, mitigation_action: e.target.value})}
                                            placeholder="What steps are being taken?"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => { setEditingRisk(null); setIsAddModalOpen(false); }} className="btn-secondary flex-1 py-3">Cancel</button>
                                <button type="submit" disabled={saving} className="btn-primary flex-1 py-3 shadow-blue-600/20 flex items-center justify-center gap-2">
                                    {saving ? <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : (editingRisk ? <Save size={18} /> : <Plus size={18} />)}
                                    {saving ? 'Processing...' : (editingRisk ? 'Update Entry' : 'Create Entry')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProjectRiskSheet;
