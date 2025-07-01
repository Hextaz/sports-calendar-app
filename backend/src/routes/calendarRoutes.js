const express = require('express');
const router = express.Router();
const calendarController = require('../controllers/calendarController');

// Route to get all events
router.get('/events', calendarController.getAllEvents);

// Route to create a new event
router.post('/events', calendarController.createEvent);

// Route to update an event
router.put('/events/:id', calendarController.updateEvent);

// Route to delete an event
router.delete('/events/:id', calendarController.deleteEvent);

// Route to export events as .ics
router.get('/events/export', calendarController.exportEventsAsICS);

// Route to sync with Google Calendar
router.post('/events/sync/google', calendarController.syncWithGoogleCalendar);

// Route to sync with Apple Calendar
router.post('/events/sync/apple', calendarController.syncWithAppleCalendar);

module.exports = router;