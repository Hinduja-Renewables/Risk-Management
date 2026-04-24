const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

const getHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const fetchConfig = async (key) => {
  try {
    const res = await fetch(`${API_URL}/config/${key}/`, { headers: getHeaders() });
    if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error('Failed to fetch config');
    }
    return await res.json();
  } catch (error) {
    console.error('Error fetching config:', error);
    return null;
  }
};

export const updateConfig = async (key, value, password) => {
  const res = await fetch(`${API_URL}/config/${key}/`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ key, value, password }),
  });
  
  if (!res.ok) {
    const errorData = await res.json();
    throw new Error(errorData.error || 'Failed to update config');
  }
  
  return await res.json();
};
