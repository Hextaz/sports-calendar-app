import { useState, useEffect, useContext } from 'react';
import { CalendarContext } from '../context/CalendarContext';
import * as calendarService from '../services/calendarService';

const useCalendar = () => {
    const { events, setEvents } = useContext(CalendarContext);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchEvents = async () => {
            try {
                setLoading(true);
                const fetchedEvents = await calendarService.fetchCalendarEvents();
                setEvents(fetchedEvents);
            } catch (err) {
                setError(err);
            } finally {
                setLoading(false);
            }
        };

        fetchEvents();
    }, [setEvents]);

    const addEvent = async (event) => {
        try {
            const newEvent = await calendarService.createCalendarEvent(event);
            setEvents((prevEvents) => [...prevEvents, newEvent]);
        } catch (err) {
            setError(err);
        }
    };

    const removeEvent = async (eventId) => {
        try {
            await calendarService.deleteCalendarEvent(eventId);
            setEvents((prevEvents) => prevEvents.filter(event => event.id !== eventId));
        } catch (err) {
            setError(err);
        }
    };

    // Ajouter les fonctions de synchronisation manquantes
    const syncWithGoogle = async (userId) => {
        try {
            const response = await calendarService.syncWithGoogleCalendar(userId);
            return response;
        } catch (err) {
            setError(err);
            throw err;
        }
    };

    const syncWithApple = async (userId) => {
        try {
            const response = await calendarService.syncWithAppleCalendar(userId);
            return response;
        } catch (err) {
            setError(err);
            throw err;
        }
    };

    return { 
        events, 
        loading, 
        error, 
        addEvent, 
        removeEvent,
        syncWithGoogle,
        syncWithApple
    };
};

export default useCalendar;