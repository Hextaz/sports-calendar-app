import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export const fetchCalendarEvents = async (filters) => {
    try {
        const response = await axios.get(`${API_URL}/calendar`, { params: filters });
        return response.data;
    } catch (error) {
        console.error('Error fetching calendar events:', error);
        throw error;
    }
};

export const createCalendarEvent = async (eventData) => {
    try {
        const response = await axios.post(`${API_URL}/calendar`, eventData);
        return response.data;
    } catch (error) {
        console.error('Error creating calendar event:', error);
        throw error;
    }
};

export const updateCalendarEvent = async (eventId, eventData) => {
    try {
        const response = await axios.put(`${API_URL}/calendar/${eventId}`, eventData);
        return response.data;
    } catch (error) {
        console.error('Error updating calendar event:', error);
        throw error;
    }
};

export const deleteCalendarEvent = async (eventId) => {
    try {
        const response = await axios.delete(`${API_URL}/calendar/${eventId}`);
        return response.data;
    } catch (error) {
        console.error('Error deleting calendar event:', error);
        throw error;
    }
};

export const exportToICS = async (eventId) => {
    try {
        const response = await axios.get(`${API_URL}/calendar/${eventId}/export`);
        return response.data;
    } catch (error) {
        console.error('Error exporting to ICS:', error);
        throw error;
    }
};

// Ajouter les fonctions de synchronisation manquantes
export const syncWithGoogleCalendar = async (userId) => {
    try {
        const response = await axios.post(`${API_URL}/calendar/sync/google`, { userId });
        return response.data;
    } catch (error) {
        console.error('Error syncing with Google Calendar:', error);
        throw error;
    }
};

export const syncWithAppleCalendar = async (userId) => {
    try {
        const response = await axios.post(`${API_URL}/calendar/sync/apple`, { userId });
        return response.data;
    } catch (error) {
        console.error('Error syncing with Apple Calendar:', error);
        throw error;
    }
};