import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import clsx from 'clsx';
import { Edit2 } from 'lucide-react';
import DetailPageHeader from '../components/common/DetailPageHeader';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { ROUTES } from '../constants/routes';

const getCriticalityBadge = (criticality) => {
    const term = (criticality || '').toLowerCase();
    if (term === 'high' || term === 'critical') {
        return 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-900/50';
    }
    if (term === 'medium') {
        return 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/50';
    }
    return 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50';
};

const Field = ({ label, children, full }) => (
    <div className={full ? 'col-span-2' : ''}>
        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">{label}</span>
        <span className="text-[13px] text-slate-700 dark:text-slate-300 whitespace-pre-line">{children || '-'}</span>
    </div>
);

const EnterpriseRiskDetailPage = () => {
    const { id } = useParams();
    const { state } = useLocation();
    const navigate = useNavigate();
    const { canEdit } = useAuth();
    const [risk, setRisk] = useState(state?.risk || null);
    const [loading, setLoading] = useState(!state?.risk);
    const [notFound, setNotFound] = useState(false);

    useEffect(() => {
        if (risk) return;
        let cancelled = false;
        (async () => {
            try {
                const res = await axios.get(`/api/enterprise-risks/${id}/`);
                if (!cancelled) setRisk(res.data);
            } catch {
                if (!cancelled) setNotFound(true);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [id, risk]);

    if (loading) {
        return (
            <div className="space-y-4 animate-slide-in pb-4">
                <DetailPageHeader title="Enterprise Risk" backTo={ROUTES.ENTERPRISE_RISKS} />
                <Skeleton className="h-64 rounded-2xl" />
            </div>
        );
    }

    if (notFound || !risk) {
        return (
            <div className="space-y-4 animate-slide-in pb-4">
                <DetailPageHeader title="Risk not found" backTo={ROUTES.ENTERPRISE_RISKS} />
                <p className="text-sm text-slate-400 px-1">This enterprise risk couldn't be found. It may have been removed.</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4 min-h-full animate-fade-in">
            <DetailPageHeader
                title={risk.risk_title}
                subtitle={risk.risk_code}
                backTo={ROUTES.ENTERPRISE_RISKS}
                rightNode={
                    <span className={clsx('inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide', getCriticalityBadge(risk.criticality))}>
                        {risk.criticality || 'Medium'}
                    </span>
                }
            />

            <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md">
                <div className="space-y-6">
                    <Field label="Risk Description" full>{risk.risk_description}</Field>

                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-5">
                        <Field label="Category">{risk.risk_category}</Field>
                        <Field label="Sub-category">{risk.risk_sub_category}</Field>
                        <Field label="Owner (Department)">{risk.risk_owner}</Field>
                        <Field label="Likelihood">{risk.likelihood}</Field>
                        <Field label="Impact">{risk.impact}</Field>
                        <Field label="Sufficient? (Y/N)">{risk.is_sufficient}</Field>
                        <Field label="Impact Area">{risk.impact_area}</Field>
                        <Field label="Target Risk Rating">{risk.target_risk_rating}</Field>
                        <Field label="Mitigation Status">{risk.action_plan_status}</Field>
                        <Field label="Timeline">{risk.timeline}</Field>
                        <Field label="Quarterly Rating">{risk.quarterly_risk_rating}</Field>
                        <Field label="Review Date">{risk.review_date}</Field>
                        <Field label="Next Review Date">{risk.next_review_date}</Field>
                    </div>

                    <div className="space-y-4 border-t border-enterprise-line dark:border-slate-800 pt-5">
                        <Field label="Existing Controls">{risk.existing_controls}</Field>
                        <Field label="Mitigation Measures">{risk.mitigation_measures}</Field>
                        <Field label="Remarks">{risk.remarks}</Field>
                    </div>
                </div>
            </SectionCard>

            {canEdit('enterprise_risk') && (
                <div className="mt-auto sticky bottom-0 z-20 -mx-4 lg:-mx-8 px-4 lg:px-8 flex items-center justify-end gap-2.5 border-t border-enterprise-line dark:border-slate-800 bg-white dark:bg-slate-900 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
                    <button
                        type="button"
                        onClick={() => navigate(`/enterprise-risks/${risk.id}/edit`)}
                        className="btn-primary"
                    >
                        <Edit2 size={16} /> Edit
                    </button>
                    <button type="button" onClick={() => navigate(ROUTES.ENTERPRISE_RISKS)} className="btn-secondary">
                        Close
                    </button>
                </div>
            )}
        </div>
    );
};

export default EnterpriseRiskDetailPage;
