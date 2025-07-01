import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { fetchChampionships } from '../../services/api';

const ChampionshipSelector = ({ selectedChampionship, onChampionshipChange }) => {
    const [championships, setChampionships] = useState([]);

    useEffect(() => {
        const loadChampionships = async () => {
            const data = await fetchChampionships();
            setChampionships(data);
        };

        loadChampionships();
    }, []);

    return (
        <div className="championship-selector">
            <label htmlFor="championship">Select Championship:</label>
            <select
                id="championship"
                value={selectedChampionship}
                onChange={(e) => onChampionshipChange(e.target.value)}
            >
                <option value="">All Championships</option>
                {championships.map((championship) => (
                    <option key={championship.id} value={championship.id}>
                        {championship.name}
                    </option>
                ))}
            </select>
        </div>
    );
};

ChampionshipSelector.propTypes = {
    selectedChampionship: PropTypes.string.isRequired,
    onChampionshipChange: PropTypes.func.isRequired,
};

export default ChampionshipSelector;