const mongoose = require('mongoose')

const ApplicationSchema = new mongoose.Schema({
	jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
	applicantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
	resumeLink: { type: String, default: '' },
	status: { type: String, enum: ['applied', 'shortlisted', 'rejected', 'hired'], default: 'applied' },
	appliedAt: { type: Date, default: Date.now },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('Application', ApplicationSchema);

