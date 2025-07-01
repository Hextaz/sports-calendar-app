const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate } = require('../middleware/auth');

// Route to get current user's profile
router.get('/profile', authenticate, (req, res) => {
    // Redirect to get user by ID with the authenticated user's ID
    req.params.id = req.user.id;
    userController.getUserById(req, res);
});

// Route to update current user's profile
router.put('/profile', authenticate, (req, res) => {
    // Redirect to update user with the authenticated user's ID
    req.params.id = req.user.id;
    userController.updateUser(req, res);
});

// Route to delete current user's account
router.delete('/account', authenticate, (req, res) => {
    // Redirect to delete user with the authenticated user's ID
    req.params.id = req.user.id;
    userController.deleteUser(req, res);
});

// Original routes that use IDs directly
router.get('/:id', userController.getUserById);
router.put('/:id', userController.updateUser);
router.delete('/:id', userController.deleteUser);
router.get('/', userController.getAllUsers);
router.post('/', userController.createUser);

module.exports = router;