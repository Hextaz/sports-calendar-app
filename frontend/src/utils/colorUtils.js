const sportColors = {
    soccer: '#FF5733',
    basketball: '#33FF57',
    baseball: '#3357FF',
    tennis: '#F1C40F',
    rugby: '#8E44AD',
    cricket: '#E67E22',
    hockey: '#2ECC71',
    golf: '#1ABC9C',
    swimming: '#3498DB',
    athletics: '#9B59B6',
};

const getColorForSport = (sport) => {
    return sportColors[sport] || '#000000'; // Default to black if sport not found
};

const getSportList = () => {
    return Object.keys(sportColors);
};

export { getColorForSport, getSportList };