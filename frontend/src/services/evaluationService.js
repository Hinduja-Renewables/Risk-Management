const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

const getHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

// ─── Mock Data (used until Django backend is wired) ─────────────────────────

const MOCK_EVALUATIONS = [
  { id: 1, employeeId: 40003, employeeName: 'Pravin Gadhire', designation: 'Manager', currentGrade: '3b', department: 'Finance', role: 'Accountant', isEqual: true, suggestedGrade: '3b', delta: 0, totalScore: 53.8, scores: { capital_spending_authority: 2, operating_value_control: 2, risk_authority: 3, asset_value_influence: 3, financial: 3, strategic: 2, ambiguity_dealing: 3, time_horizon_impact: 2, direct_span: 2, indirect_workforce_influence: 3, cross_functional_dependency: 4, geographic_asset_scope: 2, renewable_technical_depth: 2, regulatory_policy_expertise: 4, commercial_expertise: 4, market_scarcity: 3 }, createdAt: '2026-03-15T10:00:00Z' },
  { id: 2, employeeId: 40009, employeeName: 'Rohit Kumar', designation: 'DGM', currentGrade: '2b', department: 'Engineering', role: 'Head of Design Engineering', isEqual: true, suggestedGrade: '2b', delta: 0, totalScore: 71.6, scores: { capital_spending_authority: 3, operating_value_control: 4, risk_authority: 4, asset_value_influence: 4, financial: 3, strategic: 4, ambiguity_dealing: 4, time_horizon_impact: 4, direct_span: 3, indirect_workforce_influence: 4, cross_functional_dependency: 4, geographic_asset_scope: 3, renewable_technical_depth: 4, regulatory_policy_expertise: 3, commercial_expertise: 3, market_scarcity: 4 }, createdAt: '2026-03-16T11:00:00Z' },
  { id: 3, employeeId: 40015, employeeName: 'Sandeep Kothiyal', designation: 'AGM', currentGrade: '2c', department: 'Projects', role: 'Project Head', isEqual: false, suggestedGrade: '2b', delta: 1, totalScore: 72.8, scores: { capital_spending_authority: 4, operating_value_control: 4, risk_authority: 4, asset_value_influence: 4, financial: 3, strategic: 4, ambiguity_dealing: 4, time_horizon_impact: 4, direct_span: 4, indirect_workforce_influence: 4, cross_functional_dependency: 4, geographic_asset_scope: 3, renewable_technical_depth: 4, regulatory_policy_expertise: 3, commercial_expertise: 3, market_scarcity: 4 }, createdAt: '2026-03-17T09:30:00Z' },
  { id: 4, employeeId: 40023, employeeName: 'Ritu Agarwal', designation: 'Manager', currentGrade: '3b', department: 'HR', role: 'HR Manager', isEqual: false, suggestedGrade: '3a', delta: 1, totalScore: 58.4, scores: { capital_spending_authority: 1, operating_value_control: 2, risk_authority: 3, asset_value_influence: 2, financial: 2, strategic: 3, ambiguity_dealing: 4, time_horizon_impact: 3, direct_span: 3, indirect_workforce_influence: 4, cross_functional_dependency: 4, geographic_asset_scope: 3, renewable_technical_depth: 1, regulatory_policy_expertise: 4, commercial_expertise: 3, market_scarcity: 3 }, createdAt: '2026-03-18T14:00:00Z' },
  { id: 5, employeeId: 40042, employeeName: 'Manish Narod', designation: 'Manager', currentGrade: '3b', department: 'Operations and Maintenance', role: 'Site Head - O&M', isEqual: false, suggestedGrade: '3a', delta: 1, totalScore: 60.4, scores: { capital_spending_authority: 2, operating_value_control: 3, risk_authority: 4, asset_value_influence: 3, financial: 2, strategic: 3, ambiguity_dealing: 3, time_horizon_impact: 3, direct_span: 4, indirect_workforce_influence: 3, cross_functional_dependency: 3, geographic_asset_scope: 4, renewable_technical_depth: 3, regulatory_policy_expertise: 3, commercial_expertise: 2, market_scarcity: 3 }, createdAt: '2026-03-19T08:00:00Z' },
  { id: 6, employeeId: 40055, employeeName: 'Arjun Deshmukh', designation: 'Deputy Manager', currentGrade: '3c', department: 'Business Development', role: 'BD Manager', isEqual: true, suggestedGrade: '3c', delta: 0, totalScore: 46.0, scores: { capital_spending_authority: 1, operating_value_control: 2, risk_authority: 2, asset_value_influence: 2, financial: 3, strategic: 3, ambiguity_dealing: 3, time_horizon_impact: 3, direct_span: 2, indirect_workforce_influence: 2, cross_functional_dependency: 3, geographic_asset_scope: 3, renewable_technical_depth: 2, regulatory_policy_expertise: 2, commercial_expertise: 3, market_scarcity: 3 }, createdAt: '2026-03-20T10:30:00Z' },
  { id: 7, employeeId: 40071, employeeName: 'Vikram Singh', designation: 'GM', currentGrade: '2a', department: 'Operations and Maintenance', role: 'National Head - O&M', isEqual: true, suggestedGrade: '2a', delta: 0, totalScore: 78.0, scores: { capital_spending_authority: 4, operating_value_control: 5, risk_authority: 4, asset_value_influence: 4, financial: 3, strategic: 4, ambiguity_dealing: 4, time_horizon_impact: 4, direct_span: 5, indirect_workforce_influence: 4, cross_functional_dependency: 4, geographic_asset_scope: 4, renewable_technical_depth: 4, regulatory_policy_expertise: 3, commercial_expertise: 3, market_scarcity: 4 }, createdAt: '2026-03-21T09:00:00Z' },
  { id: 8, employeeId: 40088, employeeName: 'Neha Joshi', designation: 'Sr. Executive/Sr. Engineer', currentGrade: '4a', department: 'Finance', role: 'Accounts Executive', isEqual: true, suggestedGrade: '4a', delta: 0, totalScore: 34.8, scores: { capital_spending_authority: 1, operating_value_control: 2, risk_authority: 2, asset_value_influence: 2, financial: 2, strategic: 1, ambiguity_dealing: 2, time_horizon_impact: 2, direct_span: 1, indirect_workforce_influence: 2, cross_functional_dependency: 2, geographic_asset_scope: 1, renewable_technical_depth: 1, regulatory_policy_expertise: 2, commercial_expertise: 2, market_scarcity: 2 }, createdAt: '2026-03-22T16:00:00Z' },
  { id: 9, employeeId: 40095, employeeName: 'Suresh Patel', designation: 'AGM', currentGrade: '2c', department: 'Land', role: 'Land Head', isEqual: true, suggestedGrade: '2c', delta: 0, totalScore: 66.8, scores: { capital_spending_authority: 3, operating_value_control: 3, risk_authority: 4, asset_value_influence: 3, financial: 3, strategic: 3, ambiguity_dealing: 4, time_horizon_impact: 4, direct_span: 3, indirect_workforce_influence: 3, cross_functional_dependency: 4, geographic_asset_scope: 4, renewable_technical_depth: 2, regulatory_policy_expertise: 4, commercial_expertise: 4, market_scarcity: 3 }, createdAt: '2026-03-23T11:30:00Z' },
  { id: 10, employeeId: 40112, employeeName: 'Deepak Menon', designation: 'Deputy Manager', currentGrade: '3c', department: 'Engineering', role: 'Design Engineer', isEqual: false, suggestedGrade: '3b', delta: 1, totalScore: 52.8, scores: { capital_spending_authority: 1, operating_value_control: 3, risk_authority: 3, asset_value_influence: 4, financial: 2, strategic: 2, ambiguity_dealing: 3, time_horizon_impact: 3, direct_span: 2, indirect_workforce_influence: 2, cross_functional_dependency: 3, geographic_asset_scope: 3, renewable_technical_depth: 4, regulatory_policy_expertise: 2, commercial_expertise: 2, market_scarcity: 4 }, createdAt: '2026-03-24T13:00:00Z' },
  { id: 11, employeeId: 40128, employeeName: 'Narendra Purilla', designation: 'AGM', currentGrade: '2c', department: 'Operations and Maintenance', role: 'Site Head - O&M', isEqual: false, suggestedGrade: '2b', delta: 1, totalScore: 70.0, scores: { capital_spending_authority: 2, operating_value_control: 5, risk_authority: 4, asset_value_influence: 5, financial: 3, strategic: 2, ambiguity_dealing: 4, time_horizon_impact: 4, direct_span: 4, indirect_workforce_influence: 3, cross_functional_dependency: 4, geographic_asset_scope: 2, renewable_technical_depth: 4, regulatory_policy_expertise: 3, commercial_expertise: 3, market_scarcity: 4 }, createdAt: '2026-03-25T08:45:00Z' },
  { id: 12, employeeId: 40151, employeeName: 'Wasim Mohd', designation: 'Sr. Executive/Sr. Engineer', currentGrade: '4a', department: 'Projects', role: 'Electrical Engineer', isEqual: true, suggestedGrade: '4a', delta: 0, totalScore: 34.8, scores: { capital_spending_authority: 1, operating_value_control: 2, risk_authority: 2, asset_value_influence: 2, financial: 2, strategic: 1, ambiguity_dealing: 2, time_horizon_impact: 2, direct_span: 1, indirect_workforce_influence: 1, cross_functional_dependency: 2, geographic_asset_scope: 2, renewable_technical_depth: 2, regulatory_policy_expertise: 2, commercial_expertise: 2, market_scarcity: 2 }, createdAt: '2026-03-26T15:00:00Z' },
];

