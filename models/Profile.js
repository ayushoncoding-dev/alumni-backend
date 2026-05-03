const mongoose = require('mongoose')

const ProfileSchema = new mongoose.Schema({
	userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
	bio: { type: String, default: '' },
	skills: { type: [String], default: [] },
	college: { type: String, default: '' },
	graduationYear: { type: Number },
	company: { type: String, default: '' },
	location: { type: String, default: '' },
	website: { type: String, default: '' },
	experience: { type: String, default: '' },
	linkedin: { type: String, default: '' },
	github: { type: String, default: '' },
	profilePhoto: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('Profile', ProfileSchema);

