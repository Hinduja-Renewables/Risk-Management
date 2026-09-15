import { useState } from 'react';
import Modal from '../common/Modal';

const LegalFooterSection = () => {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  return (
    <>
      {/* Persistent Fixed Footer */}
      <footer className="hidden lg:flex fixed bottom-0 left-0 right-0 z-30 w-full h-10 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-6 text-xs text-slate-500 dark:text-slate-400 items-center justify-between gap-4 select-none shadow-[0_-2px_10px_rgba(0,0,0,0.03)] dark:shadow-[0_-2px_10px_rgba(0,0,0,0.2)]">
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
          <p className="font-semibold text-slate-800 dark:text-white">Last updated: August 20, 2026</p>

          <h3 className="font-semibold text-slate-800 dark:text-white">1. Introduction</h3>
          <p>
            This Privacy Policy ("Policy") applies to all software applications, portals, and digital platforms developed, owned, or operated by Hinduja Renewables Energy Private Limited ("Company", "Hinduja Renewables", "we", "us", "our") for internal business use, including applications used by the Land, Legal, O&M, Projects, Finance, HR, Business Development, Engineering, and Procurement functions (collectively, the "Applications"). This Policy explains how we collect, use, store, and protect data of users who access the Applications, and is issued in compliance with the Digital Personal Data Protection Act, 2023 ("DPDP Act") and other applicable laws of India.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">2. Who This Policy Applies To</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Employees of Hinduja Renewables and its group companies.</li>
            <li>Contractors and consultants engaged by the Company who are granted credentials to access the Applications.</li>
            <li>Any other authorized user accessing the Applications, including externally, using Company-issued credentials.</li>
          </ul>
          <p>
            External vendors and clients who interact with the Company only through shared links do not have direct access to the Applications and are not "Users" under this Policy. Any information shared by them is handled in accordance with applicable law and the relevant business/contractual agreement.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">3. Information We Collect</h3>
          <p>Depending on the specific Application, we may collect:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Identity and contact details: name, employee ID, official email address, contact number, department, designation, and work location.</li>
            <li>Access and authentication details: login credentials, single sign-on (SSO) identifiers, and login timestamps.</li>
            <li>Business data: information entered or uploaded by users in the course of their job function (e.g. project, land, procurement, or finance records).</li>
            <li>System-generated audit logs: access and activity records created automatically for security, audit, and compliance purposes.</li>
            <li>HR/payroll data: salary and compensation information, which is accessible only within the HR application and is never shared with, or made visible to, any other application or unauthorized user.</li>
          </ul>
          <p>We do not collect:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Aadhaar or any other government-issued identity number.</li>
            <li>Biometric data.</li>
            <li>Personal financial data of employees, other than salary/compensation data administered within the HR application.</li>
          </ul>
          <p>
            The Applications do not use cookies, clickstream tracking, or behavioral analytics to monitor an individual user's browsing activity.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">4. How We Use Information</h3>
          <p>Data collected through the Applications is used strictly for legitimate business purposes, including to:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Enable secure access to, and the functioning of, the Applications.</li>
            <li>Support day-to-day business operations across departments.</li>
            <li>Generate reports, dashboards, and management insights that support business decision-making.</li>
            <li>Maintain accountability through audit trails.</li>
            <li>Meet statutory, regulatory, and internal governance requirements.</li>
          </ul>
          <p>
            Aggregated and department-level data may be used for analytics and reporting to management to support organizational decision-making. This is limited to business/operational data and is not used to profile individual employees.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">5. Legal Basis for Processing</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Legitimate use for employment-related and business purposes.</li>
            <li>Consent, where required under the DPDP Act, obtained at the time of onboarding or provisioning of access.</li>
            <li>Compliance with legal, statutory and contractual obligations.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">6. Data Storage & Security</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Data is hosted on a hybrid infrastructure comprising Company-owned servers and cloud infrastructure, with data stored within India.</li>
            <li>All data is encrypted, both at rest and in transit, using industry-standard encryption.</li>
            <li>Access is granted strictly on a role-based, need-to-know basis; no user, including administrators, can access data outside their designated role/application without appropriate authorization.</li>
            <li>The Applications are integrated with the Company's identity and access management systems (including Microsoft Entra ID / SSO) for secure authentication.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">7. Data Sharing & Third Parties</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>We do not sell or rent personal data to any third party.</li>
            <li>Data may be shared with the Company's email and productivity ecosystem (Microsoft Outlook / Microsoft 365) strictly to enable business communication and workflow.</li>
            <li>Data may be shared with identity providers (e.g. Microsoft Entra ID) for authentication and single sign-on.</li>
            <li>Data may be disclosed where required by law, regulation, court order, or a competent government authority.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">8. Data Retention</h3>
          <p>
            Information entered into the Applications is treated as organizational business data, and not as standalone personal data belonging to an individual. Such data is retained by the Company for its business, legal, and audit requirements even after an individual's employment or engagement with the Company ends, in line with the Company's internal record-retention requirements and applicable statutory timelines.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">9. User Rights</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Users may request to view their own basic profile/access-related information by contacting the Digital Team.</li>
            <li>Data once entered or uploaded into an Application is organizational data and cannot be unilaterally deleted by a user; corrections or edits to existing records may be made only through the approval workflow within the relevant Application.</li>
            <li>For any data-related query or grievance, users may contact the Digital Team using the details in Section 12.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">10. Audit Logs & Monitoring</h3>
          <p>
            For security and compliance purposes, the Applications automatically generate audit logs capturing login activity and key actions performed within the system. These logs are used strictly for security monitoring, audit, and compliance, and are not used to track an individual's general browsing behavior.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">11. Changes to This Policy</h3>
          <p>
            The Company may update this Policy from time to time to reflect changes in law, technology, or business practice. The updated Policy will be posted within the Application, and continued use of the Application after such an update constitutes acceptance of the revised Policy.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">12. Grievance Officer / Contact</h3>
          <p>
            For any question, concern, or complaint regarding this Policy or the Company's data handling practices, please contact:<br />
            Digital Team, Hinduja Renewables<br />
            Email: Prajwal.awate@hindujarenewables.com
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">13. Governing Law</h3>
          <p>
            This Policy is governed by the laws of India, including the DPDP Act, and is subject to the exclusive jurisdiction of the courts of HO Mumbai.
          </p>
        </div>
      </Modal>

      {/* Terms of Use Modal */}
      <Modal isOpen={termsOpen} onClose={() => setTermsOpen(false)} title="Terms of Use">
        <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <p className="font-semibold text-slate-800 dark:text-white">Last updated: August 18, 2026</p>

          <h3 className="font-semibold text-slate-800 dark:text-white">1. Acceptance of Terms</h3>
          <p>
            By accessing or using any software application, portal, or digital platform developed or operated by Hinduja Renewables Energy Private Limited or Hinduja Renewables ("Company") for internal business use (collectively, the "Applications"), you ("User") agree to be bound by these Terms of Use ("Terms"). If you do not agree with these Terms, you must not access or use the Applications.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">2. Eligibility & Access</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Access is granted to employees, contractors, consultants and other authorized personnel across functions including Land, Legal, O&M, Projects, Finance, HR, Business Development, Engineering, Digital & IT, PSP, QMS, CEO office and Procurement.</li>
            <li>Access may be provided on the Company network or remotely/externally using Company-issued credentials.</li>
            <li>Use of certain Applications may be mandatory as part of a user's job responsibilities, while others may be optional/supplementary tools.</li>
            <li>Access is granted at the sole discretion of the Company and may be modified, suspended, or revoked at any time, including on a change of role or cessation of employment/engagement.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">3. Account & Credential Responsibility</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>Users are responsible for maintaining the confidentiality of their login credentials.</li>
            <li>Sharing login credentials with any other person is strictly prohibited.</li>
            <li>Users must immediately report any suspected unauthorized access or security breach to the Digital Team.</li>
            <li>All activity performed under a user's credentials is deemed to have been performed by that user.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">4. Acceptable Use</h3>
          <p>Users agree that they will not:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Share, disclose, or transfer their login credentials to any unauthorized person.</li>
            <li>Access, or attempt to access, data or functionality outside the scope of their assigned role without proper authorization.</li>
            <li>Export, copy, download, or transmit Company data outside authorized channels except as required for legitimate business purposes.</li>
            <li>Upload, introduce, or transmit any malicious code, virus, or harmful content into the Applications.</li>
            <li>Use the Applications for any unlawful, fraudulent, or unauthorized purpose.</li>
            <li>Misrepresent information or manipulate data/records within the Applications.</li>
            <li>Attempt to bypass, disable, or interfere with security controls, audit logs, or access restrictions.</li>
            <li>Use the Applications in any manner that could damage, disable, overburden, or impair the Company's systems.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">5. Intellectual Property & Data Ownership</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>All content, data, records, software, workflows, and materials created, uploaded, or generated within the Applications are, and shall remain, the exclusive property of Hinduja Renewables.</li>
            <li>Users are granted a limited, non-exclusive, non-transferable right to use the Applications solely for authorized business purposes during their employment or engagement with the Company.</li>
            <li>No user shall claim any ownership, copyright, or proprietary right over data or content created within the Applications during their employment/engagement.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">6. Confidentiality</h3>
          <p>
            All data, business information, and records accessed through the Applications are confidential and proprietary to the Company. Users must not disclose, share, or use such information for any purpose outside their official duties, whether during or after their association with the Company, except as required by law or with prior written authorization.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">7. Monitoring & Audit</h3>
          <p>
            The Company reserves the right to monitor use of the Applications, including maintaining audit logs of login and access activity, for security, compliance, and audit purposes. By using the Applications, users consent to such monitoring in accordance with the Company's Privacy Policy.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">8. Suspension & Termination of Access</h3>
          <p>The Company reserves the right to suspend or terminate a user's access to the Applications at any time, with or without notice, including on account of:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Violation of these Terms or Company policy.</li>
            <li>Suspected misuse, unauthorized access, or security breach.</li>
            <li>Cessation of employment or engagement with the Company.</li>
            <li>Business or operational requirements.</li>
          </ul>

          <h3 className="font-semibold text-slate-800 dark:text-white">9. Disciplinary Action</h3>
          <p>
            Any violation of these Terms shall result in disciplinary action in accordance with the Company's HR policies and Code of Conduct, up to and including termination of employment/engagement, and may also result in legal action where warranted, as determined by the management of the Company.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">10. Disclaimer of Warranties</h3>
          <p>
            The Applications are provided on an "as is" and "as available" basis for internal business use. While the Company takes reasonable measures to keep the Applications secure, accurate, and available, the Company does not warrant that the Applications will be uninterrupted, error-free, or free from defects.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">11. Limitation of Liability</h3>
          <p>
            To the extent permitted by applicable law, the Company shall not be liable for any indirect, incidental, or consequential loss arising from the use of, or inability to use, the Applications, except in cases of willful misconduct or gross negligence on the part of the Company.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">12. Amendments</h3>
          <p>
            The Company may modify these Terms at any time. Continued use of the Applications following any such modification constitutes acceptance of the updated Terms.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">13. Governing Law & Jurisdiction</h3>
          <p>
            These Terms are governed by, and construed in accordance with, the laws of India, and are subject to the exclusive jurisdiction of the courts of the Company's registered office jurisdiction.
          </p>

          <h3 className="font-semibold text-slate-800 dark:text-white">14. Contact</h3>
          <p>
            For any query regarding these Terms of Use, please contact:<br />
            Digital Team, Hinduja Renewables<br />
            Email: Prajwal.awate@hindujarenewables.com
          </p>
        </div>
      </Modal>
    </>
  );
};

export default LegalFooterSection;
