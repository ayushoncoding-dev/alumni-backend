const mongoose = require('mongoose')

const MessageSchema = new mongoose.Schema({
	senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
	receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
	text: { type: String, default: '' },
	seen: { type: Boolean, default: false },

	// soft-delete fields
	deleted: { type: Boolean, default: false },
	deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
	deletedAt: { type: Date, default: null },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('Message', MessageSchema);

