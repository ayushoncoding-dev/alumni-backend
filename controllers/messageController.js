const { sendMessage, getConversation, deleteMessage } = require('../services/message');

const { markAsRead, markAsDelivered } = require('../services/message');
const { createNotification } = require('../services/notification');

// POST /messages
// body: { receiverId, text }
exports.createMessage = async (req, res) => {
	try {
		const senderId = req.user && (req.user.id || req.user._id);
		if (!senderId) return res.status(401).json({ message: 'Unauthorized' });

		const { receiverId, text } = req.body || {};
		if (!receiverId || !text) return res.status(400).json({ message: 'receiverId and text are required' });

		// try get io from app if socket was initialized
		const io = req.app && req.app.get && req.app.get('io');

		const message = await sendMessage(io, { senderId, receiverId, text });

		// create a notification for the receiver
		try {
			await createNotification({ userId: receiverId, type: 'message', text: `New message from ${req.user.email || 'a user'}` }, io);
		} catch (e) {
			console.warn('Failed to create notification for message:', e && e.message);
		}

		return res.status(201).json({ message: 'Message sent', data: message });
	} catch (err) {
		console.error('createMessage error', err.message || err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// DELETE /messages/:messageId
exports.deleteMessage = async (req, res) => {
	try {
		const userId = req.user && (req.user.id || req.user._id);
		if (!userId) return res.status(401).json({ message: 'Unauthorized' });

		const messageId = req.params.messageId || req.body.messageId || req.query.messageId;
		if (!messageId) return res.status(400).json({ message: 'messageId is required' });

		const deleted = await deleteMessage(messageId, userId.toString());

		// emit socket event if io available
		try {
			const io = req.app && req.app.get && req.app.get('io');
			if (io && typeof io.to === 'function') {
				const payload = { messageId: deleted._id.toString(), deletedBy: deleted.deletedBy?.toString() };
				// notify sender (should be the deleter) and receiver
				io.to(`user_${deleted.senderId.toString()}`).emit('messageDeleted', payload);
				io.to(`user_${deleted.receiverId.toString()}`).emit('messageDeleted', payload);
			}
		} catch (e) {
			console.warn('deleteMessage emit error', e.message || e);
		}

		return res.status(200).json({ message: 'Message deleted', data: { id: deleted._id } });
	} catch (err) {
		console.error('deleteMessage error', err.message || err);
		return res.status(500).json({ message: err.message || 'Internal server error' });
	}
};

// GET /messages?otherUserId=...&page=1&limit=20
exports.getMessages = async (req, res) => {
	try {
		const userId = req.user && (req.user.id || req.user._id);
		if (!userId) return res.status(401).json({ message: 'Unauthorized' });

		const otherUserId = req.query.otherUserId || req.params.otherUserId;
		if (!otherUserId) return res.status(400).json({ message: 'otherUserId is required' });

		const page = parseInt(req.query.page, 10) || 1;
		const limit = parseInt(req.query.limit, 10) || 20;

		const convo = await getConversation(userId.toString(), otherUserId.toString(), page, limit);

		return res.status(200).json({ messages: convo.messages, page: convo.page, limit: convo.limit, total: convo.total });
	} catch (err) {
		console.error('getMessages error', err.message || err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// POST /messages/:id/read
exports.markRead = async (req, res) => {
	try {
		const userId = req.user && (req.user.id || req.user._id);
		if (!userId) return res.status(401).json({ message: 'Unauthorized' });

		const messageId = req.params.id || req.body.messageId || req.query.messageId;
		if (!messageId) return res.status(400).json({ message: 'messageId is required' });

		const io = req.app && req.app.get && req.app.get('io');
		const msg = await markAsRead(messageId, io);
		return res.status(200).json({ message: 'Message marked read', data: { id: msg._id } });
	} catch (err) {
		console.error('markRead error', err.message || err);
		return res.status(500).json({ message: err.message || 'Internal server error' });
	}
};

// POST /messages/:id/delivered
exports.markDelivered = async (req, res) => {
	try {
		const userId = req.user && (req.user.id || req.user._id);
		if (!userId) return res.status(401).json({ message: 'Unauthorized' });

		const messageId = req.params.id || req.body.messageId || req.query.messageId;
		if (!messageId) return res.status(400).json({ message: 'messageId is required' });

		const msg = await markAsDelivered(messageId);
		// try emit to sender that it's delivered
		try {
			const io = req.app && req.app.get && req.app.get('io');
			if (io && typeof io.to === 'function') {
				io.to(`user_${msg.senderId.toString()}`).emit('messageDelivered', { messageId: msg._id.toString(), deliveredTo: msg.receiverId.toString() });
			}
		} catch (e) {
			console.warn('markDelivered emit error', e.message || e);
		}

		return res.status(200).json({ message: 'Message marked delivered', data: { id: msg._id } });
	} catch (err) {
		console.error('markDelivered error', err.message || err);
		return res.status(500).json({ message: err.message || 'Internal server error' });
	}
};

