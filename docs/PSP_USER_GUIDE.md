# PSP (Pumped Storage Projects) – User Guide

This guide covers everything that is specific to **PSP** in the Risk Management app: who can see PSP, how to switch between Utility and PSP, how to create PSP projects, how to set up approval flows, how risk changes are approved, and how to import PSP risk registers.

---

## 1. Concepts

The app now has two **portfolios**:

| Portfolio | What it contains |
|---|---|
| **Utility** | All Solar, Wind and Hybrid projects (everything that existed before). |
| **PSP** | Pumped Storage Projects only. |

A project belongs to exactly one portfolio. Everything in the app – projects, risk sheets, dashboard, KPIs, approvals, notifications, snapshots – follows the portfolio you have selected.

**Enterprise Risks are not affected** by portfolios. They look the same everywhere.

---

## 2. Giving users access (User Management)

Go to **Admin → User Management → Add / Edit user**. In the form you will see two checkboxes:

- **Utility access** – the user can see Solar/Wind/Hybrid projects.
- **PSP access** – the user can see PSP projects.

Notes:

- A user can have either one or both. New users default to Utility access.
- The **Assigned projects** list in the same form only shows projects the user is allowed to see (ticking only PSP shows only PSP projects, and so on). If you remove an access type, projects of that type are removed from the user's selection automatically.
- **Superusers always see everything**, regardless of the checkboxes.
- Access is enforced on the server too, not just hidden in the screen: a Utility-only user cannot reach PSP data even by changing the URL.

---

## 3. The Utility / PSP switcher

- Users with **both** accesses see a **Utility / PSP dropdown in the top bar, to the left of the bell icon**. The selection applies to the **whole system** (project list, risk sheets, dashboard, KPIs, approvals, notifications, etc.). The choice is remembered on that browser.
- Users with **only Utility** or **only PSP** do not see the dropdown – they are locked to their portfolio.
- When you switch, the current page reloads its data for the new selection.

---

## 4. Creating and configuring PSP projects

Go to **Projects → Add Project** (or edit a project in **Project Configuration**).

| Your access | What happens |
|---|---|
| PSP only | The project is automatically created as a **PSP project**. No choice is shown. |
| Utility only | The project is automatically created as a Utility project. |
| Both | A **"PSP project"** checkbox is shown. Tick it for a PSP project. |

PSP specifics:

- The **Taken / Installation type** field is **hidden** for PSP projects (it does not apply). In the project list and cards it may still show "N/A".
- The PSP checkbox on an existing project can be changed by users who have both accesses.
- A project can be linked to an approval flow (see section 5). This is done from the flow itself, not from the project form.

---

## 5. Setting up a PSP approval flow

**Where:** *Settings → PSP approval flow* tab. (The tab is visible to users with PSP access. Creating/editing/deleting flows needs a **system approver** or superuser.)

### 5.1 What a flow is

A flow is a named, ordered list of **stages**. When someone changes a risk on a PSP project that uses this flow, the change goes through the stages in order. You can have **multiple flows** (for example "Assam PSP flow" and "Karnataka PSP flow") and attach different projects to each.

### 5.2 Creating a flow

1. Open **Settings → PSP approval flow**.
2. Click **Add flow**.
3. Enter a **Flow name** (must be unique).
4. Build the **sequence of stages**. For each stage fill in:
   - **Step Label** – e.g. "L1 – Project Head", "L2 – Business Head".
   - **Assigned Approver(s)** – one or more users (multi-select). Any one of them can approve that stage.
   - **SLA (Hrs)** – time expected for the stage to respond (default 24).
   - **TAT (Days)** – overall turnaround time for the stage (default 1).
5. **Add Approval Stage** adds another row. The **bin icon** removes a stage. **Drag the handle** on a row to reorder stages – the order is the approval order (first row = stage 1).
6. Tick the projects under **Projects using this flow** that should use this flow.
7. **Save**.

### 5.3 Rules the system enforces

- At least **one stage**, and **every stage needs at least one approver**.
- Approvers must have **PSP access**.
- **Risk Analysts can never be approvers.** They are hidden from the approver picker. (If an old flow already contains a Risk Analyst, they stay until that flow is re-saved.)
- A project can belong to **only one flow**. Selecting a project that is in another flow is rejected.
- Superusers can always act on any stage.

### 5.4 If a PSP project has no flow

If a PSP project is not linked to any flow (or the flow has no stage with approvers), it uses the **normal approval process** as for Utility projects. Set up a flow for every PSP project that needs multi-stage approval.

---

## 6. How a risk change moves through the flow

