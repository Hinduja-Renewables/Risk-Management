import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import axios from 'axios';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

const RiskForm = ({ onSuccess, initialData = null }) => {
  const [projects, setProjects] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm({
    defaultValues: initialData || {
      impact_score: 3,
      probability_score: 3
    }
  });

  const impact = watch('impact_score');
  const probability = watch('probability_score');
  const riskScore = (impact || 0) * (probability || 0);

  useEffect(() => {
    // Fetch projects for the dropdown
    axios.get('/api/projects/')
      .then(res => setProjects(res.data))
      .catch(err => console.error("Error fetching projects", err));
  }, []);

  const onSubmit = async (data) => {
    setSubmitting(true);
    setError(null);
    setSuccess(false);
    
    try {
      const url = initialData ? `/api/risks/${initialData.id}/` : '/api/risks/';
      const method = initialData ? 'put' : 'post';
      
      await axios[method](url, data);
      
      setSuccess(true);
      if (!initialData) reset();
      if (onSuccess) onSuccess();
      
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.response?.data?.detail || "An error occurred while saving the risk entry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">
        {initialData ? 'Update Risk Entry' : 'Capture New Risk'}
      </h2>

      {success && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 rounded-lg border border-emerald-200 dark:border-emerald-800">
          <CheckCircle2 size={18} />
          <p className="text-base font-medium">Risk entry saved successfully!</p>
        </div>
      )}

      {error && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-400 rounded-lg border border-rose-200 dark:border-rose-800">
          <AlertCircle size={18} />
          <p className="text-base font-medium">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="project-select" className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Project *
            </label>
            <select
              id="project-select"
              {...register('project', { required: "Project is required" })}
              className={`w-full rounded-lg border bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base outline-none transition-all focus:ring-2 ${errors.project ? 'border-rose-500 focus:ring-rose-500/20' : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/20'}`}
            >
              <option value="">Select a project</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            {errors.project && <p className="text-[11px] font-medium text-rose-500">{errors.project.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="risk-title-input" className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Risk Title *
            </label>
            <input
              id="risk-title-input"
              {...register('risk_title', { required: "Title is required" })}
              placeholder="e.g. Budget Overrun"
              className={`w-full rounded-lg border bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base outline-none transition-all focus:ring-2 ${errors.risk_title ? 'border-rose-500 focus:ring-rose-500/20' : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/20'}`}
            />
            {errors.risk_title && <p className="text-[11px] font-medium text-rose-500">{errors.risk_title.message}</p>}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="risk-description-textarea" className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Description *
          </label>
          <textarea
            id="risk-description-textarea"
            {...register('description', { required: "Description is required" })}
            rows={3}
            placeholder="Detailed description of the risk..."
            className={`w-full rounded-lg border bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base outline-none transition-all focus:ring-2 ${errors.description ? 'border-rose-500 focus:ring-rose-500/20' : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/20'}`}
          />
          {errors.description && <p className="text-[11px] font-medium text-rose-500">{errors.description.message}</p>}
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="impact-score-input" className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Impact (1-5) *
            </label>
            <input
              id="impact-score-input"
              type="number"
              {...register('impact_score', { 
                required: "Required",
                min: { value: 1, message: "Min 1" },
                max: { value: 5, message: "Max 5" }
              })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="probability-score-input" className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Probability (1-5) *
            </label>
            <input
              id="probability-score-input"
              type="number"
              {...register('probability_score', { 
                required: "Required",
                min: { value: 1, message: "Min 1" },
                max: { value: 5, message: "Max 5" }
              })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base outline-none"
            />
          </div>

          <div className="flex flex-col justify-end">
            <div className="rounded-lg bg-slate-100 dark:bg-slate-800 p-2.5 text-center">
              <p className="text-[11px] font-bold uppercase text-slate-500 tracking-widest">Risk Score</p>
              <p className={`text-xl font-black ${riskScore > 15 ? 'text-rose-600' : riskScore > 8 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {riskScore}
              </p>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-blue-600 py-2.5 text-base font-bold text-white transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50"
        >
          {submitting ? 'Saving...' : initialData ? 'Update Risk Entry' : 'Submit Risk Entry'}
        </button>
      </form>
    </div>
  );
};

export default RiskForm;
