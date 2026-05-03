const mongoose = require('mongoose')

const JobSchema = new mongoose.Schema({
	title: { type: String, required: true, trim: true },
	description: { type: String, default: '' },
	image: { type: String, default: '' },
	links: { type: [String], default: [] },
	company: { type: String, required: true, trim: true },
	location: { type: String, default: '' },
	salary: { type: Number },
	jobType: { type: String, enum: ['intern', 'full-time'], default: 'full-time' },
	postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
	deadline: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('Job', JobSchema);

