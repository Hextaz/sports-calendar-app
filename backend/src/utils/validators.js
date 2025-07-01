const { body, validationResult } = require('express-validator');

const validateEvent = [
    body('title').notEmpty().withMessage('Title is required'),
    body('date').isISO8601().withMessage('Date must be a valid ISO 8601 date'),
    body('sport').notEmpty().withMessage('Sport is required'),
    body('championship').notEmpty().withMessage('Championship is required'),
    body('team').notEmpty().withMessage('Team is required'),
];

const validateUser = [
    body('username').notEmpty().withMessage('Username is required'),
    body('email').isEmail().withMessage('Email must be valid'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
];

const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    next();
};

module.exports = {
    validateEvent,
    validateUser,
    validate,
};