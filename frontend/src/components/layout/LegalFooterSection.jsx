import { useState } from 'react';
import Modal from '../common/Modal';

const LegalFooterSection = () => {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  return (
    <>
      {/* Persistent Fixed Footer */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 w-full h-10 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-6 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-4 select-none shadow-[0_-2px_10px_rgba(0,0,0,0.03)] dark:shadow-[0_-2px_10px_rgba(0,0,0,0.2)]">
        <div className="font-medium truncate">
          © 2026 Hinduja Renewables. All rights reserved.
        </div>
        <div className="flex items-center gap-4 shrink-0 font-medium">
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
          >
            Privacy Policy
          </button>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <button
            type="button"
            onClick={() => setTermsOpen(true)}
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
          >
            Terms of Use
          </button>
        </div>
      </footer>

      {/* Privacy Policy Modal */}
      <Modal isOpen={privacyOpen} onClose={() => setPrivacyOpen(false)} title="Privacy Policy">
        <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <p className="font-semibold text-slate-800 dark:text-white">Last updated: June 3, 2026</p>
          <p>
            At Hinduja Renewables, accessible from our Portfolio Risk Register, one of our main priorities is the privacy of our visitors and users. This Privacy Policy document contains types of information that is collected and recorded by Hinduja Renewables and how we use it.
          </p>
          <h3 className="font-semibold text-slate-800 dark:text-white">Information We Collect</h3>
          <p>
            The personal information that you are asked to provide, and the reasons why you are asked to provide it, will be made clear to you at the point we ask you to provide your personal information. This includes your account name, email address, system actions log, and compliance records.
          </p>
          <h3 className="font-semibold text-slate-800 dark:text-white">How We Use Your Information</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Provide, operate, and maintain our portal</li>
            <li>Improve, personalize, and expand our portal</li>
            <li>Understand and analyze how you use our portal</li>
            <li>Develop new products, services, features, and functionality</li>
            <li>Communicate with you for customer service and compliance checks</li>
          </ul>
        </div>
      </Modal>

      {/* Terms of Use Modal */}
      <Modal isOpen={termsOpen} onClose={() => setTermsOpen(false)} title="Terms of Use">
        <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <p className="font-semibold text-slate-800 dark:text-white">Last updated: June 3, 2026</p>
          <p>
            By accessing the Portfolio Risk Register, we assume you accept these terms of use. Do not continue to use the portal if you do not agree to take all of the terms and conditions stated on this page.
          </p>
          <h3 className="font-semibold text-slate-800 dark:text-white">Access & Security</h3>
          <p>
            You are responsible for maintaining the confidentiality of your account credentials. You must immediately notify the IT and Compliance administration of any unauthorized use of your account.
          </p>
          <h3 className="font-semibold text-slate-800 dark:text-white">Acceptable Use</h3>
          <p>
            You agree not to use the portal to publish or transmit any material that is unlawful, harmful, threatening, or otherwise objectionable, or that violates any intellectual property rights of Hinduja Renewables or third parties. All transactions, notes, approvals, and audits are tracked in accordance with enterprise policies.
          </p>
        </div>
      </Modal>
    </>
  );
};

export default LegalFooterSection;
