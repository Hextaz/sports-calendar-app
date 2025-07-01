const sportsDbService = require('../services/sportsDbService');

// Get all sports
exports.getAllSports = async (req, res) => {
    try {
        const sports = await sportsDbService.getAllSports();
        res.json(sports);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching sports data', error });
    }
};

// Get a specific sport by ID
exports.getSportById = async (req, res) => {
    const { id } = req.params;
    try {
        const sport = await sportsDbService.getSportById(id);
        if (!sport) {
            return res.status(404).json({ message: 'Sport not found' });
        }
        res.json(sport);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching sport', error });
    }
};

// Create a new sport
exports.createSport = async (req, res) => {
    try {
        const sport = await sportsDbService.createSport(req.body);
        res.status(201).json(sport);
    } catch (error) {
        res.status(500).json({ message: 'Error creating sport', error });
    }
};

// Update a sport
exports.updateSport = async (req, res) => {
    const { id } = req.params;
    try {
        const sport = await sportsDbService.updateSport(id, req.body);
        if (!sport) {
            return res.status(404).json({ message: 'Sport not found' });
        }
        res.json(sport);
    } catch (error) {
        res.status(500).json({ message: 'Error updating sport', error });
    }
};

// Delete a sport
exports.deleteSport = async (req, res) => {
    const { id } = req.params;
    try {
        const result = await sportsDbService.deleteSport(id);
        if (!result) {
            return res.status(404).json({ message: 'Sport not found' });
        }
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Error deleting sport', error });
    }
};