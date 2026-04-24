import { useCallback, useMemo, useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import PageTitleBar from '../../components/common/PageTitleBar';
import SectionCard from '../../components/common/SectionCard';
import {
  DIMENSIONS,
  DEPARTMENTS,
  GRADE_OPTIONS,
  QUESTIONNAIRE,
  calcWeightedScore,
  calcDimensionScore,
  calcDimensionMax,
  calcTotalScore,
  suggestGrade,
  suggestDesignation,
  calcGradeDelta,
} from '../../constants/evaluationData';
import { createEvaluation, fetchEvaluation, updateEvaluation } from '../../services/evaluationService';
import { fetchConfig } from '../../services/configService';
import { useToast } from '../../contexts/ToastContext';
import { ROUTES } from '../../constants/routes';
import { Info, ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import Skeleton from '../../components/common/Skeleton';

// ─── Slider Component ───────────────────────────────────────────────────────

const ScoreSlider = ({ value, onChange, dimensionColor }) => {
  const marks = [1, 2, 3, 4, 5];
  const pct = ((value - 1) / 4) * 100;

  return (
    <div className="relative pt-1 pb-4">
      <div className="relative h-2 rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className="absolute h-2 rounded-full transition-all duration-200"
          style={{ width: `${pct}%`, backgroundColor: dimensionColor }}
        />
        <input
          type="range"
          min="1"
          max="5"
          step="1"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 z-10 h-2 w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:shadow-md"
          style={{
            '--tw-slider-color': dimensionColor,
          }}
          aria-label="Score slider"
        />
        <style>{`
          input[type=range]::-webkit-slider-thumb { background: ${dimensionColor}; }
          input[type=range]::-moz-range-thumb { background: ${dimensionColor}; border-color: white; }
        `}</style>
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-enterprise-muted">
        {marks.map((m) => (
          <span key={m} className={`${m === value ? 'font-bold text-enterprise-text' : ''}`}>{m}</span>
        ))}
      </div>
    </div>
  );
};

// ─── Questionnaire Popover ──────────────────────────────────────────────────

const QuestionnairePanel = ({ subKey, isOpen, toggle, customLiterature }) => {
  const q = (customLiterature && customLiterature[subKey]) || QUESTIONNAIRE[subKey];
  if (!q) return null;

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
      >
        <Info size={12} />
        {isOpen ? 'Hide Guide' : 'Evaluation Guide'}
      </button>
      {isOpen && (
        <div className="mt-2 rounded-lg border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-800 dark:bg-blue-950/20">
          {q.questions?.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-1">Questions to Consider</p>
              <ul className="space-y-0.5">
                {q.questions.map((question, i) => (
                  <li key={i} className="text-[11px] text-slate-600 dark:text-slate-300 flex gap-1.5">
                    <span className="text-blue-400 shrink-0">•</span>
                    {question}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {q.evidence?.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-1">Evidence to Collect</p>
              <div className="flex flex-wrap gap-1">
                {q.evidence.map((e, i) => (
                  <span key={i} className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">{e}</span>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-1">Scoring Rubric</p>
            <div className="space-y-1">
              {q.scoring?.map((s) => (
                <div key={s.score} className="flex gap-2 text-[11px]">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-200 text-[10px] font-bold text-blue-800 dark:bg-blue-800 dark:text-blue-200">{s.score}</span>
                  <span className="text-slate-600 dark:text-slate-300">{s.description}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Sub-Dimension Row ──────────────────────────────────────────────────────

const SubDimensionRow = ({ sub, score, onChange, dimensionColor, customWeights, customLiterature }) => {
  const [guideOpen, setGuideOpen] = useState(false);
  const weight = (customWeights && customWeights[sub.key] !== undefined) ? customWeights[sub.key] : sub.weight;
  const weighted = calcWeightedScore(score, weight);
  const maxWeighted = weight * 100;

  return (
    <div className="rounded-lg border border-enterprise-line bg-slate-50/50 p-3 dark:bg-slate-800/30">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-semibold text-enterprise-text">{sub.label}</p>
          <p className="text-[10px] text-enterprise-muted">Weight: {(weight * 100).toFixed(0)}%</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[14px] font-bold" style={{ color: dimensionColor }}>{score}</p>
          <p className="text-[10px] text-enterprise-muted">{weighted.toFixed(1)} / {maxWeighted.toFixed(0)}</p>
        </div>
      </div>
      <ScoreSlider value={score} onChange={onChange} dimensionColor={dimensionColor} />
      <QuestionnairePanel 
        subKey={sub.key} 
        isOpen={guideOpen} 
        toggle={() => setGuideOpen(!guideOpen)} 
        customLiterature={customLiterature}
      />
    </div>
  );
};

// ─── Live Score Panel ───────────────────────────────────────────────────────

const LiveScorePanel = ({ scores, currentGrade, customWeights }) => {
  const total = calcTotalScore(scores, customWeights);
  const suggested = suggestGrade(total);
  const suggestedDesig = suggestDesignation(suggested);
  const delta = currentGrade ? calcGradeDelta(currentGrade, suggested) : null;

  return (
    <div className="panel sticky top-2">
      <div className="p-4 border-b border-enterprise-line bg-gradient-to-br from-slate-50 to-white dark:from-slate-800 dark:to-slate-900">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-enterprise-muted mb-1">Total Score</p>
        <p className="text-[36px] font-bold tracking-tight text-enterprise-text leading-none">{total.toFixed(1)}</p>
        <div className="mt-1 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div
            className="h-2 rounded-full transition-all duration-300"
            style={{
              width: `${Math.min(total, 100)}%`,
              background: `linear-gradient(90deg, #3b82f6, ${total > 70 ? '#10b981' : total > 50 ? '#f59e0b' : '#ef4444'})`,
            }}
          />
        </div>
        <p className="text-[10px] text-enterprise-muted mt-1">Min: 20 • Max: 100</p>
      </div>

      {/* Dimension Subtotals */}
      <div className="p-3 space-y-3">
        {DIMENSIONS.map((dim) => {
          const dimScore = calcDimensionScore(dim.key, scores, customWeights);
          const dimMax = calcDimensionMax(dim.key, customWeights);
          const pct = dimMax > 0 ? (dimScore / dimMax) * 100 : 0;

          return (
            <div key={dim.key}>
              <div className="flex items-center justify-between mb-1">
                <p className="text-[11px] font-semibold text-enterprise-text">{dim.label}</p>
                <p className="text-[11px] font-bold" style={{ color: dim.colorLight }}>{dimScore.toFixed(1)} / {dimMax}</p>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-1.5 rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: dim.colorLight }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Suggested Grade */}
      <div className="p-3 border-t border-enterprise-line">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold text-enterprise-muted">Suggested Grade</p>
          <span className="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-[13px] font-bold text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
            {suggested || '—'}
          </span>
        </div>
        {delta !== null && delta !== 0 && (
          <div className="mt-2 flex items-center justify-between">
            <p className="text-[11px] text-enterprise-muted">Delta</p>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${delta > 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'}`}>
              {delta > 0 ? `↑ ${delta}` : `↓ ${Math.abs(delta)}`}
            </span>
          </div>
        )}
        {suggestedDesig && (
          <div className="mt-2 flex items-center justify-between border-t border-enterprise-line/50 pt-2">
            <p className="text-[11px] font-semibold text-enterprise-muted">Suggested Designation</p>
            <span className="text-[11px] font-bold text-enterprise-text text-right max-w-[150px]">
              {suggestedDesig}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Start Evaluation Page ──────────────────────────────────────────────────

const StartEvaluationPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [metadata, setMetadata] = useState({
    employeeName: '',
    employeeId: '',
    roleName: '',
    department: '',
    designation: '',
    currentGrade: '',
  });

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [customConfig, setCustomConfig] = useState(null);

  useEffect(() => {
    setLoading(true);
    const promises = [fetchConfig('evaluation_data')];
    if (id) {
      promises.push(fetchEvaluation(id));
    }

    Promise.all(promises).then(([configData, evalData]) => {
      if (configData && configData.value) setCustomConfig(configData.value);
      if (evalData) {
        setMetadata({
          employeeName: evalData.employeeName || '',
          employeeId: evalData.employeeId || '',
          roleName: evalData.role || '',
          department: evalData.department || '',
          designation: evalData.designation || '',
          currentGrade: evalData.currentGrade || '',
        });
        if (evalData.scores) {
          setScores(evalData.scores);
        }
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [id]);

  const [scores, setScores] = useState(() => {
    const init = {};
    for (const dim of DIMENSIONS) {
      for (const sub of dim.subDimensions) {
        init[sub.key] = 1;
      }
    }
    return init;
  });

  const [expandedDims, setExpandedDims] = useState(() => {
    const init = {};
    DIMENSIONS.forEach((d) => { init[d.key] = true; });
    return init;
  });

  const handleMetaChange = (field, value) => {
    setMetadata((prev) => ({ ...prev, [field]: value }));
  };

  const handleScoreChange = useCallback((key, value) => {
    setScores((prev) => ({ ...prev, [key]: value }));
  }, []);

  const toggleDimension = (key) => {
    setExpandedDims((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isDimensionComplete = (dim) => {
    return dim.subDimensions.every((sub) => scores[sub.key] > 0);
  };

  const isFormValid = useMemo(() => {
    return (
      metadata.employeeName.trim() !== '' &&
      metadata.roleName.trim() !== '' &&
      metadata.department !== '' &&
      metadata.currentGrade !== ''
    );
  }, [metadata]);

  const handleSubmit = async () => {
    if (!isFormValid) {
      pushToast({ type: 'error', title: 'Form Incomplete', message: 'Please fill in all required fields.' });
      return;
    }

    setSaving(true);
    try {
      const customWeights = customConfig?.weights;
      const totalScore = calcTotalScore(scores, customWeights);
      const suggested = suggestGrade(totalScore);
      const suggestedDesig = suggestDesignation(suggested);
      const delta = calcGradeDelta(metadata.currentGrade, suggested);

      const payload = {
        ...metadata,
        role: metadata.roleName,
        totalScore,
        suggestedGrade: suggested,
        suggestedDesignation: suggestedDesig,
        delta,
        isEqual: delta === 0,
        scores,
      };

      if (id) {
        await updateEvaluation(id, payload);
        pushToast({ type: 'success', title: 'Updated!', message: 'Evaluation updated successfully.' });
      } else {
        await createEvaluation(payload);
        pushToast({ type: 'success', title: 'Saved!', message: 'Evaluation saved successfully.' });
        
        // Clear form only on creation
        setMetadata({
          employeeName: '',
          employeeId: '',
          roleName: '',
          department: '',
          designation: '',
          currentGrade: '',
        });
        
        const resetScores = {};
        for (const dim of DIMENSIONS) {
          for (const sub of dim.subDimensions) {
            resetScores[sub.key] = 1;
          }
        }
        setScores(resetScores);
      }
      
      // Navigate back to history or detail
      if (id) {
        navigate(ROUTES.EVALUATION_DETAIL.replace(':id', id));
      } else {
        navigate(ROUTES.EXISTING_EVALUATIONS);
      }
      
    } catch (err) {
      pushToast({ type: 'error', title: 'Save Failed', message: 'Could not save evaluation.' });
    } finally {
      setSaving(false);
    }
  };

  const totalScoreVal = useMemo(() => calcTotalScore(scores, customConfig?.weights), [scores, customConfig]);
  const suggestedGradeVal = useMemo(() => suggestGrade(totalScoreVal), [totalScoreVal]);
  const suggestedDesignationVal = useMemo(() => suggestDesignation(suggestedGradeVal), [suggestedGradeVal]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14" />
        <Skeleton className="h-40" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageTitleBar
        title={id ? "Edit Job Evaluation" : "Start Job Evaluation"}
        rightNode={
          <button
            type="button"
            className="btn-primary"
            onClick={handleSubmit}
            disabled={saving || !isFormValid}
            id="submit-evaluation-btn"
          >
            {saving ? 'Saving…' : 'Save Evaluation'}
          </button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        {/* Left: Form */}
        <div className="space-y-4 min-w-0">
          {/* Role Metadata */}
          <SectionCard title="Role Information" id="role-metadata-section">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="field-label" htmlFor="field-employee-name">Employee Name *</label>
                <input id="field-employee-name" className="field-input" value={metadata.employeeName} onChange={(e) => handleMetaChange('employeeName', e.target.value)} placeholder="e.g. Pravin Gadhire" />
              </div>
              <div>
                <label className="field-label" htmlFor="field-employee-id">Employee ID</label>
                <input id="field-employee-id" className="field-input" value={metadata.employeeId} onChange={(e) => handleMetaChange('employeeId', e.target.value)} placeholder="e.g. 40003" />
              </div>
              <div>
                <label className="field-label" htmlFor="field-role-name">Role Name *</label>
                <input id="field-role-name" className="field-input" value={metadata.roleName} onChange={(e) => handleMetaChange('roleName', e.target.value)} placeholder="e.g. Accountant" />
              </div>
              <div>
                <label className="field-label" htmlFor="field-department">Department *</label>
                <select id="field-department" className="field-input" value={metadata.department} onChange={(e) => handleMetaChange('department', e.target.value)}>
                  <option value="">Select department</option>
                  {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="field-designation">Designation</label>
                <input id="field-designation" className="field-input" value={metadata.designation} onChange={(e) => handleMetaChange('designation', e.target.value)} placeholder="e.g. Manager" />
              </div>
              <div>
                <label className="field-label" htmlFor="field-current-grade">Current Grade *</label>
                <select id="field-current-grade" className="field-input" value={metadata.currentGrade} onChange={(e) => handleMetaChange('currentGrade', e.target.value)}>
                  <option value="">Select grade</option>
                  {GRADE_OPTIONS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="field-label text-blue-600 font-bold dark:text-blue-400" htmlFor="field-suggested-designation">Suggested Designation (Auto)</label>
                <input 
                  id="field-suggested-designation" 
                  className="field-input bg-blue-50 border-blue-200 font-bold text-blue-800 dark:bg-blue-900/40 dark:border-blue-800 dark:text-blue-300" 
                  value={suggestedDesignationVal} 
                  readOnly 
                />
              </div>
            </div>
          </SectionCard>

          {/* Dimension Sections */}
          {DIMENSIONS.map((dim) => {
            const customWeights = customConfig?.weights;
            const dimScore = calcDimensionScore(dim.key, scores, customWeights);
            const dimMax = calcDimensionMax(dim.key, customWeights);
            const complete = isDimensionComplete(dim);
            const dimWeight = customWeights ? (dim.subDimensions.reduce((s, sub) => s + (customWeights[sub.key] || 0), 0)) : dim.weight;

            return (
              <SectionCard
                key={dim.key}
                title={`${dim.label} (${(dimWeight * 100).toFixed(0)}%)`}
                isCollapsible
                isExpanded={expandedDims[dim.key]}
                onToggle={() => toggleDimension(dim.key)}
                isCompleted={complete}
                rightNode={
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold" style={{ color: dim.colorLight }}>{dimScore.toFixed(1)} / {dimMax}</span>
                  </div>
                }
                id={`dimension-${dim.key}`}
              >
                <div className="grid gap-3 lg:grid-cols-2">
                  {dim.subDimensions.map((sub) => (
                    <SubDimensionRow
                      key={sub.key}
                      sub={sub}
                      score={scores[sub.key]}
                      onChange={(val) => handleScoreChange(sub.key, val)}
                      dimensionColor={dim.colorLight}
                      customWeights={customConfig?.weights}
                      customLiterature={customConfig?.literature}
                    />
                  ))}
                </div>
              </SectionCard>
            );
          })}
        </div>

        {/* Right: Live Score Panel */}
        <div className="hidden xl:block">
          <LiveScorePanel 
            scores={scores} 
            currentGrade={metadata.currentGrade} 
            customWeights={customConfig?.weights}
          />
        </div>
      </div>

      {/* Mobile: Floating Score Button */}
      <div className="fixed bottom-4 right-4 xl:hidden z-30">
        <MobileScoreButton 
          scores={scores} 
          currentGrade={metadata.currentGrade} 
          customWeights={customConfig?.weights}
        />
      </div>
    </div>
  );
};

// ─── Mobile Floating Score ──────────────────────────────────────────────────

const MobileScoreButton = ({ scores, currentGrade, customWeights }) => {
  const [open, setOpen] = useState(false);
  const total = calcTotalScore(scores, customWeights);
  const suggested = suggestGrade(total);
  const suggestedDesig = suggestDesignation(suggested);

  return (
    <div className="relative">
      {open && (
        <div className="absolute bottom-16 right-0 w-72 shadow-xl rounded-xl overflow-hidden animate-slide-in">
          <LiveScorePanel 
            scores={scores} 
            currentGrade={currentGrade} 
            customWeights={customWeights}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-white shadow-lg transition hover:bg-blue-700"
      >
        <span className="text-[14px] font-bold">{total.toFixed(1)}</span>
        <span className="text-[11px] opacity-80">pts</span>
        {suggested && (
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">{suggested}</span>
        )}
      </button>
    </div>
  );
};

export default StartEvaluationPage;
