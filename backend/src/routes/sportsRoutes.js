const express = require('express');
const router = express.Router();
const sportsController = require('../controllers/sportsController');

// Get all sports
router.get('/', sportsController.getAllSports);

// Get a specific sport by ID
router.get('/:id', sportsController.getSportById);

// Create a new sport
router.post('/', sportsController.createSport);

// Update a sport by ID
router.put('/:id', sportsController.updateSport);

// Delete a sport by ID
router.delete('/:id', sportsController.deleteSport);

module.exports = router;