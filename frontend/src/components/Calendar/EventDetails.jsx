import React from 'react';

const EventDetails = ({ event }) => {
    if (!event) {
        return <div>Select an event to see the details.</div>;
    }

    return (
        <div className="event-details">
            <h2>{event.title}</h2>
            <p><strong>Date:</strong> {new Date(event.date).toLocaleString()}</p>
            <p><strong>Sport:</strong> {event.sport}</p>
            <p><strong>Championship:</strong> {event.championship}</p>
            <p><strong>Teams:</strong> {event.teams.join(' vs ')}</p>
            <p><strong>Description:</strong> {event.description}</p>
            <p><strong>Location:</strong> {event.location}</p>
        </div>
    );
};

export default EventDetails;