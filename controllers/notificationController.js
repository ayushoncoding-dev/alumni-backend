const { getNotifications, getUnreadCount, markNotificationRead, markAllRead } = require('../services/notification');

// GET /notifications?userId=...&page=1&limit=20
exports.getNotifications = async (req, res) => {
	try {
		const userId = req.user && (req.user.id || req.user._id) || req.query.userId;
		if (!userId) return res.status(401).json({ message: 'Unauthorized' });

		const page = parseInt(req.query.page, 10) || 1;
		const limit = parseInt(req.query.limit, 10) || 20;

		const data = await getNotifications(userId.toString(), page, limit);
		return res.status(200).json({ notifications: data.notifications, page: data.page, limit: data.limit, total: data.total });
	} catch (err) {
		console.error('getNotifications error', err.message || err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// GET /notifications/unread-count
exports.getUnreadCount = async (req, res) => {
	try {
		const userId = req.user && (req.user.id || req.user._id) || req.query.userId;
		if (!userId) return res.status(401).json({ message: 'Unauthorized' });

		const count = await getUnreadCount(userId.toString());
		return res.status(200).json({ unread: count });
	} catch (err) {
		console.error('getUnreadCount error', err.message || err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// POST /notifications/:id/read
exports.markNotificationRead = async (req, res) => {
	try {
		const notificationId = req.params.id || req.body.notificationId || req.query.notificationId;
		if (!notificationId) return res.status(400).json({ message: 'notificationId is required' });

		const io = req.app && req.app.get && req.app.get('io');
		const notif = await markNotificationRead(notificationId, io);
		return res.status(200).json({ message: 'Notification marked read', data: { id: notif._id } });
	} catch (err) {
		console.error('markNotificationRead error', err.message || err);
		return res.status(500).json({ message: err.message || 'Internal server error' });
	}
};

// POST /notifications/mark-all-read
exports.markAllRead = async (req, res) => {
	try {
		const userId = req.user && (req.user.id || req.user._id) || req.body.userId || req.query.userId;
		if (!userId) return res.status(401).json({ message: 'Unauthorized' });

		const io = req.app && req.app.get && req.app.get('io');
		const result = await markAllRead(userId.toString(), io);
		return res.status(200).json({ message: 'All notifications marked read', data: result });
	} catch (err) {
		console.error('markAllRead error', err.message || err);
		return res.status(500).json({ message: err.message || 'Internal server error' });
	}
};

// POST /notifications/:id/mark-read
exports.markRead = async (req, res) => {
	try {
		const notificationId = req.params.id || req.body.notificationId || req.query.notificationId;
		if (!notificationId) return res.status(400).json({ message: 'notificationId is required' });

		const io = req.app && req.app.get && req.app.get('io');
		const notif = await markNotificationRead(notificationId, io);
		return res.status(200).json({ message: 'Notification marked read', data: { id: notif._id } });
	} catch (err) {
		console.error('markRead error', err.message || err);
		return res.status(500).json({ message: err.message || 'Internal server error' });
	}
};

