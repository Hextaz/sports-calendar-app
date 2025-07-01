import React, { useEffect, useState } from 'react';
import { fetchTeams } from '../../services/api';

const TeamSelector = ({ onTeamSelect }) => {
    const [teams, setTeams] = useState([]);
    const [selectedTeam, setSelectedTeam] = useState('');

    useEffect(() => {
        const loadTeams = async () => {
            const teamsData = await fetchTeams();
            setTeams(teamsData);
        };
        loadTeams();
    }, []);

    const handleChange = (event) => {
        const team = event.target.value;
        setSelectedTeam(team);
        onTeamSelect(team);
    };

    return (
        <div className="team-selector">
            <label htmlFor="team-select">Select Team:</label>
            <select id="team-select" value={selectedTeam} onChange={handleChange}>
                <option value="">--Choose a team--</option>
                {teams.map((team) => (
                    <option key={team.id} value={team.name}>
                        {team.name}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default TeamSelector;