import PageTitleBar from "../components/common/PageTitleBar";
import SectionCard from "../components/common/SectionCard";
import { Shield, Hammer, Construction } from "lucide-react";

const EnterpriseRisksPage = () => {
  return (
    <div className="w-full flex-1 flex flex-col space-y-6 animate-slide-in">
      <PageTitleBar title="Enterprise Risks" />

      <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-xl rounded-3xl overflow-hidden bg-tint-rose p-8 flex flex-col items-center justify-center min-h-[500px]">
        <div className="relative mb-6">
          <div className="absolute inset-0 rounded-full bg-rose-500/20 blur-xl animate-pulse" />
          <div className="p-5 bg-rose-50 dark:bg-rose-950/30 text-rose-500 rounded-full border border-rose-100 dark:border-rose-900/50 shadow-md relative z-10">
            <Shield size={64} className="animate-bounce" />
          </div>
        </div>

        <div className="text-center max-w-md space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider">
            <Construction size={12} /> Under Construction
          </span>
          <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight mt-2">
            Enterprise Risks Module
          </h2>
        </div>


      </SectionCard>
    </div>
  );
};

export default EnterpriseRisksPage;
