import React, { useContext } from 'react';
import { CalendarContext } from '../../context/CalendarContext';
import EventDetails from './EventDetails';
import ColorLegend from './ColorLegend';
import { getColorForSport, getSportList } from '../../utils/colorUtils';
import './CalendarView.css';

const CalendarView = () => {
    const { events, selectedSport } = useContext(CalendarContext);
    
    // Créer un objet de couleurs pour les sports
    const sportColors = getSportList().reduce((acc, sport) => {
        acc[sport] = getColorForSport(sport);
        return acc;
    }, {});
    
    const filteredEvents = selectedSport 
        ? events.filter(event => event.sport === selectedSport)
        : events;

    return (
        <div className="calendar-view">
            <ColorLegend sportColors={sportColors} />
            <div className="events">
                {filteredEvents.map(event => (
                    <div key={event.id} className={`event ${event.sport}`}>
                        <h3>{event.title}</h3>
                        <p>{event.date}</p>
                        <EventDetails event={event} />
                    </div>
                ))}
            </div>
        </div>
    );
};

export default CalendarView;