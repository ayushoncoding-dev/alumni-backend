// Middleware to allow only alumni users
module.exports = (req, res, next) => {
	try {
		if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
		if (req.user.role !== 'alumni') return res.status(403).json({ message: 'Forbidden: alumni only' });
		return next();
	} catch (err) {
		console.error('isAlumni error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};
