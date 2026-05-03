

const User = require('../models/User');
const mongoose = require('mongoose');


// GET /users - list all users (admin only)
exports.getAllUsers = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		// only admin can list all users
		if (req.user?.role !== 'admin') {
			return res.status(403).json({ message: 'Forbidden' });
		}

		const users = await User.find().select('-password');
		return res.status(200).json({ users });
	} catch (err) {
		console.error('getAllUser error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// DELETE /admin/users/:id - delete a user (admin only)
exports.deleteUser = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		if (req.user.role !== 'admin') {
			return res.status(403).json({ message: 'Forbidden' });
		}

		const { id } = req.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({ message: 'Invalid user id' });
		}

		if (req.user.id === id) {
			return res.status(400).json({ message: 'Cannot delete your own account' });
		}

		const user = await User.findById(id);
		if (!user) {
			return res.status(404).json({ message: 'User not found' });
		}

		await User.findByIdAndDelete(id);

		return res.status(200).json({ message: 'User deleted successfully' });
	} catch (err) {
		console.error('deleteUser error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// PATCH /admin/users/:id/role - change a user's role (admin only)
exports.changeUserRole = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		if (req.user.role !== 'admin') {
			return res.status(403).json({ message: 'Forbidden' });
		}

		const { id } = req.params;
		const { role } = req.body;

		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({ message: 'Invalid user id' });
		}

		const allowed = ['student', 'alumni', 'admin'];
		if (!role || !allowed.includes(role)) {
			return res.status(400).json({ message: `Invalid role. Allowed: ${allowed.join(', ')}` });
		}

		if (req.user.id === id) {
			return res.status(400).json({ message: 'Cannot change your own role' });
		}

		const user = await User.findById(id);
		if (!user) {
			return res.status(404).json({ message: 'User not found' });
		}

		if (user.role === role) {
			return res.status(400).json({ message: 'User already has that role' });
		}

		user.role = role;
		await user.save();

		const safeUser = await User.findById(id).select('-password');
		return res.status(200).json({ user: safeUser });
	} catch (err) {
		console.error('changeUserRole error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// GET /admin/alumni - list all alumni (admin only)
exports.getAllAlumni = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		if (req.user.role !== 'admin') {
			return res.status(403).json({ message: 'Forbidden' });
		}

		const alumni = await User.find({ role: 'alumni' }).select('-password');
		return res.status(200).json({ alumni });
	} catch (err) {
		console.error('getAllAlumni error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// PATCH /admin/alumni/:id/verify - verify or unverify an alumni (admin only)
exports.verifyAlumni = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		if (req.user.role !== 'admin') {
			return res.status(403).json({ message: 'Forbidden' });
		}

		const { id } = req.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({ message: 'Invalid user id' });
		}

		const user = await User.findById(id);
		if (!user) {
			return res.status(404).json({ message: 'User not found' });
		}

		if (user.role !== 'alumni') {
			return res.status(400).json({ message: 'User is not an alumni' });
		}

		const verify = typeof req.body.verify === 'boolean' ? req.body.verify : true;
		user.isVerified = verify;
		await user.save();

		const safeUser = await User.findById(id).select('-password');
		return res.status(200).json({ user: safeUser });
	} catch (err) {
		console.error('verifyAlumni error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// PATCH /admin/users/:id/ban - ban a user (admin only)
exports.banUser = async (req, res) => {
	try {
		if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
		if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });

		const { id } = req.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid user id' });
		if (req.user.id === id) return res.status(400).json({ message: 'Cannot ban your own account' });

		const user = await User.findById(id);
		if (!user) return res.status(404).json({ message: 'User not found' });

		if (user.banned) return res.status(400).json({ message: 'User already banned' });

		user.banned = true;
		await user.save();

		const safeUser = await User.findById(id).select('-password');
		return res.status(200).json({ user: safeUser });
	} catch (err) {
		console.error('banUser error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// PATCH /admin/users/:id/unban - unban a user (admin only)
exports.unbanUser = async (req, res) => {
	try {
		if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
		if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });

		const { id } = req.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid user id' });

		const user = await User.findById(id);
		if (!user) return res.status(404).json({ message: 'User not found' });

		if (!user.banned) return res.status(400).json({ message: 'User is not banned' });

		user.banned = false;
		await user.save();

		const safeUser = await User.findById(id).select('-password');
		return res.status(200).json({ user: safeUser });
	} catch (err) {
		console.error('unbanUser error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

