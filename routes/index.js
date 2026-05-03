const express = require('express');
const router = express.Router();
const { upload } = require('../config/cloudinary');

const postController = require('../controllers/postController');
const jobsController = require('../controllers/JobsController');
const isAdmin = require('../middleware/isAdmin');
const isAlumni = require('../middleware/isAlumni');

const authController = require('../controllers/authController');
const userController = require('../controllers/userController');
const auth = require('../middleware/authMiddleware');
const adminController = require('../controllers/adminController');
const messageController = require('../controllers/messageController');
const notificationController = require('../controllers/notificationController');
const experienceController = require('../controllers/experienceController');
const connectionController = require('../controllers/connectionController');
const alumniSearchController = require('../controllers/alumniSearchController');
const { validateCreateMessage, validateGetMessages, validateMessageIdParam } = require('../middleware/messageValidators');
const { validateNotificationIdParam, validateGetNotifications } = require('../middleware/notificationValidators');

// Auth routes
router.post('/auth/signup', authController.signup);
router.get('/ping', (req, res) => {
  res.send('API WORKING');
});
router.get("/auth/me", auth, (req,res) => {
    res.status(200).json({success:true, user: req.user })
    
})

router.post('/auth/login', authController.login);
router.post('/auth/logout', authController.logout);
router.post('/auth/changePassword',auth, authController.changePassword);


// User routes
// GET /api/users/all - get all users (public)
// NOTE: register the explicit `/users/all` route before the parametrized
// `/users/:id` route so "all" isn't captured as an `:id` and incorrectly
// routed through the auth-protected handler.
router.get('/users/all', userController.getAllUsers);
// GET /api/users or /api/users/:id
router.get('/users/:id', auth, userController.getUser);

// PATCH update authenticated user's profile (partial updates)
router.patch('/users/me/profile', auth, userController.updateProfile);

// POST upload profile photo (multipart/form-data, field name: profilePhoto)
router.post('/users/me/profile/photo', auth, upload.single('profilePhoto'), userController.updateProfilePhoto);

// Post routes
// Create a post (multipart field name: image)
router.post('/posts', auth, upload.single('image'), postController.createPost);

// Get feed (jobs feed)
router.get('/posts/feed', auth, jobsController.getFeed);
// Get posts by user id or name

// Debug no-auth route for local testing. Call `/api/debug/posts/user/:id` to bypass auth.
router.get('/debug/posts/user/:id', postController.getUserPostNoAuth);

router.get('/posts/user/:idOrName', auth, postController.getUserPost);
// React to a post
router.post('/posts/:id/reaction', auth, postController.toggleReaction);
// Comment on a post

router.post('/posts/:id/comment', auth, postController.commentOnPost);
// Delete a post (owner or admin) — controller enforces ownership/admin
router.delete('/posts/:id', auth, postController.deletePost);

// Job routes
// Create job (alumni only)
router.post('/jobs', auth, isAlumni, upload.single('image'), jobsController.createJobPost);
// Apply to job (authenticated users) - accept resume file field `resume`

router.post('/jobs/:id/apply', auth, upload.single('resume'), jobsController.applyJob);
// List all jobs (public)
router.get('/jobs', jobsController.listAllJobs);

// List my posted jobs
router.get('/jobs/mine', auth, jobsController.getMyPostedJobs);
// Withdraw an application (applicant only)
router.delete('/jobs/applications/:id', auth, jobsController.withdrawApplication);

// Admin routes: ban/unban users
router.patch('/admin/users/:id/ban', auth, isAdmin, adminController.banUser);
router.patch('/admin/users/:id/unban', auth, isAdmin, adminController.unbanUser);

// Additional admin management routes
router.get('/admin/users', auth, isAdmin, adminController.getAllUsers);
router.delete('/admin/users/:id', auth, isAdmin, adminController.deleteUser);
router.patch('/admin/users/:id/role', auth, isAdmin, adminController.changeUserRole);
router.get('/admin/alumni', auth, isAdmin, adminController.getAllAlumni);
router.patch('/admin/alumni/:id/verify', auth, isAdmin, adminController.verifyAlumni);


// Message routes
router.post('/messages', auth, validateCreateMessage, messageController.createMessage);
router.get('/messages', auth, validateGetMessages, messageController.getMessages);
router.delete('/messages/:messageId', auth, validateMessageIdParam, messageController.deleteMessage);
router.post('/messages/:id/read', auth, validateMessageIdParam, messageController.markRead);
router.post('/messages/:id/delivered', auth, validateMessageIdParam, messageController.markDelivered);

// Notification routes
router.get('/notifications', auth, validateGetNotifications, notificationController.getNotifications);
router.get('/notifications/unread-count', auth, notificationController.getUnreadCount);
router.post('/notifications/:id/read', auth, validateNotificationIdParam, notificationController.markRead);
router.post('/notifications/mark-all-read', auth, notificationController.markAllRead);

// Experience routes
router.get('/experience', auth, experienceController.getExperiences);
router.post('/experience', auth, experienceController.addExperience);
router.put('/experience/:id', auth, experienceController.updateExperience);
router.delete('/experience/:id', auth, experienceController.deleteExperience);

// Connection / social routes
router.post('/connections/:id/request', auth, connectionController.sendConnectionRequest);
router.post('/connections/:id/accept', auth, connectionController.acceptConnectionRequest);
router.post('/connections/:id/reject', auth, connectionController.rejectConnectionRequest);
router.delete('/connections/:id', auth, connectionController.removeConnection);
// `path-to-regexp` in this environment does not accept the `:id?` optional syntax reliably,
// so expose two explicit routes instead of a single optional-parameter route.
router.get('/connections', auth, connectionController.getConnections);
router.get('/connections/:id', auth, connectionController.getConnections);

// Alumni search
router.get('/alumni/search', alumniSearchController.searchAlumni);

module.exports = router;
