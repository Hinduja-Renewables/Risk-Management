const API_URL = '/api';

export const getAzureAuthUrl = async () => {
  const response = await fetch(`${API_URL}/auth/azure-login/`);
  const data = await response.json();
  return data.auth_url;
};

export const loginWithAzure = async (code) => {
  const response = await fetch(`${API_URL}/auth/azure-login/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to login with Microsoft');
  }
  
  return await response.json();
};

export const forgotPassword = async (email) => {
  const response = await fetch(`${API_URL}/auth/forgot-password/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email }),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to request password reset link');
  }
  
  return await response.json();
};

export const validateResetToken = async (uid, token) => {
  const response = await fetch(`${API_URL}/auth/validate-reset-token/?uid=${encodeURIComponent(uid)}&token=${encodeURIComponent(token)}`);
  if (!response.ok) return false;
  const data = await response.json();
  return Boolean(data.valid);
};

export const resetPassword = async (uid, token, new_password) => {
  const response = await fetch(`${API_URL}/auth/reset-password/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid, token, new_password }),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to reset password');
  }
  
  return await response.json();
};

