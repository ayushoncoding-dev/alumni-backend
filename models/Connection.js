const mongoose = require('mongoose');

const ConnectionSchema = new mongoose.Schema({
  requester: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // pending -> accepted -> rejected/cancelled
  status: { type: String, enum: ['pending', 'accepted', 'rejected', 'cancelled'], default: 'pending' },
  // optional short message sent with the request
  message: { type: String, default: '' },
  // when recipient responded (accepted/rejected)
  respondedAt: { type: Date },
}, { timestamps: true });

// prevent duplicate requests in same direction
ConnectionSchema.index({ requester: 1, recipient: 1 }, { unique: true });

module.exports = mongoose.model('Connection', ConnectionSchema);
