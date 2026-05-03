const mongoose = require('mongoose')

const MentorshipSchema = new mongoose.Schema({
	mentorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
	menteeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
	message: { type: String, default: '' },
	status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
	scheduledDate: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('Mentorship', MentorshipSchema);

