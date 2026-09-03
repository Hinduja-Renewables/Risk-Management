import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import DetailPageHeader from '../components/common/DetailPageHeader';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { ROUTES } from '../constants/routes';

const Field = ({ label, children }) => (
    <div>
        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">{label}</span>
        <span className="font-semibold text-slate-700 dark:text-slate-300">{children}</span>
    </div>
);

const HistoricalRepositoryDetailPage = () => {
    const { id } = useParams();
    const { state } = useLocation();
    const navigate = useNavigate();
    const [snapshot, setSnapshot] = useState(state?.snapshot || null);
    const [loading, setLoading] = useState(!state?.snapshot);
    const [notFound, setNotFound] = useState(false);

    useEffect(() => {
        if (snapshot) return;
        // Deep-link / hard-refresh fallback: no single-record endpoint exists,
        // so re-fetch the unfiltered list and find this row by id.
        let cancelled = false;
        (async () => {
            try {
                const res = await axios.get('/api/projects/history/');
                const found = res.data.find((s) => String(s.id) === id);
                if (!cancelled) {
                    if (found) setSnapshot(found);
                    else setNotFound(true);
                }
            } catch {
                if (!cancelled) setNotFound(true);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [id, snapshot]);

    if (loading) {
        return (
            <div className="space-y-4 animate-slide-in pb-4">
                <DetailPageHeader title="Snapshot" backTo={ROUTES.HISTORICAL_REPOSITORY} />
                <Skeleton className="h-64 rounded-2xl" />
            </div>
        );
    }

    if (notFound || !snapshot) {
        return (
            <div className="space-y-4 animate-slide-in pb-4">
                <DetailPageHeader title="Snapshot not found" backTo={ROUTES.HISTORICAL_REPOSITORY} />
                <p className="text-sm text-slate-400 px-1">This snapshot couldn't be found. It may have been removed.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4 animate-slide-in pb-4">
            <DetailPageHeader
                title={snapshot.sub_risk_details?.name || 'Snapshot'}
                subtitle={`${snapshot.project_details?.code || '-'} · ${snapshot.snapshot_date}`}
                backTo={ROUTES.HISTORICAL_REPOSITORY}
            />

            <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md">
                <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-5 text-[12px]">
                        <Field label="Snapshot Date">{snapshot.snapshot_date}</Field>
                        <Field label="Project">{snapshot.project_details?.code || '-'} — {snapshot.project_details?.name || '-'}</Field>
                        <Field label="Category">{snapshot.category_name || '-'}</Field>
                        <Field label="Risk Score">{Number(snapshot.risk_score || 0).toFixed(1)}</Field>
                    </div>

                    <div className="space-y-4 border-t border-enterprise-line dark:border-slate-800 pt-5">
                        <div>
                            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Justification</span>
                            <p className="text-[12px] italic text-slate-500 dark:text-slate-400">{snapshot.justification || '-'}</p>
                        </div>
                        <div>
                            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Mitigation action</span>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">{snapshot.mitigation_action || '-'}</p>
                        </div>
                    </div>
                </div>
            </SectionCard>
        </div>
    );
};

export default HistoricalRepositoryDetailPage;
