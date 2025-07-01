const ics = require('ics');

const generateICS = (events) => {
    const icsEvents = events.map(event => ({
        start: [event.startDate.getFullYear(), event.startDate.getMonth() + 1, event.startDate.getDate(), event.startDate.getHours(), event.startDate.getMinutes()],
        duration: { hours: event.duration.hours, minutes: event.duration.minutes },
        title: event.title,
        description: event.description,
        location: event.location,
        url: event.url,
        status: 'CONFIRMED',
        busyStatus: 'BUSY',
        categories: event.categories,
    }));

    const { error, value } = ics.createEvents(icsEvents);

    if (error) {
        throw new Error('Error generating ICS file: ' + error);
    }

    return value;
};

module.exports = {
    generateICS,
};