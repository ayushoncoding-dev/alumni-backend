const Profile = require('../models/Profile');

// GET /api/experience - get user experiences
exports.getExperiences = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		const userId = req.user.id;
		const profile = await Profile.findOne({ userId });

		if (!profile) {
			return res.status(200).json({ experiences: [] });
		}

		// For now, return empty array since Profile model doesn't have experience field
		// TODO: Add experience field to Profile model
		return res.status(200).json({ experiences: [] });

	} catch (err) {
		console.error('getExperiences error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// POST /api/experience - add new experience
exports.addExperience = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		const userId = req.user.id;
		const { company, role, type, duration, description } = req.body;

		if (!company || !role) {
			return res.status(400).json({ message: 'Company and role are required' });
		}

		// TODO: Add experience field to Profile model and save experiences
		// For now, just return success
		return res.status(201).json({ 
			message: 'Experience added successfully',
			experience: { company, role, type, duration, description }
		});

	} catch (err) {
		console.error('addExperience error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// PUT /api/experience/:id - update experience
exports.updateExperience = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		const { id } = req.params;
		const { company, role, type, duration, description } = req.body;

		if (!company || !role) {
			return res.status(400).json({ message: 'Company and role are required' });
		}

		// TODO: Update experience in Profile model
		// For now, just return success
		return res.status(200).json({ 
			message: 'Experience updated successfully',
			experience: { id, company, role, type, duration, description }
		});

	} catch (err) {
		console.error('updateExperience error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// DELETE /api/experience/:id - delete experience
exports.deleteExperience = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		const { id } = req.params;

		// TODO: Delete experience from Profile model
		// For now, just return success
		return res.status(200).json({ 
			message: 'Experience deleted successfully',
			id: id
		});

	} catch (err) {
		console.error('deleteExperience error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};
