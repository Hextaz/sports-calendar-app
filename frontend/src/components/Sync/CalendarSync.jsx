import React from 'react';
import useCalendar from '../../hooks/useCalendar';
import useAuth from '../../hooks/useAuth';

const CalendarSync = () => {
    const { syncWithGoogle, syncWithApple } = useCalendar();
    const { user } = useAuth();

    // Le reste du code reste inchangé
    const handleGoogleSync = () => {
        if (user) {
            syncWithGoogle(user.id);
        } else {
            alert('Please log in to sync with Google Calendar.');
        }
    };

    const handleAppleSync = () => {
        if (user) {
            syncWithApple(user.id);
        } else {
            alert('Please log in to sync with Apple Calendar.');
        }
    };

    return (
        <div className="calendar-sync">
            <h2>Sync Your Calendar</h2>
            <button onClick={handleGoogleSync}>Sync with Google Calendar</button>
            <button onClick={handleAppleSync}>Sync with Apple Calendar</button>
        </div>
    );
};

export default CalendarSync;