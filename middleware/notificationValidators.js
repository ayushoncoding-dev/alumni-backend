// Simple input validators for notification endpoints
module.exports = {
  validateNotificationIdParam: (req, res, next) => {
    const id = req.params.id || req.body.notificationId || req.query.notificationId;
    if (!id) return res.status(400).json({ message: 'notificationId is required' });
    return next();
  },

  validateGetNotifications: (req, res, next) => {
    // optionally ensure userId or authenticated user exists
    const userId = (req.user && (req.user.id || req.user._id)) || req.query.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    return next();
  }
};
