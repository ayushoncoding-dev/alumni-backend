const Notification = require('../models/Notification');

/**
 * Create a notification and optionally emit it to the user via Socket.IO.
 * @param {{userId: string, type: string, senderId?: string, referenceId?: string, text?: string}} opts
 * @param {import('socket.io').Server} [io]
 * @returns {Promise<object>} saved notification document
 */
async function createNotification(opts = {}, io) {
	const { userId, type, senderId, referenceId, text } = opts || {};
	if (!userId) throw new Error('userId is required');
	if (!type) throw new Error('type is required');

	const payload = { userId, type, text: text || '' };
	if (senderId) payload.senderId = senderId;
	if (referenceId) payload.referenceId = referenceId;

	const notification = await Notification.create(payload);

	// emit to user's room if io provided
	try {
		if (io && typeof io.to === 'function') {
			io.to(`user_${userId}`).emit('notification', {
				id: notification._id.toString(),
				userId: notification.userId.toString(),
				type: notification.type,
				text: notification.text,
				createdAt: notification.createdAt,
			});
		}
	} catch (e) {
		console.warn('createNotification emit error', e.message || e);
	}

	return notification;
}

/**
 * Mark a notification as read and optionally emit an update via Socket.IO.
 * @param {string} notificationId
 * @param {import('socket.io').Server} [io]
 */
async function markNotificationRead(notificationId, io) {
	if (!notificationId) throw new Error('notificationId is required');

	const notif = await Notification.findById(notificationId);
	if (!notif) throw new Error('Notification not found');

	notif.isRead = true;
	await notif.save();

	try {
		if (io && typeof io.to === 'function') {
			io.to(`user_${notif.userId.toString()}`).emit('notificationRead', { notificationId: notif._id.toString() });
		}
	} catch (e) {
		console.warn('markNotificationRead emit error', e.message || e);
	}

	return notif;
}

/**
 * Mark all notifications for a user as read.
 * Optionally emits a `notificationsMarkedRead` event via Socket.IO.
 * @param {string} userId
 * @param {import('socket.io').Server} [io]
 */
async function markAllRead(userId, io) {
	if (!userId) throw new Error('userId is required');

	const res = await Notification.updateMany({ userId, isRead: false }, { $set: { isRead: true } });

	const count = (res && (res.modifiedCount || res.nModified || res.modified || res.ok)) ? (res.modifiedCount || res.nModified || res.modified || 0) : 0;

	try {
		if (io && typeof io.to === 'function') {
			io.to(`user_${userId}`).emit('notificationsMarkedRead', { userId: userId.toString(), count });
		}
	} catch (e) {
		console.warn('markAllRead emit error', e.message || e);
	}

	return { userId, count };
}

/**
 * Get unread notification count for a user.
 * @param {string} userId
 * @returns {Promise<number>} unread count
 */
async function getUnreadCount(userId) {
	if (!userId) throw new Error('userId is required');
	const count = await Notification.countDocuments({ userId, isRead: false });
	return count;
}

/**
 * Retrieve paginated notifications for a user.
 * @param {string} userId
 * @param {number} [page=1]
 * @param {number} [limit=20]
 * @returns {Promise<{notifications: Array, page: number, limit: number, total: number}>}
 */
async function getNotifications(userId, page = 1, limit = 20) {
	if (!userId) throw new Error('userId is required');

	page = parseInt(page, 10) || 1;
	limit = parseInt(limit, 10) || 20;
	const skip = (page - 1) * limit;

	const filter = { userId };

	const [total, docs] = await Promise.all([
		Notification.countDocuments(filter),
		Notification.find(filter)
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(limit)
			.lean(),
	]);

	return { notifications: docs, page, limit, total };
}

module.exports = { createNotification, markNotificationRead, markAllRead, getUnreadCount, getNotifications };

