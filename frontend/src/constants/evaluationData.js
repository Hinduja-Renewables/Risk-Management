/**
 * Job Evaluation Data Constants
 * Extracted from: JE - Digital Team.xlsx, Questionaire for Job Evaluation.docx, Scope Doc
 */

// ─── Dimension & Sub-Dimension Structure ────────────────────────────────────

export const DIMENSIONS = [
  {
    key: 'economic_impact',
    label: 'Economic Impact',
    weight: 0.30,
    color: '#1e40af',       // dark mode / accent
    colorLight: '#3b82f6',  // light mode
    subDimensions: [
      { key: 'capital_spending_authority', label: 'Capital Spending Authority', weight: 0.08 },
      { key: 'operating_value_control',   label: 'Operating Value Control',   weight: 0.08 },
      { key: 'risk_authority',            label: 'Risk Authority',            weight: 0.07 },
      { key: 'asset_value_influence',     label: 'Asset Value Influence',     weight: 0.07 },
    ],
  },
  {
    key: 'strategic_impact',
    label: 'Strategic Impact',
    weight: 0.30,
    color: '#7c3aed',
    colorLight: '#8b5cf6',
    subDimensions: [
      { key: 'financial',            label: 'Financial',            weight: 0.08 },
      { key: 'strategic',            label: 'Strategic',            weight: 0.08 },
      { key: 'ambiguity_dealing',    label: 'Ambiguity Dealing',    weight: 0.07 },
      { key: 'time_horizon_impact',  label: 'Time Horizon of Impact', weight: 0.07 },
    ],
  },
  {
    key: 'organizational_impact',
    label: 'Organizational Impact',
    weight: 0.20,
    color: '#0d9488',
    colorLight: '#14b8a6',
    subDimensions: [
      { key: 'direct_span',                 label: 'Direct Span',                 weight: 0.05 },
      { key: 'indirect_workforce_influence', label: 'Indirect Workforce Influence', weight: 0.05 },
      { key: 'cross_functional_dependency',  label: 'Cross-Functional Dependency',  weight: 0.05 },
      { key: 'geographic_asset_scope',       label: 'Geographic/Asset Scope',       weight: 0.05 },
    ],
  },
  {
    key: 'domain_expertise',
    label: 'Domain Expertise',
    weight: 0.20,
    color: '#dc2626',
    colorLight: '#f97316',
    subDimensions: [
      { key: 'renewable_technical_depth',    label: 'Renewable Technical Depth',    weight: 0.05 },
      { key: 'regulatory_policy_expertise',  label: 'Regulatory & Policy Expertise', weight: 0.05 },
      { key: 'commercial_expertise',         label: 'Commercial Expertise',         weight: 0.05 },
      { key: 'market_scarcity',              label: 'Market Scarcity',              weight: 0.05 },
    ],
  },
];

// ─── Flat list of all sub-dimensions for iteration ──────────────────────────

export const ALL_SUB_DIMENSIONS = DIMENSIONS.flatMap((dim) =>
  dim.subDimensions.map((sub) => ({
    ...sub,
    dimensionKey: dim.key,
    dimensionLabel: dim.label,
    dimensionColor: dim.color,
    dimensionColorLight: dim.colorLight,
  })),
);

// ─── Score Range Table (from Excel "Score Range" sheet) ─────────────────────

export const SCORE_RANGES = [
  { band: '1a', min: 95.5,  max: 100,      median: 98 },
  { band: '1b', min: 92,    max: 95.49999,  median: 95 },
  { band: '1c', min: 88,    max: 91.99999,  median: 90 },
  { band: '1d', min: 81.5,  max: 87.99999,  median: 84 },
  { band: '2a', min: 75,    max: 81.49999,  median: 78 },
  { band: '2b', min: 70,    max: 74.99999,  median: 73 },
  { band: '2c', min: 65,    max: 69.99999,  median: 67 },
  { band: '3a', min: 58,    max: 64.99999,  median: 61 },
  { band: '3b', min: 50,    max: 57.9,      median: 54 },
  { band: '3c', min: 44,    max: 49.99999,  median: 47 },
  { band: '3d', min: 38,    max: 43.99999,  median: 41 },
  { band: '4a', min: 32,    max: 37.99999,  median: 35 },
  { band: '4b', min: 26,    max: 31.99999,  median: 29 },
  { band: '4c', min: 20,    max: 25.99999,  median: 24 },
];

// ─── Score Mapping (Grade → JE Banding → Designation) ───────────────────────