1. **A user edits a risk** on a PSP project (likelihood, impact, justification, mitigation, etc.), or requests a new risk. This creates an approval request.
2. The request goes to **Stage 1**. All Stage 1 approvers receive an **email notification** and an in-app notification.
3. The request appears in **Approvals** (and on the project's risk sheet) for Stage 1 approvers only. The risk shows an **"Awaiting <stage name>"** badge.
4. **Approvers of later stages cannot see the request yet.** It becomes visible to them only when it reaches their stage.
5. When a Stage 1 approver **approves**, the request moves to Stage 2 and the Stage 2 approvers are emailed. This repeats for each stage.
6. When the **last stage approves**, the change is applied to the risk.
7. If **any** approver **rejects**, the request ends there and the change is not applied (the requester is notified).
8. **Pending reminders** go to the approvers of the *current* stage only.

Other details:

- Users who are in a flow can open the Approvals page even if they have no other approval role.
- Superusers can approve or reject at any stage.
- Requesters can see the status of their own requests, including which stage it is waiting at.

---

## 7. Dashboard and KPIs

The dashboard and KPI cards use the **same metrics for both portfolios**, filtered by the selection in the top bar. Selecting **PSP** shows PSP projects only; selecting **Utility** shows Solar/Wind/Hybrid only.

---

## 8. Master Data

*Admin → Master Data* lists risk categories and sub-risks. A category that is used **only by PSP projects** carries a violet **PSP badge** next to its name (and "(PSP)" in the category dropdown), so Utility and PSP taxonomy can be told apart. A category used by any Utility project does not get the badge.

---

## 9. Importing monthly snapshots

**Where:** Project Configuration → **Import Monthly Snapshot**.

1. Choose the **month** and upload the Excel register.
2. Users with both accesses see a **"PSP projects only"** checkbox:
   - **Ticked** – only PSP projects are imported; new projects found in the file are created as PSP.
   - **Not ticked** – every project in the file is imported.
   - PSP-only users always import PSP; Utility-only users never import PSP.
3. **First import for a project:** if a project has no earlier monthly snapshot, the imported sheet also becomes its **live risk sheet** (it fully overwrites the live risks). Later imports only update history and the latest-month live values as before. The success message lists the projects that got this first-import treatment.

### 9.1 PSP register file format

PSP risk registers have one sheet per project and no Dashboard / taxonomy sheets. The importer recognises this automatically:

- Every sheet with a risk table (header row containing *Risk Category* and *Sub-Risk*) is imported as a **PSP project**; the project code is the **sheet name**.
- Columns are read from the header row, so layouts with or without the leading **S.No** column both work.
- Project name, stage, location, technology (capacity is read from e.g. "PSP 1360 MW") and the Next Review date are read from the labelled cells at the top of the sheet.
- Section rows (a category name with no sub-risk) define categories; new categories and sub-risks are created automatically.
- Uploading a PSP register under a **Utility-only** account imports nothing.

A sample file with dummy data is in `backend/risk/tests/fixtures/psp_register_dummy.xlsx`.

---

## 10. Quick checklist for setting up PSP on UAT

1. Deploy and run migrations (`python manage.py migrate` – migrations 0048 to 0051).
2. **Re-flag PSP projects.** The earlier PSP flag was removed in this release, so tick **PSP project** on each existing PSP project (or import the PSP register).
3. In **User Management**, tick **PSP access** (and untick Utility if appropriate) for each PSP user.
4. Make sure the people who will approve have PSP access and are **not Risk Analysts**.
5. In **Settings → PSP approval flow**, create the flow(s), stages and approvers, and attach the projects.
6. Make a test change on a PSP project and confirm: Stage 1 gets the email, Stage 2 cannot see it, approving moves it forward, and the last approval applies the change.

---

## 11. Known limitations

- **SLA / TAT** values are stored and shown but not yet enforced (no automatic escalation or overdue alerts).
- **Audit logs** and the **daily digest email** are not yet split by portfolio.
- Risk Analysts are identified by the role name "Risk Analyst".
- Project list/cards still show "N/A" for Taken/Installation type on PSP projects.

## 12. Troubleshooting

| Problem | Likely cause |
|---|---|
| No Utility/PSP switcher in the top bar | The user has only one access type (by design). |
| User cannot see a project | Check the user's access checkboxes and assigned projects. |
| Approver is not offered in the flow | They lack PSP access, or they are a Risk Analyst. |
| "Project already in another flow" | A project can belong to one flow only; remove it from the other flow first. |
| Request goes through the normal approval, not stages | The project has no flow, or its flow has no stage with approvers. |
| PSP register imports nothing | Account is Utility-only, or the sheet has no header row with *Risk Category* / *Sub-Risk*. |
