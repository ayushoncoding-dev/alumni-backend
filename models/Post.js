const mongoose = require('mongoose');

const PostSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  content: { type: String, default: '' },
  image: { type: String, default: '' },
  links: { type: [String], default: [] },
  likes: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  dislikes: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  comments: {
    type: [
      {
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    default: [],
  },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('Post', PostSchema);
