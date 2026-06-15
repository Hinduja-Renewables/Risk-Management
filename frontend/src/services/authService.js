const API_URL = '/api';

export const loginWithPassword = async ({ username, password }) => {
  // For MVP, we'll mock a successful login if the backend isn't fully ready
  // or point to a standard DRF login if implemented.
  // In a real production app, this would be a POST to /api/auth/login/
  
  if (username === 'admin' && password === 'admin') {
    const user = {
      id: 1,
      username: 'admin',
      name: 'Admin User',
      groups: ['Control Group'],
      isCEO: true
    };
    return { user };
  }
  
  const user = {
    id: 2,
    username: username,
    name: username.charAt(0).toUpperCase() + username.slice(1),
    groups: [],
    isCEO: false
  };
  return { user };
};

export const logout = () => {
  localStorage.removeItem('token');
};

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

