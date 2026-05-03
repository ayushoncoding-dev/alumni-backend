// Simple input validators for message endpoints
module.exports = {
  validateCreateMessage: (req, res, next) => {
    const { receiverId, text } = req.body || {};
    if (!receiverId || typeof receiverId !== 'string') return res.status(400).json({ message: 'receiverId is required' });
    if (!text || typeof text !== 'string') return res.status(400).json({ message: 'text is required' });
    return next();
  },

  validateGetMessages: (req, res, next) => {
    const otherUserId = req.query.otherUserId || req.params.otherUserId;
    if (!otherUserId) return res.status(400).json({ message: 'otherUserId is required' });
    return next();
  },

  validateMessageIdParam: (req, res, next) => {
    const id = req.params.id || req.params.messageId || req.body.messageId || req.query.messageId;
    if (!id) return res.status(400).json({ message: 'messageId is required' });
    return next();
  }
};
