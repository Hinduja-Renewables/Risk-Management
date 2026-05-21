import sys

filepath = 'frontend/src/pages/ProjectRiskSheet.jsx'
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

idx1 = content.find('                            <div className="space-y-4">\n                                {editingRisk ? (')
idx2 = content.find('                                {!(isDeptLevel && !editingRisk) && (')

if idx1 == -1 or idx2 == -1:
    print('Failed to find indices')
    sys.exit(1)

old_block = content[idx1:idx2]

new_block = '''                            <div className="space-y-4">
                                <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => setShowDetails(!showDetails)}
                                        className="w-full flex items-center justify-between p-3 bg-slate-50/50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                    >
                                        <div className="flex items-center gap-2 text-[12px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                            <span>Risk Taxonomy & Description</span>
                                            {!showDetails && (
                                                <span className="text-[10px] text-slate-400 font-medium normal-case">(Category, Sub-Risk, Description)</span>
                                            )}
                                        </div>
                                        {showDetails ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
                                    </button>
                                    
                                    {showDetails && (
                                        <div className="p-4 space-y-4 bg-white dark:bg-slate-900 animate-fade-in border-t border-slate-100 dark:border-slate-800">
                                            {editingRisk ? (
                                                <div className="space-y-4">
                                                    <div className="grid grid-cols-2 gap-6">
                                                        <div>
                                                            <label className="field-label">Risk Category</label>
                                                            <select
                                                                className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                required
                                                                value={riskFormData.category_id}
                                                                onChange={e => {
                                                                    const nextCategoryId = e.target.value;
                                                                    const nextCategory = categories.find((cat) => String(cat.id) === String(nextCategoryId));
                                                                    const nextSubRisk = nextCategory?.sub_risks?.[0];
                                                                    setRiskFormData({
                                                                        ...riskFormData,
                                                                        category_id: nextCategoryId,
                                                                        sub_risk: nextSubRisk ? String(nextSubRisk.id) : ''
                                                                    });
                                                                }}
                                                                disabled={!canEditRiskDetails}
                                                            >
                                                                <option value="">-- Choose Category --</option>
                                                                {categories.map(cat => (
                                                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <label className="field-label">Sub-Risk</label>
                                                            <select
                                                                className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                required
                                                                value={riskFormData.sub_risk}
                                                                onChange={e => setRiskFormData({...riskFormData, sub_risk: e.target.value})}
                                                                disabled={!canEditRiskDetails}
                                                            >
                                                                <option value="">-- Choose Sub-Risk --</option>
                                                                {editSubRisks.map(subRisk => (
                                                                    <option key={subRisk.id} value={subRisk.id}>{subRisk.name}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="field-label">Risk Description</label>
                                                        <textarea
                                                            className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                            rows={3}
                                                            value={riskFormData.description}
                                                            onChange={e => setRiskFormData({...riskFormData, description: e.target.value})}
                                                            placeholder="Detailed description of the risk event..."
                                                            disabled={!canEditRiskDetails}
                                                        />
                                                    </div>
                                                    {!canEditRiskDetails && (
                                                        <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">
                                                            Only users with approval permission can change the risk category, sub-risk, and description.
                                                        </p>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="space-y-4">
                                                    <div className="grid grid-cols-2 gap-6">
                                                        <div>
                                                            <label className="field-label">Category</label>
                                                            <select
                                                                className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                required
                                                                value={riskFormData.category_id}
                                                                onChange={e => setRiskFormData({...riskFormData, category_id: e.target.value})}
                                                                disabled={false}
                                                            >
                                                                <option value="">-- Choose Category --</option>
                                                                {categories.map(cat => (
                                                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <label className="field-label">Sub-Risk</label>
                                                            <input
                                                                type="text"
                                                                className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                required
                                                                placeholder="e.g. Regulatory Change"
                                                                value={riskFormData.sub_risk_name}
                                                                onChange={e => setRiskFormData({...riskFormData, sub_risk_name: e.target.value})}
                                                                disabled={false}
                                                            />
                                                        </div>
                                                        <div className="col-span-2">
                                                            <label className="field-label">Risk Description</label>
                                                            <textarea
                                                                className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                rows={3}
                                                                value={riskFormData.description}
                                                                onChange={e => setRiskFormData({...riskFormData, description: e.target.value})}
                                                                placeholder="Detailed description of the risk event..."
                                                                disabled={false}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {editingRisk ? (
                                    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                        <div>
                                            <label className="field-label">Owner / Department</label>
                                            <select
                                                className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                disabled={isDeptLevel && !editingRisk}
                                                value={riskFormData.owner || ''}
                                                onChange={e => setRiskFormData({...riskFormData, owner: e.target.value || null})}
                                            >
                                                <option value="">-- Select Department --</option>
                                                {departments.map(d => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="field-label">Cross Function Dependency</label>
                                            <select
                                                className="field-input"
                                                value=""
                                                onChange={e => {
                                                    const selected = e.target.value;
                                                    if (!selected) return;
                                                    const existing = (riskFormData.cross_function_departments || []).map(String);
                                                    if (existing.includes(selected)) return;
                                                    setRiskFormData({
                                                        ...riskFormData,
                                                        cross_function_departments: [...existing, selected]
                                                    });
                                                }}
                                            >
                                                <option value="">-- Select Department --</option>
                                                {departments.map(d => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {(riskFormData.cross_function_departments || []).map((deptId) => {
                                                    const dept = departments.find(d => String(d.id) === String(deptId));
                                                    return (
                                                        <button
                                                            key={deptId}
                                                            type="button"
                                                            onClick={() => setRiskFormData({
                                                                ...riskFormData,
                                                                cross_function_departments: (riskFormData.cross_function_departments || []).filter(id => String(id) !== String(deptId))
                                                            })}
                                                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                            title="Remove department"
                                                        >
                                                            {dept?.name || Dept #} <span className="text-slate-400">x</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                        <div>
                                            <label className="field-label">Owner / Department</label>
                                            <select
                                                className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                disabled={isDeptLevel && !editingRisk}
                                                value={riskFormData.owner || ''}
                                                onChange={e => setRiskFormData({...riskFormData, owner: e.target.value || null})}
                                            >
                                                <option value="">-- Select Department --</option>
                                                {departments.map(d => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="field-label">Cross Function Dependency</label>
                                            <select
                                                className="field-input"
                                                value=""
                                                onChange={e => {
                                                    const selected = e.target.value;
                                                    if (!selected) return;
                                                    const existing = (riskFormData.cross_function_departments || []).map(String);
                                                    if (existing.includes(selected)) return;
                                                    setRiskFormData({
                                                        ...riskFormData,
                                                        cross_function_departments: [...existing, selected]
                                                    });
                                                }}
                                            >
                                                <option value="">-- Select Department --</option>
                                                {departments.map(d => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {(riskFormData.cross_function_departments || []).map((deptId) => {
                                                    const dept = departments.find(d => String(d.id) === String(deptId));
                                                    return (
                                                        <button
                                                            key={deptId}
                                                            type="button"
                                                            onClick={() => setRiskFormData({
                                                                ...riskFormData,
                                                                cross_function_departments: (riskFormData.cross_function_departments || []).filter(id => String(id) !== String(deptId))
                                                            })}
                                                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                            title="Remove department"
                                                        >
                                                            {dept?.name || Dept #} <span className="text-slate-400">x</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}

'''

content = content.replace(old_block, new_block)

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)

print('Success')
