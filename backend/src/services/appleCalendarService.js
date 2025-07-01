const axios = require('axios');

const APPLE_CALENDAR_API_URL = 'https://calendars.icloud.com/';

const appleCalendarService = {
    syncWithAppleCalendar: async (events, userCredentials) => {
        try {
            const response = await axios.post(`${APPLE_CALENDAR_API_URL}/sync`, {
                events,
                userCredentials
            });
            return response.data;
        } catch (error) {
            console.error('Error syncing with Apple Calendar:', error);
            throw new Error('Failed to sync with Apple Calendar');
        }
    },

    generateAppleCalendarLink: (events) => {
        const icsContent = generateICSContent(events);
        const encodedUri = encodeURI(`data:text/calendar;charset=utf-8,${icsContent}`);
        return encodedUri;
    }
};

const generateICSContent = (events) => {
    let ics = 'BEGIN:VCALENDAR\nVERSION:2.0\n';
    events.forEach(event => {
        ics += `BEGIN:VEVENT\n`;
        ics += `SUMMARY:${event.title}\n`;
        ics += `DTSTART:${event.start}\n`;
        ics += `DTEND:${event.end}\n`;
        ics += `DESCRIPTION:${event.description}\n`;
        ics += `LOCATION:${event.location}\n`;
        ics += `END:VEVENT\n`;
    });
    ics += 'END:VCALENDAR';
    return ics;
};

module.exports = appleCalendarService;