export const SCORE_MAPPING = [
  { grade: '1a', banding: 1,  designation: 'CEO' },
  { grade: '1b', banding: 2,  designation: 'President' },
  { grade: '1c', banding: 3,  designation: 'VP' },
  { grade: '1d', banding: 4,  designation: 'AVP' },
  { grade: '2a', banding: 5,  designation: 'GM' },
  { grade: '2b', banding: 6,  designation: 'DGM' },
  { grade: '2c', banding: 7,  designation: 'AGM' },
  { grade: '3a', banding: 8,  designation: 'Sr. Manager' },
  { grade: '3b', banding: 9,  designation: 'Manager' },
  { grade: '3c', banding: 10, designation: 'Deputy Manager' },
  { grade: '3d', banding: 11, designation: 'Assistant Manager' },
  { grade: '4a', banding: 12, designation: 'Sr. Executive/Sr. Engineer' },
  { grade: '4b', banding: 13, designation: 'Exe/Engg' },
  { grade: '4c', banding: 14, designation: 'Jr. Executive/Jr. Engineer' },
  { grade: '4d', banding: 15, designation: 'Admin' },
  { grade: '5a', banding: 16, designation: 'Trainee' },
  { grade: '5b', banding: 17, designation: 'Trainee' },
  { grade: '5c', banding: 18, designation: 'Trainee' },
];

// ─── Grade Options for Dropdowns ────────────────────────────────────────────

export const GRADE_OPTIONS = SCORE_MAPPING.map((m) => m.grade);

// ─── Department (Function) List from Excel ──────────────────────────────────

export const DEPARTMENTS = [
  'Finance',
  'HR',
  'Engineering',
  'Operations and Maintenance',
  'Business Development',
  'Land',
  'Projects',
  'IT',
  'Legal',
  'Corporate Strategy',
  'HSE',
  'Admin',
  'Procurement',
];

// ─── Questionnaire Data (from Questionaire for Job Evaluation.docx) ─────────

