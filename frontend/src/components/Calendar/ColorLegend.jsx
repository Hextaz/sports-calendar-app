import React from 'react';
import { getColorForSport, getSportList } from '../../utils/colorUtils';

const ColorLegend = ({ sportColors = {} }) => {
    // Utilise les couleurs de utils/colorUtils si aucune n'est fournie
    const colors = Object.keys(sportColors).length ? sportColors : 
        getSportList().reduce((acc, sport) => {
            acc[sport] = getColorForSport(sport);
            return acc;
        }, {});

    return (
        <div className="color-legend">
            <h3>Color Legend</h3>
            <ul>
                {Object.entries(colors).map(([sport, color]) => (
                    <li key={sport} style={{ color }}>
                        <span style={{ display: 'inline-block', width: '20px', height: '20px', backgroundColor: color, marginRight: '10px' }}></span>
                        {sport}
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default ColorLegend;