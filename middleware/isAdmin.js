// Middleware to allow only admin users
module.exports = (req, res, next) => {
	try {
		if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
		if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden: admin only' });
		return next();
	} catch (err) {
		console.error('isAdmin error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};
