const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

const getHeaders = () => {
    const token = localStorage.getItem('token');
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
};

export const fetchUsers = async () => {
    const response = await fetch(`${API_URL}/auth/list`, {
        headers: getHeaders()
    });
    if (!response.ok) throw new Error('Failed to fetch users');
    return response.json();
};

export const createUser = async (userData) => {
    const response = await fetch(`${API_URL}/auth/create`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(userData)
    });
    if (!response.ok) {
        const errorData = await response.json();
        throw { response: { data: errorData } };
    }
    return response.json();
};

export const updateUser = async (id, userData) => {
    const response = await fetch(`${API_URL}/auth/update/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(userData)
    });
    if (!response.ok) {
        const errorData = await response.json();
        throw { response: { data: errorData } };
    }
    return response.json();
};

export const deleteUser = async (id) => {
    const response = await fetch(`${API_URL}/auth/delete/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
    });
    if (!response.ok) {
        const errorData = await response.json();
        throw { response: { data: errorData } };
    }
    return true;
};
