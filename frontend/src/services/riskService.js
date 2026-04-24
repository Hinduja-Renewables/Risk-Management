import axios from 'axios';

const API_URL = '/api';

export const fetchRisks = async () => {
  const response = await axios.get(`${API_URL}/risks/`);
  return response.data;
};

export const fetchProjects = async () => {
  const response = await axios.get(`${API_URL}/projects/`);
  return response.data;
};

export const createRisk = async (data) => {
  const response = await axios.post(`${API_URL}/risks/`, data);
  return response.data;
};

export const updateRisk = async (id, data) => {
  const response = await axios.put(`${API_URL}/risks/${id}/`, data);
  return response.data;
};

export const deleteRisk = async (id) => {
  const response = await axios.delete(`${API_URL}/risks/${id}/`);
  return response.data;
};
