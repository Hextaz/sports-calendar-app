import React, { createContext, useState, useEffect } from 'react';
import { fetchSportsData } from '../hooks/useSportsData';

export const CalendarContext = createContext();

export const CalendarProvider = ({ children }) => {
    const [events, setEvents] = useState([]);
    const [selectedSport, setSelectedSport] = useState(null);
    const [selectedChampionship, setSelectedChampionship] = useState(null);
    const [selectedTeam, setSelectedTeam] = useState(null);
    const [sports, setSports] = useState([]);

    useEffect(() => {
        const loadSportsData = async () => {
            const data = await fetchSportsData();
            setSports(data);
        };
        loadSportsData();
    }, []);

    const filterEvents = () => {
        return events.filter(event => {
            const sportMatch = selectedSport ? event.sport === selectedSport : true;
            const championshipMatch = selectedChampionship ? event.championship === selectedChampionship : true;
            const teamMatch = selectedTeam ? event.team === selectedTeam : true;
            return sportMatch && championshipMatch && teamMatch;
        });
    };

    return (
        <CalendarContext.Provider value={{
            events,
            setEvents,
            selectedSport,
            setSelectedSport,
            selectedChampionship,
            setSelectedChampionship,
            selectedTeam,
            setSelectedTeam,
            sports,
            filterEvents
        }}>
            {children}
        </CalendarContext.Provider>
    );
};