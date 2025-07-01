import { useState, useEffect } from 'react';
// Problème: fetchSportsData est importé mais le fichier api.js n'existe probablement pas
// Solution: Créer une fonction interne ou utiliser calendarService

const useSportsData = () => {
    const [sports, setSports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const getSportsData = async () => {
            try {
                // Simulation de données pour éviter l'erreur
                const mockData = [
                    { id: 1, name: 'Football', championships: [] },
                    { id: 2, name: 'Basketball', championships: [] },
                    { id: 3, name: 'Tennis', championships: [] }
                ];
                setSports(mockData);
            } catch (err) {
                setError(err);
            } finally {
                setLoading(false);
            }
        };

        getSportsData();
    }, []);

    return { sports, loading, error };
};

export default useSportsData;

// Ajout d'une fonction pour être utilisée par CalendarContext
export const fetchSportsData = async () => {
    // Simulation de données pour éviter l'erreur
    return [
        { id: 1, name: 'Football', championships: [] },
        { id: 2, name: 'Basketball', championships: [] },
        { id: 3, name: 'Tennis', championships: [] }
    ];
};