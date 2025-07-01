const { google } = require('googleapis');
const { OAuth2 } = google.auth;

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI;

const oauth2Client = new OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

const calendar = google.calendar('v3');

const setCredentials = (tokens) => {
    oauth2Client.setCredentials(tokens);
};

const createEvent = async (event) => {
    try {
        const response = await calendar.events.insert({
            auth: oauth2Client,
            calendarId: 'primary',
            resource: event,
        });
        return response.data;
    } catch (error) {
        throw new Error('Error creating event: ' + error.message);
    }
};

const listEvents = async () => {
    try {
        const response = await calendar.events.list({
            auth: oauth2Client,
            calendarId: 'primary',
            timeMin: new Date().toISOString(),
            maxResults: 10,
            singleEvents: true,
            orderBy: 'startTime',
        });
        return response.data.items;
    } catch (error) {
        throw new Error('Error listing events: ' + error.message);
    }
};

module.exports = {
    setCredentials,
    createEvent,
    listEvents,
};