export const QUESTIONNAIRE = {
  capital_spending_authority: {
    questions: [
      'What is the maximum CAPEX amount this role can approve independently?',
      'Does the role approve investments, recommend them, or only execute approved budgets?',
      'What types of capital decisions does the role influence? (EPC contracts, turbine procurement, land acquisition, transmission infrastructure etc.)',
      'Does the role control project budgets or only operate within allocated budgets?',
    ],
    evidence: ['Approval matrix', 'Project budgets', 'Procurement thresholds'],
    scoring: [
      { score: 1, description: 'Role has no CAPEX authority. Only executes tasks within approved budgets.' },
      { score: 2, description: 'Role can recommend or influence small capital purchases but cannot approve them.' },
      { score: 3, description: 'Role can recommend or approve moderate CAPEX decisions within a project or function.' },
      { score: 4, description: 'Role can approve major capital packages or project-level investments.' },
      { score: 5, description: 'Role has authority or decisive influence over large project or portfolio-level capital investments.' },
    ],
  },
  operating_value_control: {
    questions: [
      'Does this role influence revenue (generation, sales)? What is the approximate value of these assets?',
      'Does it control cost (OPEX, procurement, efficiency)?',
      'Does poor performance directly reduce EBITDA?',
    ],
    scoring: [
      { score: 1, description: 'No measurable financial impact.' },
      { score: 2, description: 'Indirect contribution.' },
      { score: 3, description: 'Impacts cost/revenue at project level.' },
      { score: 4, description: 'Drives multi-project performance.' },
      { score: 5, description: 'Drives enterprise financial performance.' },
    ],
  },
  risk_authority: {
    questions: [
      'What financial or operational risks can this role expose the company to?',
      'Does the role make decisions that affect: contractual risk, safety risk, regulatory risk, financial risk?',
      'What is the largest potential loss scenario linked to decisions made in this role?',
      'Does the role approve contracts or risk mitigation frameworks?',
    ],
    scoring: [
      { score: 1, description: 'Minimal risk exposure. Decisions closely supervised.' },
      { score: 2, description: 'Limited operational risk within a team or small project.' },
      { score: 3, description: 'Moderate project-level risk exposure (contracts, safety, cost).' },
      { score: 4, description: 'High risk exposure across multiple projects or operations.' },
      { score: 5, description: 'Enterprise-level risk exposure affecting company financial performance or compliance.' },
    ],
  },
  asset_value_influence: {
    questions: [
      'Does this role impact generation / uptime / design?',
      'Does it influence asset economics or returns?',
      'What happens to asset performance if this role fails?',
      'Does the role influence: design choices, project layout, technology selection, generation efficiency?',
      'If this role performs poorly, how would it affect the economics of projects?',
    ],
    scoring: [
      { score: 1, description: 'Minimal influence on asset performance or value.' },
      { score: 2, description: 'Indirect support.' },
      { score: 3, description: 'Influences design or operational efficiency for specific projects.' },
      { score: 4, description: 'Significant influence on asset economics across multiple projects.' },
      { score: 5, description: 'Critical influence on long-term portfolio asset performance or returns.' },
    ],
  },
  financial: {
    questions: [
      'Does the role contribute to financial decision making?',
      'Does it involve investment opportunities?',
    ],
    scoring: [
      { score: 1, description: 'No financial input.' },
      { score: 2, description: 'Provides operational inputs or data.' },
      { score: 3, description: 'Analytical inputs.' },
      { score: 4, description: 'Influences financial decisions.' },
      { score: 5, description: 'Defines company financial strategy or major investment direction.' },
    ],
  },
  strategic: {
    questions: [
      'Does the role influence portfolio or market decisions?',
      'Is it involved in long-term planning?',
      'Does it define vs execute strategy?',
    ],
    scoring: [
      { score: 1, description: 'Executes only.' },
      { score: 2, description: 'Provides inputs.' },
      { score: 3, description: 'Shapes functional strategy.' },
      { score: 4, description: 'Influences enterprise direction.' },
      { score: 5, description: 'Defines company strategy.' },
    ],
  },
  ambiguity_dealing: {
    questions: [
      'Are decisions clearly defined or ambiguous?',
      'Does the role balance trade-offs (cost vs time vs risk)?',
      'Are there no clear right answers?',
    ],
    scoring: [
      { score: 1, description: 'Routine work. No ambiguity.' },
      { score: 2, description: 'Some judgement required.' },
      { score: 3, description: 'Moderate problem solving.' },
      { score: 4, description: 'High ambiguity.' },
      { score: 5, description: 'Constant trade-offs with no clear answers.' },
    ],
  },
  time_horizon_impact: {
    questions: [
      'How long do decisions impact business?',
      'Are outcomes reversible?',
    ],
    scoring: [
      { score: 1, description: '< 1 year.' },
      { score: 2, description: '1–2 years.' },
      { score: 3, description: '2–3 years.' },
      { score: 4, description: '3–5 years.' },
      { score: 5, description: '5+ years.' },
    ],
  },
  direct_span: {
    questions: [
      'How many people report directly and indirectly to this role?',
      'What levels do they belong to?',
    ],
    scoring: [
      { score: 1, description: 'No direct reports.' },
      { score: 2, description: 'Small team.' },
      { score: 3, description: 'Medium team.' },
      { score: 4, description: 'Large multi-team structure.' },
      { score: 5, description: 'Organization-wide leadership responsibility.' },
    ],
  },
  indirect_workforce_influence: {
    questions: [
      'How many people depend on this role without reporting?',
      'How many teams rely on this role?',
      'How many external stakeholders depend on this role?',
    ],
    scoring: [
      { score: 1, description: 'Minimal operational impact.' },
      { score: 2, description: 'Minor efficiency loss.' },
      { score: 3, description: 'Moderate operational delays.' },
      { score: 4, description: 'Major operational disruption.' },
      { score: 5, description: 'Business continuity risk.' },
    ],
  },
  cross_functional_dependency: {
    questions: [
      'Which functions depend on this role for their work?',
      'Does this role coordinate across other teams?',
      'Would projects stall if this role stopped functioning?',
    ],
    scoring: [
      { score: 1, description: 'Limited internal coordination.' },
      { score: 2, description: 'Works mainly within one function.' },
      { score: 3, description: 'Coordinates with multiple functions.' },
      { score: 4, description: 'Critical cross-functional integration role.' },
      { score: 5, description: 'Central coordinating role across the organization.' },
    ],
  },
  geographic_asset_scope: {
    questions: [
      'Does this role operate across: single project, multiple sites, multiple states?',
    ],
    scoring: [
      { score: 1, description: 'Single location.' },
      { score: 2, description: 'Multiple sites in one region.' },
      { score: 3, description: 'Multiple states.' },
      { score: 4, description: 'National scope.' },
      { score: 5, description: 'Opportunity to expand internationally.' },
    ],
  },
  renewable_technical_depth: {
    questions: [
      'How deep is renewable-specific knowledge?',
      'Is it transferable from other industries?',
    ],
    scoring: [
      { score: 1, description: 'Generic knowledge.' },
      { score: 2, description: 'Basic Domain Knowledge.' },
      { score: 3, description: 'Industry Specific Knowledge.' },
      { score: 4, description: 'Deep Technical Expertise.' },
      { score: 5, description: 'Niche.' },
    ],
  },
  regulatory_policy_expertise: {
    questions: [
      'Any regulatory knowledge required?',
    ],
    scoring: [
      { score: 1, description: 'None.' },
      { score: 2, description: 'Basic Compliance.' },
      { score: 3, description: 'Regular Interaction.' },
      { score: 4, description: 'High Regulatory Exposure.' },
      { score: 5, description: 'Owns Regulatory Framework.' },
    ],
  },
  commercial_expertise: {
    questions: [
      'Does the role handle contracts, pricing, negotiations?',
    ],
    scoring: [
      { score: 1, description: 'None.' },
      { score: 2, description: 'Basic Understanding.' },
      { score: 3, description: 'Supports Commercial Decisions.' },
      { score: 4, description: 'Leads Negotiations.' },
      { score: 5, description: 'Owns Commercial Strategy.' },
    ],
  },
  market_scarcity: {
    questions: [
      'Is the skill set required for this role rare in the industry?',
      'What type of experience is required?',
      'Is external hiring difficult?',
    ],
    scoring: [
      { score: 1, description: 'Skills widely available.' },
      { score: 2, description: 'Some specialization required.' },
      { score: 3, description: 'Industry specific experience required.' },
      { score: 4, description: 'Rare expertise required.' },
      { score: 5, description: 'Extremely scarce expertise critical to company.' },
    ],
  },
};

