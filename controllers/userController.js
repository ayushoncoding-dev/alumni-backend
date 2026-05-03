
const Profile = require('../models/Profile');
const Notification = require('../models/Notification');
const Message = require('../models/Message');
const cloudinary = require('../config/cloudinary');
const User = require('../models/User');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

// GET /users/:id? or GET /users/me
// If `:id` provided: only admin or the same user can access.
// If no `:id`: uses authenticated user from `req.user` (set by auth middleware).

exports.getUser = async (req, res) => {
	try {
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		const { id: requesterId, role } = req.user;
		const paramId = req.params.id;

		const targetId = paramId ? paramId : requesterId;

		if (!targetId) {
			return res.status(400).json({ message: 'User id missing' });
		}

		if (!mongoose.Types.ObjectId.isValid(targetId)) {
			return res.status(400).json({ message: 'Invalid user id' });
		}

		const isAdmin = role === 'admin';

		// Allow fetching another user's public profile for messaging and discovery.
		// Sensitive operations remain protected; we still avoid returning password.

		const user = await User.findById(targetId).select('-password');

		// Debug logging: help diagnose 404s from frontend
		console.log('getUser called for targetId=', targetId);
		if (!user) {
			console.log('getUser: user not found for id=', targetId);
			return res.status(404).json({ message: 'User not found' });
		}
		console.log('getUser: found user id=', user._id);

		// Get profile data and merge with user data
		const profile = await Profile.findOne({ userId: targetId });
		
		// Merge user and profile data
		const mergedUser = {
			...user.toObject(),
			...profile?.toObject()
		};

		return res.status(200).json({ user: mergedUser });

	} catch (err) {
		console.error('getUser error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// GET /users/all - get all users (public endpoint)
exports.getAllUsers = async (req, res) => {
	try {
		const users = await User.find({}).select('-password').lean();
		
		// Get profile data for all users
		const profiles = await Profile.find({}).lean();
		
		// Create a map of profiles by userId for quick lookup
		const profileMap = {};
		profiles.forEach(profile => {
			profileMap[profile.userId] = profile;
		});
		
		// Merge user data with their profiles
		const mergedUsers = users.map(user => ({
			...user,
			...profileMap[user._id]
		}));
		
		return res.status(200).json({ users: mergedUsers });
	} catch (err) {
		console.error('getAllUsers error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};


// PATCH /users/me/profile or similar - updates authenticated user's profile
// Allowed fields: bio, skills, graduationYear, company, location, website, experience, linkedin, github, profilePhoto
exports.updateProfile = async (req, res) => {
	try {
		// 🔐 Auth check
		if (!req.user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		const userId = req.user.id;

		// 🧾 Fields jo update karne allow hain
		const {
			bio,
			skills,
			graduationYear,
			company,
			location,
			website,
			experience,
			linkedin,
			github
			
		} = req.body;

		// 📦 Update object
		const update = {};

		if (bio) update.bio = bio;
		// normalize skills: accept array or comma-separated string; allow empty array to clear
		if (typeof skills !== 'undefined') {
			let skillsArr = [];
			if (Array.isArray(skills)) skillsArr = skills;
			else if (typeof skills === 'string') {
				// split comma separated values and trim
				skillsArr = skills.split(',').map(s => s.trim()).filter(Boolean);
			}
			update.skills = skillsArr;
		}
		if (graduationYear) update.graduationYear = graduationYear;
		if (company) update.company = company;
		if (location) update.location = location;
		if (website) update.website = website;
		if (experience) update.experience = experience;
		if (linkedin) update.linkedin = linkedin;
		if (github) update.github = github;
		

		// ❌ Nothing to update
		if (Object.keys(update).length === 0) {
			return res.status(400).json({ message: 'Nothing to update' });
		}

		// 🗄️ Update profile
		const profile = await Profile.findOneAndUpdate(
			{ userId },
			update,
			{ returnDocument: 'after', upsert: true }
		);

		// Also return merged user for convenience (same shape as GET /users/:id)
		const user = await User.findById(userId).select('-password');
		const mergedUser = {
			...user.toObject(),
			...profile?.toObject()
		};

		return res.status(200).json({ profile, user: mergedUser });

	} catch (err) {
		console.error('updateProfile error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// POST /users/me/profile/photo - upload a profile image and save its path in the profile


exports.updateProfilePhoto = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

		if (!req.file) {
			console.error('updateProfilePhoto: no file in request', { headers: req.headers, body: req.body })
			return res.status(400).json({ message: 'No file uploaded. Use field name "profilePhoto".' });
		}

		const filePath = req.file.path;
		console.log('updateProfilePhoto: received file', { originalname: req.file.originalname, path: filePath, size: req.file.size })


		// Check if Cloudinary is configured
		// If Cloudinary is not configured, serve the uploaded file from local /uploads
		if (!cloudinary.enabled) {
			const localUrl = `${req.protocol}://${req.get('host')}/uploads/${path.basename(filePath)}`;

			// Save URL in DB and keep the uploaded file on disk so it can be served
			await Profile.findOneAndUpdate(
				{ userId: req.user.id },
				{ $set: { profilePhoto: localUrl } },
				{ new: true, upsert: true }
			);

			return res.status(200).json({
				message: 'Profile photo updated (local fallback)',
				profilePhoto: localUrl
			});
		}


		// Upload to Cloudinary
		let result
		try {
			result = await cloudinary.uploadImage(filePath, {
				folder: 'alumni_profile_photos',
				public_id: `user_${req.user.id}`,
				overwrite: true
			});
		} catch (cloudErr) {
			console.error('Cloudinary upload failed', cloudErr)
			throw cloudErr
		}

    // Clean up temp file
    try {
      fs.unlinkSync(filePath);
    } catch (cleanupErr) {
      // Ignore cleanup errors
    }

    // Save URL in DB
    await Profile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { profilePhoto: result.secure_url } },
      { new: true, upsert: true }
    );

    return res.status(200).json({
      message: 'Profile photo updated successfully',
      profilePhoto: result.secure_url
    });

  } catch (err) {
    // Clean up temp file on error
    if (req.file && req.file.path) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (cleanupErr) {
        // Ignore cleanup errors
      }
    }
    
    return res.status(500).json({ 
      message: 'Failed to upload profile photo',
      error: err.message 
    });
  }
};





