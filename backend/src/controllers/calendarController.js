const Calendar = require('../models/Calendar');
const Event = require('../models/Event');
const icsGenerator = require('../services/icsGenerator');

// Get all events
exports.getAllEvents = async (req, res) => {
    try {
        const userId = req.user.id; // Assuming user info is attached by middleware
        const events = await Event.findAll({ where: { userId } });
        res.json(events);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching events', error });
    }
};

// Create a new event
exports.createEvent = async (req, res) => {
    const { title, date, sport, championship } = req.body;
    const userId = req.user.id; // Assuming user info is attached by middleware
    
    try {
        const newEvent = await Event.create({ 
            title, 
            date, 
            sport, 
            championship, 
            userId 
        });
        res.status(201).json(newEvent);
    } catch (error) {
        res.status(400).json({ message: 'Error creating event', error });
    }
};

// Update an event
exports.updateEvent = async (req, res) => {
    const { id } = req.params;
    const userId = req.user.id;
    
    try {
        const event = await Event.findOne({
            where: { id, userId }
        });
        
        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }
        
        // Update event fields
        Object.assign(event, req.body);
        await event.save();
        
        res.json(event);
    } catch (error) {
        res.status(500).json({ message: 'Error updating event', error });
    }
};

// Delete an event
exports.deleteEvent = async (req, res) => {
    const { id } = req.params;
    const userId = req.user.id;
    
    try {
        const event = await Event.findOne({
            where: { id, userId }
        });
        
        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }
        
        await event.destroy();
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Error deleting event', error });
    }
};

// Export events as ICS
exports.exportEventsAsICS = async (req, res) => {
    const userId = req.user.id;
    
    try {
        const events = await Event.findAll({
            where: { userId }
        });
        
        const icsFile = icsGenerator.generateICS(events);
        res.setHeader('Content-Type', 'text/calendar');
        res.setHeader('Content-Disposition', 'attachment; filename=calendar.ics');
        res.send(icsFile);
    } catch (error) {
        res.status(500).json({ message: 'Error exporting events', error });
    }
};

// Sync with Google Calendar
exports.syncWithGoogleCalendar = async (req, res) => {
    try {
        // Implement Google Calendar synchronization
        res.json({ message: 'Google Calendar sync initiated' });
    } catch (error) {
        res.status(500).json({ message: 'Error syncing with Google Calendar', error });
    }
};

// Sync with Apple Calendar
exports.syncWithAppleCalendar = async (req, res) => {
    try {
        // Implement Apple Calendar synchronization
        res.json({ message: 'Apple Calendar sync initiated' });
    } catch (error) {
        res.status(500).json({ message: 'Error syncing with Apple Calendar', error });
    }
};