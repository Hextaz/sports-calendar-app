const axios = require('axios');

const SPORTS_DB_API_URL = 'https://www.thesportsdb.com/api/v1/json/1/'; // Replace with your actual SportsDB API URL

const getSports = async () => {
    try {
        const response = await axios.get(`${SPORTS_DB_API_URL}all_sports.php`);
        return response.data.sports;
    } catch (error) {
        throw new Error('Error fetching sports data from SportsDB API');
    }
};

const getChampionshipsBySport = async (sportId) => {
    try {
        const response = await axios.get(`${SPORTS_DB_API_URL}all_leagues.php?sport=${sportId}`);
        return response.data.leagues;
    } catch (error) {
        throw new Error('Error fetching championships data from SportsDB API');
    }
};

const getTeamsByChampionship = async (championshipId) => {
    try {
        const response = await axios.get(`${SPORTS_DB_API_URL}lookup_all_teams.php?id=${championshipId}`);
        return response.data.teams;
    } catch (error) {
        throw new Error('Error fetching teams data from SportsDB API');
    }
};

module.exports = {
    getSports,
    getChampionshipsBySport,
    getTeamsByChampionship,
};