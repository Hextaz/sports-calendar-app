import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000/api';

export const fetchSports = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/sports`);
        return response.data;
    } catch (error) {
        console.error('Error fetching sports:', error);
        throw error;
    }
};

export const fetchChampionships = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/championships`);
        return response.data;
    } catch (error) {
        console.error('Error fetching championships:', error);
        throw error;
    }
};

export const fetchTeams = async () => {
    try {
        const response = await axios.get(`${API_BASE_URL}/teams`);
        return response.data;
    } catch (error) {
        console.error('Error fetching teams:', error);
        throw error;
    }
};

export const fetchEvents = async (filters) => {
    try {
        const response = await axios.get(`${API_BASE_URL}/events`, { params: filters });
        return response.data;
    } catch (error) {
        console.error('Error fetching events:', error);
        throw error;
    }
};

export const exportCalendar = async (eventIds) => {
    try {
        const response = await axios.post(`${API_BASE_URL}/calendar/export`, { eventIds }, { responseType: 'blob' });
        return response.data;
    } catch (error) {
        console.error('Error exporting calendar:', error);
        throw error;
    }
};