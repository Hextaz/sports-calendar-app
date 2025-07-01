import React from 'react';
import useSportsData from '../../hooks/useSportsData';

const SportSelector = ({ selectedSport, onSportChange }) => {
    const { sports } = useSportsData();

    return (
        <div className="sport-selector">
            <label htmlFor="sport">Select Sport:</label>
            <select
                id="sport"
                value={selectedSport}
                onChange={(e) => onSportChange(e.target.value)}
            >
                <option value="">All Sports</option>
                {sports.map((sport) => (
                    <option key={sport.id} value={sport.name}>
                        {sport.name}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default SportSelector;