// ─── API Methods ────────────────────────────────────────────────────────────

export const fetchEvaluations = async () => {
  try {
    const res = await fetch(`${API_URL}/evaluations/`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return MOCK_EVALUATIONS;
  }
};

export const fetchEvaluation = async (id) => {
  try {
    const res = await fetch(`${API_URL}/evaluations/${id}/`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return MOCK_EVALUATIONS.find((e) => e.id === Number(id)) || null;
  }
};

export const createEvaluation = async (data) => {
  try {
    const res = await fetch(`${API_URL}/evaluations/`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    // Mock: return with generated id
    return { ...data, id: Date.now(), createdAt: new Date().toISOString() };
  }
};

export const updateEvaluation = async (id, data) => {
  try {
    const res = await fetch(`${API_URL}/evaluations/${id}/`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return { ...data, id };
  }
};

export const deleteEvaluation = async (id, password) => {
  const res = await fetch(`${API_URL}/evaluations/${id}/delete_evaluation/`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ password }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Failed to delete evaluation');
  }
  return await res.json();
};

export const fetchDashboardStats = async () => {
  try {
    const res = await fetch(`${API_URL}/evaluations/stats/`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return buildMockStats();
  }
};

export const fetchMetrics = async () => {
  try {
    const res = await fetch(`${API_URL}/evaluations/metrics/`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return buildMockMetrics();
  }
};

export const fetchAuditLogs = async () => {
  try {
    const res = await fetch(`${API_URL}/audit-logs/`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return [];
  }
};

// ─── Mock Stats Builders ────────────────────────────────────────────────────

function buildMockStats() {
  const evals = MOCK_EVALUATIONS;
  const totalRoles = evals.length; // Use actual length instead of hardcoded 182
  const evaluated = evals.length;
  const avgScore = Math.round(evals.reduce((s, e) => s + e.totalScore, 0) / evals.length * 10) / 10;
  const mismatches = evals.filter((e) => e.delta !== 0).length;

  // Score distribution buckets
  const scoreDistribution = [
    { range: '20-30', count: evals.filter((e) => e.totalScore >= 20 && e.totalScore < 30).length },
    { range: '30-40', count: evals.filter((e) => e.totalScore >= 30 && e.totalScore < 40).length },
    { range: '40-50', count: evals.filter((e) => e.totalScore >= 40 && e.totalScore < 50).length },
    { range: '50-60', count: evals.filter((e) => e.totalScore >= 50 && e.totalScore < 60).length },
    { range: '60-70', count: evals.filter((e) => e.totalScore >= 60 && e.totalScore < 70).length },
    { range: '70-80', count: evals.filter((e) => e.totalScore >= 70 && e.totalScore < 80).length },
    { range: '80-90', count: evals.filter((e) => e.totalScore >= 80 && e.totalScore < 90).length },
    { range: '90-100', count: evals.filter((e) => e.totalScore >= 90 && e.totalScore <= 100).length },
  ];

  // Department breakdown
  const deptMap = {};
  for (const e of evals) {
    deptMap[e.department] = (deptMap[e.department] || 0) + 1;
  }
  const departmentBreakdown = Object.entries(deptMap).map(([dept, count]) => ({ department: dept, count }));

  // Grade distribution
  const gradeMap = {};
  for (const e of evals) {
    gradeMap[e.suggestedGrade] = (gradeMap[e.suggestedGrade] || 0) + 1;
  }
  const gradeDistribution = Object.entries(gradeMap).map(([grade, count]) => ({ grade, count }));

  // Average dimension scores
  const dimKeys = ['economic_impact', 'strategic_impact', 'organizational_impact', 'domain_expertise'];
  const dimSubKeys = {
    economic_impact: ['capital_spending_authority', 'operating_value_control', 'risk_authority', 'asset_value_influence'],
    strategic_impact: ['financial', 'strategic', 'ambiguity_dealing', 'time_horizon_impact'],
    organizational_impact: ['direct_span', 'indirect_workforce_influence', 'cross_functional_dependency', 'geographic_asset_scope'],
    domain_expertise: ['renewable_technical_depth', 'regulatory_policy_expertise', 'commercial_expertise', 'market_scarcity'],
  };

  const dimensionAverages = dimKeys.map((dimKey) => {
    const subs = dimSubKeys[dimKey];
    const avg = evals.reduce((sum, e) => {
      const subAvg = subs.reduce((s, sk) => s + (e.scores?.[sk] || 0), 0) / subs.length;
      return sum + subAvg;
    }, 0) / evals.length;
    return { dimension: dimKey, average: Math.round(avg * 10) / 10 };
  });

  const recentEvaluations = evals.slice(-5).reverse();

  return {
    totalRoles,
    evaluated,
    avgScore,
    mismatchCount: mismatches,
    mismatchPercent: Math.round((mismatches / evaluated) * 100),
    completionPercent: Math.round((evaluated / totalRoles) * 100),
    scoreDistribution,
    departmentBreakdown,
    gradeDistribution,
    dimensionAverages,
    recentEvaluations,
  };
}

function buildMockMetrics() {
  const evals = MOCK_EVALUATIONS;
  const totalRoles = evals.length;
  const evaluated = evals.length;
  const highRisk = evals.filter((e) => Math.abs(e.delta) >= 2);

  // Department averages
  const deptScores = {};
  const deptCounts = {};
  for (const e of evals) {
    deptScores[e.department] = (deptScores[e.department] || 0) + e.totalScore;
    deptCounts[e.department] = (deptCounts[e.department] || 0) + 1;
  }
  const departmentAverages = Object.keys(deptScores).map((dept) => ({
    department: dept,
    avgScore: Math.round((deptScores[dept] / deptCounts[dept]) * 10) / 10,
    count: deptCounts[dept],
  }));

  return {
    totalRoles,
    evaluated,
    completionPercent: Math.round((evaluated / totalRoles) * 100),
    averageScore: Math.round(evals.reduce((s, e) => s + e.totalScore, 0) / evals.length * 10) / 10,
    highRiskRoles: highRisk,
    departmentAverages,
    mismatchByGrade: evals.filter((e) => e.delta !== 0).map((e) => ({
      employeeName: e.employeeName,
      currentGrade: e.currentGrade,
      suggestedGrade: e.suggestedGrade,
      delta: e.delta,
      totalScore: e.totalScore,
    })),
  };
}
