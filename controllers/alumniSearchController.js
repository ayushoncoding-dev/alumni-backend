const User = require('../models/User');
const mongoose = require('mongoose');

// GET /alumni/search?name=&skills=&graduationYear=&company=&page=&limit=
// Public endpoint: returns verified alumni by default. Admins can see all.
exports.searchAlumni = async (req, res) => {
	try {
		const { name, skills, graduationYear, company, page = 1, limit = 20 } = req.query;

		const filters = { role: 'alumni' };

		// If requester is admin, allow searching unverified alumni too; otherwise only verified
		const requesterIsAdmin = req.user && req.user.role === 'admin';
		if (!requesterIsAdmin) filters.isVerified = true;

		if (name) {
			// partial match on name (case-insensitive)
			filters.name = { $regex: name, $options: 'i' };
		}

		if (skills) {
			// skills can be comma separated
			const skillsArr = Array.isArray(skills) ? skills : skills.split(',').map(s => s.trim()).filter(Boolean);
			if (skillsArr.length) {
				filters.skills = { $all: skillsArr };
			}
		}

		if (graduationYear) {
			const yr = parseInt(graduationYear, 10);
			if (!Number.isNaN(yr)) filters.graduationYear = yr;
		}

		if (company) {
			filters.company = { $regex: company, $options: 'i' };
		}

		const pageNum = Math.max(1, parseInt(page, 10) || 1);
		const lim = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));

		const total = await User.countDocuments(filters);
		const users = await User.find(filters)
			.select('-password')
			.skip((pageNum - 1) * lim)
			.limit(lim)
			.lean();

		return res.status(200).json({ total, page: pageNum, limit: lim, results: users });
	} catch (err) {
		console.error('searchAlumni error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};


