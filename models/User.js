const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const UserSchema = new mongoose.Schema({
	name: { type: String, required: true, trim: true },
	email: { type: String, required: true, unique: true, lowercase: true, trim: true },
	password: { type: String, required: true, select: false },
	role: { type: String, enum: ['student', 'alumni', 'admin'], default: 'student' },
	isVerified: { type: Boolean, default: false },
	// Whether the account is banned by an admin. Middleware/controllers should check this as needed.
	banned: { type: Boolean, default: false },

	// Social / friend system
	friends: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
	incomingRequests: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Connection' }], default: [] },
	outgoingRequests: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Connection' }], default: [] },
	rejectedRequests: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Connection' }], default: [] },
}, { timestamps: { createdAt: true, updatedAt: true } });

// Hash password before saving
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});


// Instance method to compare password
UserSchema.methods.comparePassword = function (candidatePassword) {
	return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);

