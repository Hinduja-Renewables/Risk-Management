import { useState, useEffect, useMemo } from 'react';
import { Settings, Save, AlertCircle, CheckCircle2, ChevronRight, Info, ShieldCheck } from 'lucide-react';
import { DIMENSIONS, QUESTIONNAIRE } from '../../constants/evaluationData';
import { fetchConfig, updateConfig } from '../../services/configService';
import { useToast } from '../../contexts/ToastContext';
import PageTitleBar from '../../components/common/PageTitleBar';
import SectionCard from '../../components/common/SectionCard';
import Modal from '../../components/common/Modal';
import clsx from 'clsx';

const WeightageManagementPage = () => {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('weights');
  
  // Weights State (Stored as 0.0-1.0, but edited as 0-100)
  const [weights, setWeights] = useState({});
  const [literature, setLiterature] = useState({});
  
  // Passcode Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Weight Editing Modal State
  const [isWeightModalOpen, setIsWeightModalOpen] = useState(false);
  const [tempWeights, setTempWeights] = useState({});

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const data = await fetchConfig('evaluation_data');
      if (data && data.value) {
        setWeights(data.value.weights);
        setLiterature(data.value.literature);
      } else {
        // Use defaults from evaluationData.js
        const defaultWeights = {};
        DIMENSIONS.forEach(dim => {
          dim.subDimensions.forEach(sub => {
            defaultWeights[sub.key] = sub.weight;
          });
        });
        setWeights(defaultWeights);
        setLiterature(QUESTIONNAIRE);
      }
    } catch (error) {
      addToast('Failed to load configuration', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Calculations
  const calculateTotal = (wMap) => {
    let grandTotal = 0;
    Object.values(wMap).forEach(w => {
      grandTotal += parseFloat(w || 0);
    });
    return Math.round(grandTotal * 100);
  };

  const calculations = useMemo(() => {
    return { grandTotal: calculateTotal(weights) };
  }, [weights]);

  const isValid = calculations.grandTotal === 100;

  const handleOpenWeightModal = () => {
    setTempWeights({ ...weights });
    setIsWeightModalOpen(true);
  };

  const handleTempWeightChange = (key, percentValue) => {
    const val = (parseFloat(percentValue) || 0) / 100;
    setTempWeights(prev => ({ ...prev, [key]: val }));
  };

  const applyWeights = () => {
    setWeights({ ...tempWeights });
    setIsWeightModalOpen(false);
  };

  const handleLiteratureChange = (subKey, type, index, value) => {
    setLiterature(prev => {
      const newLit = { ...prev };
      if (!newLit[subKey]) newLit[subKey] = { questions: [], scoring: [] };
      
      if (type === 'questions') {
        const newQuestions = [...newLit[subKey].questions];
        newQuestions[index] = value;
        newLit[subKey].questions = newQuestions;
      } else if (type === 'scoring') {
        const newScoring = [...newLit[subKey].scoring];
        newScoring[index] = { ...newScoring[index], description: value };
        newLit[subKey].scoring = newScoring;
      }
      
      return newLit;
    });
  };

  const onOpenSave = () => {
    if (!isValid) {
      addToast('Total weight must sum up to exactly 100%', 'error');
      return;
    }
    setPassword('');
    setPasswordError('');
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!password) {
      setPasswordError('Password is required');
      return;
    }

    setSaving(true);
    try {
      await updateConfig('evaluation_data', { weights, literature }, password);
      addToast('Configuration updated successfully', 'success');
      setIsModalOpen(false);
      loadConfig();
    } catch (error) {
      setPasswordError(error.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-6 animate-pulse p-6">
        <div className="h-10 bg-slate-200 rounded w-1/4"></div>
        <div className="h-64 bg-slate-200 rounded mt-4"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 h-full">
      <PageTitleBar 
        title="Weightages & Literature" 
        subtitle="Manage dynamic impact weights and questionnaire content"
        rightNode={
          <div className="flex items-center gap-6">
            {activeTab === 'weights' && (
              <button
                onClick={handleOpenWeightModal}
                className="btn-secondary flex items-center gap-2 px-4 py-2 text-sm font-bold"
              >
                <Settings size={18} className="text-blue-600" />
                Edit Weightages
              </button>
            )}

            {/* Validation Tooltip/Indicator */}
            <div className="flex flex-col items-end">
              <span className={clsx(
                "text-xs font-bold",
                isValid ? "text-emerald-600" : "text-rose-500"
              )}>
                Total weightage
              </span>
              <span className={clsx(
                "text-xl font-semibold tabular-nums transition-colors duration-300",
                isValid ? "text-enterprise-text" : "text-rose-600 animate-pulse"
              )}>
                {calculations.grandTotal}%
              </span>
            </div>

            <button
              onClick={onOpenSave}
              disabled={!isValid || saving}
              className={clsx(
                "btn-primary flex items-center gap-2 shadow-lg transition-all",
                !isValid && "opacity-50 grayscale cursor-not-allowed"
              )}
            >
              <Save size={18} />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        }
      />

      {!isValid && (
        <div className="mx-6 flex items-center gap-3 p-3 bg-rose-50 border border-rose-100 text-rose-800 rounded-lg animate-in slide-in-from-top-2">
          <AlertCircle size={18} className="shrink-0 text-rose-600" />
          <p className="text-sm font-medium">
            Error: The total weightage must equal exactly 100%. Current sum: <span className="font-bold underline">{calculations.grandTotal}%</span>.
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-enterprise-line px-6">
        <button
          onClick={() => setActiveTab('weights')}
          className={clsx(
            "px-6 py-3 text-sm font-bold transition-all border-b-2",
            activeTab === 'weights' 
              ? "border-blue-600 text-blue-600" 
              : "border-transparent text-slate-500 hover:text-slate-900"
          )}
        >
          Impact weights
        </button>
        <button
          onClick={() => setActiveTab('literature')}
          className={clsx(
            "px-6 py-3 text-sm font-bold transition-all border-b-2",
            activeTab === 'literature' 
              ? "border-blue-600 text-blue-600" 
              : "border-transparent text-slate-500 hover:text-slate-900"
          )}
        >
          Questionnaire literature
        </button>
      </div>

      <div className="px-6 pb-10 overflow-y-auto max-h-[calc(100vh-200px)]">
        {activeTab === 'weights' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {DIMENSIONS.map((dim) => (
              <SectionCard 
                key={dim.key} 
                title={dim.label}
              >
                <div className="space-y-4 pt-2">
                  {dim.subDimensions.map((sub) => (
                    <div key={sub.key} className="flex items-center justify-between gap-4 p-4 rounded-xl bg-white border border-enterprise-line shadow-sm">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-enterprise-text">{sub.label}</p>
                      </div>
                      <div className="shrink-0 flex items-center gap-3">
                        <div className="w-20 p-2 text-center text-sm font-bold border-2 border-slate-100 rounded-lg bg-slate-50 text-slate-900">
                          {Math.round((weights[sub.key] || 0) * 100)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {DIMENSIONS.map((dim) => (
              <div key={dim.key} className="space-y-4">
                <h3 className="text-lg font-bold text-enterprise-text flex items-center gap-2">
                  <ChevronRight size={18} className="text-blue-600" />
                  {dim.label}
                </h3>
                <div className="grid grid-cols-1 gap-6">
                  {dim.subDimensions.map((sub) => (
                    <SectionCard key={sub.key} title={sub.label}>
                      <div className="space-y-6">
                        {/* Questions */}
                        <div>
                          <div className="flex items-center gap-2 mb-3">
                            <Info size={14} className="text-blue-600" />
                            <span className="text-xs font-bold text-enterprise-muted">Questions to consider</span>
                          </div>
                          <div className="space-y-3">
                            {(literature[sub.key]?.questions || []).map((q, idx) => (
                              <div key={idx} className="flex gap-3">
                                <div className="h-2 w-2 rounded-full bg-blue-400 mt-4 shrink-0" />
                                <input
                                  value={q}
                                  onChange={(e) => handleLiteratureChange(sub.key, 'questions', idx, e.target.value)}
                                  className="w-full p-3 text-sm font-medium border border-enterprise-line rounded-xl focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all"
                                />
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Scoring */}
                        <div>
                          <div className="flex items-center gap-2 mb-3">
                            <CheckCircle2 size={14} className="text-emerald-600" />
                            <span className="text-xs font-bold text-enterprise-muted">Scoring rubric (1-5)</span>
                          </div>
                          <div className="space-y-3">
                            {(literature[sub.key]?.scoring || []).map((s, idx) => (
                              <div key={idx} className="flex gap-4 group">
                                <div className={clsx(
                                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold border-2 transition-all",
                                  s.score === 1 && "bg-rose-50 border-rose-100 text-rose-600",
                                  s.score === 2 && "bg-orange-50 border-orange-100 text-orange-600",
                                  s.score === 3 && "bg-amber-50 border-amber-100 text-amber-600",
                                  s.score === 4 && "bg-blue-50 border-blue-100 text-blue-600",
                                  s.score === 5 && "bg-emerald-50 border-emerald-100 text-emerald-600"
                                )}>
                                  {s.score}
                                </div>
                                <textarea
                                  value={s.description}
                                  onChange={(e) => handleLiteratureChange(sub.key, 'scoring', idx, e.target.value)}
                                  rows={2}
                                  className="flex-1 p-3 text-sm font-medium border border-enterprise-line rounded-xl focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all resize-none"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </SectionCard>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Weightages Modal */}
      <Modal
        isOpen={isWeightModalOpen}
        onClose={() => setIsWeightModalOpen(false)}
        title="Edit Impact Weightages"
      >
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          <div className="flex items-center justify-between p-4 bg-blue-50 border border-blue-100 rounded-xl">
            <div>
              <p className="text-sm font-bold text-blue-900">Total Weightage</p>
              <p className="text-xs text-blue-700">Must equal exactly 100%</p>
            </div>
            <div className={clsx(
              "text-2xl font-black",
              calculateTotal(tempWeights) === 100 ? "text-emerald-600" : "text-rose-600"
            )}>
              {calculateTotal(tempWeights)}%
            </div>
          </div>

          <div className="space-y-8">
            {DIMENSIONS.map((dim) => (
              <div key={dim.key} className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                  <div className="w-4 h-1 rounded-full" style={{ backgroundColor: dim.colorLight }} />
                  {dim.label}
                </h4>
                <div className="grid gap-3">
                  {dim.subDimensions.map((sub) => (
                    <div key={sub.key} className="flex items-center justify-between gap-4 p-3 rounded-lg border border-slate-100 bg-slate-50/50">
                      <span className="text-sm font-medium text-slate-700">{sub.label}</span>
                      <div className="relative shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={Math.round((tempWeights[sub.key] || 0) * 100)}
                          onChange={(e) => handleTempWeightChange(sub.key, e.target.value)}
                          className="w-20 p-2 text-right text-sm font-bold border-2 border-slate-200 rounded-lg focus:border-blue-500 outline-none pr-7"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 pointer-events-none">%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-3 pt-4 sticky bottom-0 bg-white border-t border-slate-100 pt-4">
            <button
              onClick={() => setIsWeightModalOpen(false)}
              className="btn-secondary flex-1 py-3"
            >
              Cancel
            </button>
            <button
              onClick={applyWeights}
              disabled={calculateTotal(tempWeights) !== 100}
              className="btn-primary flex-1 py-3 disabled:opacity-50"
            >
              Apply Weightages
            </button>
          </div>
        </div>
      </Modal>

      {/* Password Verification Modal */}
      <Modal 
        isOpen={isModalOpen} 
        onClose={() => !saving && setIsModalOpen(false)}
        title="Confirm Configuration Update"
      >
        <form onSubmit={handleSave} className="p-4 space-y-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="h-16 w-16 rounded-3xl bg-blue-50 flex items-center justify-center text-blue-600 shadow-inner">
              <ShieldCheck size={32} />
            </div>
            <div>
              <p className="text-base font-bold text-enterprise-text">Authenticate to apply changes</p>
              <p className="text-xs text-enterprise-muted mt-1 px-4 leading-relaxed">
                You are about to modify the core scoring weightages and literature. This action will affect all future evaluations.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-enterprise-muted ml-1">Current password</label>
            <input 
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className={clsx(
                "w-full p-4 text-sm border-2 rounded-xl transition-all outline-none",
                passwordError ? "border-rose-200 bg-rose-50 focus:border-rose-400" : "border-slate-100 bg-slate-50 focus:border-blue-500 focus:bg-white"
              )}
              autoFocus
            />
            {passwordError && (
              <p className="text-xs font-bold text-rose-500 ml-1 flex items-center gap-1">
                <AlertCircle size={10} /> {passwordError}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="submit"
              disabled={saving || !password}
              className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 rounded-xl shadow-lg hover:-translate-y-0.5 active:translate-y-0 transition-all"
            >
              {saving ? 'Verifying...' : 'Push configuration changes'}
            </button>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={saving}
              className="text-sm font-bold text-enterprise-muted hover:text-enterprise-text py-2 transition-colors"
            >
              Go back
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default WeightageManagementPage;
