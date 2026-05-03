const Message = require('../models/Message');

/**
 * Save a message and optionally emit it over Socket.IO.
 * @param {import('socket.io').Server} [io] - optional Socket.IO server instance
 * @param {{senderId: string, receiverId: string, text: string}} data
 * @returns {Promise<object>} saved message document
 */
async function sendMessage(io, { senderId, receiverId, text } = {}) {
	if (!senderId || !receiverId || !text) {
		throw new Error('senderId, receiverId and text are required');
	}

	// persist
	const message = await Message.create({ senderId, receiverId, text });

	const payload = {
		_id: message._id,
		senderId: message.senderId,
		receiverId: message.receiverId,
		text: message.text,
		seen: message.seen,
		createdAt: message.createdAt,
	};

	// emit to receiver and sender rooms if io provided
	try {
		if (io && typeof io.to === 'function') {
			io.to(`user_${receiverId}`).emit('privateMessage', payload);
			io.to(`user_${senderId}`).emit('privateMessageSent', payload);
		}
	} catch (e) {
		// swallow socket errors for basic service
		console.warn('sendMessage emit error', e.message || e);
	}

	return message;
}

async function markAsDelivered(messageId) {
	if (!messageId) throw new Error('messageId is required');

	const message = await Message.findById(messageId);
	if (!message) throw new Error('Message not found');

	// mark as delivered/seen
	message.seen = true;
	await message.save();

	return message;
}

/**
 * Mark a message as read.
 * Optionally accepts an `io` instance to emit a `messageRead` event back to the sender.
 * @param {string} messageId
 * @param {import('socket.io').Server} [io]
 */
async function markAsRead(messageId, io) {
	if (!messageId) throw new Error('messageId is required');

	const message = await Message.findById(messageId);
	if (!message) throw new Error('Message not found');

	// mark as read
	message.seen = true;
	await message.save();

	// notify sender that message was read
	try {
		if (io && typeof io.to === 'function') {
			io.to(`user_${message.senderId}`).emit('messageRead', { messageId: message._id.toString(), readerId: message.receiverId.toString() });
		}
	} catch (e) {
		console.warn('markAsRead emit error', e.message || e);
	}

	return message;
}

/**
 * Retrieve a paginated conversation between two users.
 * @param {string} userId
 * @param {string} otherUserId
 * @param {number} [page=1]
 * @param {number} [limit=20]
 * @returns {Promise<{messages: Array, page: number, limit: number, total: number}>}
 */
async function getConversation(userId, otherUserId, page = 1, limit = 20) {
	if (!userId || !otherUserId) throw new Error('userId and otherUserId are required');

	page = parseInt(page, 10) || 1;
	limit = parseInt(limit, 10) || 20;
	const skip = (page - 1) * limit;

	const filter = {
		$or: [
			{ senderId: userId, receiverId: otherUserId },
			{ senderId: otherUserId, receiverId: userId },
		],
	};

	const [total, docs] = await Promise.all([
		Message.countDocuments(filter),
		Message.find(filter)
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(limit)
			.lean(),
	]);

	// return messages in ascending order (oldest first) for typical chat UI
	const messages = docs.reverse();

	return { messages, page, limit, total };
}

/**
 * Soft-delete a message. Only the original sender can delete their message.
 * Marks `deleted=true`, `deletedBy=userId`, and `deletedAt` timestamp.
 * @param {string} messageId
 * @param {string} userId - id of user attempting deletion (must match senderId)
 * @returns {Promise<object>} updated message document
 */
async function deleteMessage(messageId, userId) {
	if (!messageId) throw new Error('messageId is required');
	if (!userId) throw new Error('userId is required');

	const message = await Message.findById(messageId);
	if (!message) throw new Error('Message not found');

	// ensure only sender can delete
	const senderIdStr = (message.senderId || '').toString();
	if (senderIdStr !== userId.toString()) {
		throw new Error('Only the sender can delete this message');
	}

	// soft delete
	message.deleted = true;
	message.deletedBy = userId;
	message.deletedAt = new Date();

	await message.save();
	return message;
}

module.exports = { sendMessage, markAsDelivered, markAsRead, getConversation, deleteMessage };

