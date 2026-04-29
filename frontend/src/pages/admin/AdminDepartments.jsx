import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../../components/common/SectionCard';
import { Building2, Plus, Edit2, Trash2, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';

const AdminDepartments = () => {
    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingDept, setEditingDept] = useState(null);
    const [formData, setFormData] = useState({ name: '', description: '' });
    const { pushToast } = useToast();

    useEffect(() => {
        fetchDepartments();
    }, []);

    const fetchDepartments = async () => {
        try {
            const res = await axios.get('/api/departments/');
            setDepartments(res.data);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch departments", err);
            setLoading(false);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            if (editingDept) {
                await axios.patch(`/api/departments/${editingDept.id}/`, formData);
                pushToast({ type: 'success', title: 'Updated', message: 'Department details refreshed.' });
            } else {
                await axios.post('/api/departments/', formData);
                pushToast({ type: 'success', title: 'Created', message: 'New department added.' });
            }
            setIsModalOpen(false);
            fetchDepartments();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to save department.' });
        }
    };

    return (
        <div className="space-y-6 animate-slide-in">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-bold text-slate-900">Departments</h3>
                <button 
                    onClick={() => {
                        setEditingDept(null);
                        setFormData({ name: '', description: '' });
                        setIsModalOpen(true);
                    }}
                    className="btn-primary flex items-center gap-2"
                >
                    <Plus size={18} /> Add Department
                </button>
            </div>

            <div className="max-h-[400px] overflow-y-auto overflow-x-auto border border-slate-200 rounded-md bg-white shadow-sm">
                <table className="w-full text-left text-xs border-separate border-spacing-0">
                    <thead>
                        <tr className="bg-slate-50 text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                            <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 pl-5 w-1/3">Department Name</th>
                            <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 w-1/2">Description</th>
                            <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 text-right pr-5">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {departments.map((dept, idx) => (
                            <tr key={dept.id} className={`hover:bg-slate-50/80 transition-colors group ${idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}`}>
                                <td className="py-1.5 px-3 pl-5 font-bold text-slate-900">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1.5 bg-blue-50 text-blue-600 rounded-md">
                                            <Building2 size={14} />
                                        </div>
                                        {dept.name}
                                    </div>
                                </td>
                                <td className="py-1.5 px-3 text-slate-500 font-medium">
                                    {dept.description || 'Enterprise Operational Unit'}
                                </td>
                                <td className="py-1.5 px-3 text-right pr-5">
                                    <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button 
                                            onClick={() => {
                                                setEditingDept(dept);
                                                setFormData({ name: dept.name, description: dept.description });
                                                setIsModalOpen(true);
                                            }}
                                            className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition"
                                        >
                                            <Edit2 size={14} />
                                        </button>
                                        <button className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm transition">
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
                    <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
                        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">{editingDept ? 'Refine Department' : 'New Department'}</h2>
                                <p className="text-xs text-slate-500 mt-1">Configure departmental mapping and descriptions</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-white rounded-xl transition shadow-sm"><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSave} className="p-8 space-y-6">
                            <div className="space-y-4">
                                <div>
                                    <label className="field-label">Department Name</label>
                                    <input 
                                        className="field-input" 
                                        value={formData.name}
                                        onChange={e => setFormData({...formData, name: e.target.value})}
                                        required
                                        placeholder="e.g. Asset Management"
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Brief Description</label>
                                    <textarea 
                                        className="field-input" 
                                        rows={3}
                                        value={formData.description}
                                        onChange={e => setFormData({...formData, description: e.target.value})}
                                        placeholder="Define the primary focus of this unit..."
                                    />
                                </div>
                            </div>
                            <div className="flex gap-3 pt-4">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-3">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 py-3 shadow-blue-600/20">Save Department</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminDepartments;
