import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import PageTitleBar from '../../components/common/PageTitleBar';
import SectionCard from '../../components/common/SectionCard';
import Skeleton from '../../components/common/Skeleton';
import { deleteEvaluation, fetchEvaluation } from '../../services/evaluationService';
import { fetchConfig } from '../../services/configService';
import { DIMENSIONS, QUESTIONNAIRE, calcWeightedScore, calcDimensionScore, calcDimensionMax, calcTotalScore, suggestGrade } from '../../constants/evaluationData';
import { ROUTES } from '../../constants/routes';
import { ArrowLeft, Edit, Trash2 } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useNavigate } from 'react-router-dom';
import AdminPasswordModal from '../../components/common/AdminPasswordModal';
const EvaluationDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [evaluation, setEvaluation] = useState(null);
  const [customConfig, setCustomConfig] = useState(null);
  const [expandedSections, setExpandedSections] = useState({});
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const toggleSection = (key) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDelete = async (password) => {
    await deleteEvaluation(id, password);
    pushToast({ type: 'success', title: 'Deleted', message: 'Evaluation deleted successfully.' });
    navigate(ROUTES.EXISTING_EVALUATIONS);
  };

  useEffect(() => {
    let mounted = true;
    
    // Fetch both evaluation and config
    Promise.all([
      fetchEvaluation(id),
      fetchConfig('evaluation_data')
    ])
      .then(([evalData, configData]) => {
        if (mounted) {
          setEvaluation(evalData);
          if (configData && configData.value) setCustomConfig(configData.value);
          setLoading(false);
          // Auto-expand first section
          if (DIMENSIONS.length > 0) {
            setExpandedSections({ [DIMENSIONS[0].key]: true });
          }
        }
      })
      .catch(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [id]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!evaluation) {
    return (
      <div className="space-y-4">
        <PageTitleBar title="Evaluation Not Found" />
        <div className="panel p-8 text-center text-enterprise-muted">
          <p>The requested evaluation could not be found.</p>
          <Link to={ROUTES.EXISTING_EVALUATIONS} className="btn-primary mt-4 inline-flex">
            Back to Evaluations
          </Link>
        </div>
      </div>
    );
  }

  const scores = evaluation.scores || {};
  const customWeights = customConfig?.weights;
  const totalScore = calcTotalScore(scores, customWeights);
  const suggested = suggestGrade(totalScore);

  return (
    <div className="space-y-4">
      <PageTitleBar
        title={evaluation.employeeName || 'Evaluation Detail'}
        rightNode={
          <div className="flex items-center gap-2">
            <Link 
              to={`/evaluation/edit/${id}`} 
              className="btn-secondary" 
              id="edit-evaluation-btn"
            >
              <Edit size={14} /> Edit
            </Link>
            <button 
              type="button" 
              className="btn-secondary text-rose-600 hover:bg-rose-50 border-rose-100" 
              onClick={() => setIsDeleteModalOpen(true)}
              id="delete-evaluation-btn"
            >
              <Trash2 size={14} /> Delete
            </button>
            <div className="w-px h-6 bg-enterprise-line mx-1" />
            <Link to={ROUTES.EXISTING_EVALUATIONS} className="btn-secondary" id="back-to-evaluations">
              <ArrowLeft size={14} /> Back to Evaluations
            </Link>
          </div>
        }
      />

      <AdminPasswordModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDelete}
        title="Delete Evaluation"
        message={`Are you sure you want to delete the evaluation for ${evaluation.employeeName}? This action cannot be undone.`}
      />

      {/* Role Metadata */}
      <SectionCard title="Role Information" id="detail-role-info">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoField label="Employee Name" value={evaluation.employeeName} />
          <InfoField label="Employee ID" value={evaluation.employeeId} />
          <InfoField label="Role" value={evaluation.role} />
          <InfoField label="Department" value={evaluation.department} />
          <InfoField label="Designation" value={evaluation.designation} />
          <InfoField label="Current Grade" value={evaluation.currentGrade} />
          <InfoField label="Suggested Grade" value={evaluation.suggestedGrade || suggested} highlight />
          <InfoField label="Suggested Designation" value={evaluation.suggestedDesignation} highlight />
          <InfoField label="Delta" value={evaluation.delta} delta />
        </div>
      </SectionCard>

      {/* Score Summary */}
      <SectionCard title="Score Summary" id="detail-score-summary">
        <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
          {/* Total Score */}
          <div className="rounded-xl border border-enterprise-line bg-gradient-to-br from-indigo-50 to-blue-50 p-6 text-center dark:from-indigo-950/30 dark:to-blue-950/20 dark:border-indigo-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-enterprise-muted mb-1">Total Score</p>
            <p className="text-[48px] font-bold tracking-tight text-indigo-700 dark:text-indigo-400 leading-none">{totalScore.toFixed(1)}</p>
            <p className="mt-1 text-[12px] text-enterprise-muted">out of 100</p>
            <div className="mt-3 h-2 rounded-full bg-indigo-200/50 dark:bg-indigo-800/30 overflow-hidden">
              <div
                className="h-2 rounded-full bg-indigo-500 transition-all"
                style={{ width: `${Math.min(totalScore, 100)}%` }}
              />
            </div>
          </div>

          {/* Dimension Breakdown */}
          <div className="grid gap-3 sm:grid-cols-2">
            {DIMENSIONS.map((dim) => {
              const dimScore = calcDimensionScore(dim.key, scores, customWeights);
              const dimMax = calcDimensionMax(dim.key, customWeights);
              const pct = dimMax > 0 ? (dimScore / dimMax) * 100 : 0;

              return (
                <div key={dim.key} className="rounded-lg border border-enterprise-line p-3">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[12px] font-semibold text-enterprise-text">{dim.label}</p>
                    <p className="text-[12px] font-bold" style={{ color: dim.colorLight }}>{dimScore.toFixed(1)} / {dimMax}</p>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div className="h-2 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: dim.colorLight }} />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1">
                    {dim.subDimensions.map((sub) => {
                      const score = scores[sub.key] || 0;
                      const weight = (customWeights && customWeights[sub.key] !== undefined) ? customWeights[sub.key] : sub.weight;
                      const weighted = calcWeightedScore(score, weight);
                      return (
                        <div key={sub.key} className="flex items-center justify-between text-[10px]">
                          <span className="text-enterprise-muted truncate mr-1">{sub.label}</span>
                          <span className="font-bold text-enterprise-text shrink-0">{score}/5 ({weighted.toFixed(1)})</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </SectionCard>

      {/* Individual Scores */}
      {DIMENSIONS.map((dim) => (
        <SectionCard 
          key={dim.key} 
          title={`${dim.label} — Detailed Scores`} 
          isCollapsible 
          isExpanded={expandedSections[dim.key]} 
          onToggle={() => toggleSection(dim.key)} 
          id={`detail-dim-${dim.key}`}
        >
          <div className="grid gap-3 lg:grid-cols-2">
             {dim.subDimensions.map((sub) => {
               const score = scores[sub.key] || 0;
               const weight = (customWeights && customWeights[sub.key] !== undefined) ? customWeights[sub.key] : sub.weight;
               const weighted = calcWeightedScore(score, weight);
               const maxW = weight * 100;
               const q = (customConfig?.literature && customConfig.literature[sub.key]) || QUESTIONNAIRE[sub.key];
 
               return (
                 <div key={sub.key} className="rounded-lg border border-enterprise-line p-3 bg-slate-50/50 dark:bg-slate-800/30">
                   <div className="flex items-center justify-between mb-2">
                     <div>
                       <p className="text-[12px] font-semibold text-enterprise-text">{sub.label}</p>
                       <p className="text-[10px] text-enterprise-muted">Weight: {(weight * 100).toFixed(0)}%</p>
                     </div>
                     <div className="text-right">
                       <p className="text-[18px] font-bold" style={{ color: dim.colorLight }}>{score}</p>
                       <p className="text-[10px] text-enterprise-muted">{weighted.toFixed(1)} / {maxW.toFixed(0)}</p>
                     </div>
                   </div>
                  {/* Score bar */}
                  <div className="flex gap-1 mb-2">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <div
                        key={s}
                        className="h-2 flex-1 rounded-full transition-all"
                        style={{ backgroundColor: s <= score ? dim.colorLight : 'var(--enfa-border)', opacity: s <= score ? 1 : 0.3 }}
                      />
                    ))}
                  </div>
                  {q?.scoring && (
                    <p className="text-[10px] text-enterprise-muted italic">
                      {q.scoring.find((s) => s.score === score)?.description || ''}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>
      ))}
    </div>
  );
};

const InfoField = ({ label, value, highlight, delta }) => {
  let valueClass = 'text-[14px] font-semibold text-enterprise-text';
  if (highlight) valueClass = 'text-[14px] font-bold text-emerald-700 dark:text-emerald-400';
  if (delta) {
    const d = Number(value);
    if (d === 0) valueClass = 'text-[14px] font-bold text-emerald-600';
    else if (Math.abs(d) >= 2) valueClass = 'text-[14px] font-bold text-rose-600';
    else valueClass = 'text-[14px] font-bold text-amber-600';
  }

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-enterprise-muted mb-0.5">{label}</p>
      <p className={valueClass}>{value || '—'}</p>
    </div>
  );
};

export default EvaluationDetailPage;
