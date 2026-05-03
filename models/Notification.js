const mongoose = require('mongoose')

const NotificationSchema = new mongoose.Schema({
	userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
	// extend enum with 'connection' for connection-related notifications
	type: { type: String, enum: ['job', 'message', 'mentorship', 'connection'], required: true },
	text: { type: String, default: '' },
	isRead: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('Notification', NotificationSchema);