// ─── Scoring Engine Helpers ─────────────────────────────────────────────────

export const calcWeightedScore = (score, weight) =>
  score > 0 ? (score / 5) * (weight * 100) : 0;

/**
 * Calculate total score from a scores map: { subDimensionKey: score(1-5) }
 */
export const calcTotalScore = (scoresMap, customWeights = null) => {
  let total = 0;
  for (const dim of DIMENSIONS) {
    for (const sub of dim.subDimensions) {
      const score = scoresMap[sub.key] || 0;
      const weight = (customWeights && customWeights[sub.key] !== undefined) 
        ? customWeights[sub.key] 
        : sub.weight;
      total += calcWeightedScore(score, weight);
    }
  }
  return Math.round(total * 100) / 100;
};

/**
 * Calculate dimension subtotal from a scores map.
 */
export const calcDimensionScore = (dimensionKey, scoresMap, customWeights = null) => {
  const dim = DIMENSIONS.find((d) => d.key === dimensionKey);
  if (!dim) return 0;
  let total = 0;
  for (const sub of dim.subDimensions) {
    const score = scoresMap[sub.key] || 0;
    const weight = (customWeights && customWeights[sub.key] !== undefined) 
      ? customWeights[sub.key] 
      : sub.weight;
    total += calcWeightedScore(score, weight);
  }
  return Math.round(total * 100) / 100;
};

/**
 * Calculate maximum possible score for a dimension.
 */
export const calcDimensionMax = (dimensionKey, customWeights = null) => {
  const dim = DIMENSIONS.find((d) => d.key === dimensionKey);
  if (!dim) return 0;
  return dim.subDimensions.reduce((sum, sub) => {
    const weight = (customWeights && customWeights[sub.key] !== undefined) 
      ? customWeights[sub.key] 
      : sub.weight;
    return sum + weight * 100;
  }, 0);
};

/**
 * Suggest a grade band based on total score.
 */
export const suggestGrade = (totalScore) => {
  for (const range of SCORE_RANGES) {
    if (totalScore >= range.min && totalScore <= range.max) {
      return range.band;
    }
  }
  // Below minimum range
  if (totalScore < 20) return '4c';
  if (totalScore >= 100) return '1a';
  return null;
};

/**
 * Calculate the delta (number of grades) between two grades.
 * Negative = suggested is higher, Positive = suggested is lower.
 */
export const calcGradeDelta = (currentGrade, suggestedGrade) => {
  const currentIdx = SCORE_MAPPING.findIndex((m) => m.grade === currentGrade);
  const suggestedIdx = SCORE_MAPPING.findIndex((m) => m.grade === suggestedGrade);
  if (currentIdx === -1 || suggestedIdx === -1) return 0;
  return currentIdx - suggestedIdx;
};

/**
 * Suggest a designation based on grade.
 */
export const suggestDesignation = (grade) => {
  const match = SCORE_MAPPING.find((m) => m.grade === grade);
  return match ? match.designation : '';
};
