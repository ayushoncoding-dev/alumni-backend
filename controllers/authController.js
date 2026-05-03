const User = require('../models/User')
const jwt = require('jsonwebtoken')

// POST /auth/signup
exports.signup = async (req, res) => {
	try {
		const { name, email, password, role } = req.body;
		if (!name || !email || !password) {
			return res.status(400).json({ message: 'Name, email and password are required' });
		}

		const existing = await User.findOne({ email });
		if (existing) {
			return res.status(409).json({ message: 'Email already in use' });
		}

		const user = new User({ name, email, password, role });
		await user.save();

		//toObject convert the Mongoose document to a plain JavaScript object
		const userObj = user.toObject();
		delete userObj.password;
		

		return res.status(201).json({ message: 'User created', user: userObj });
	} catch (err) {
		console.error('signup error', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// POST /auth/login
exports.login = async (req, res) => {
	try {
		const { email, password } = req.body;
		if (!email || !password) {
			return res.status(400).json({ message: 'Email and password are required' });
		}

		const user = await User.findOne({ email }).select('+password');
		if (!user) {
			return res.status(401).json({ message: 'Invalid credentials' });
		}

		const isMatch = await user.comparePassword(password);
		if (!isMatch) {
			return res.status(401).json({ message: 'Invalid credentials' });
		}

		

		// sign JWT
		const payload = { id: user._id, email: user.email, role: user.role };
		const token = jwt.sign(payload, process.env.JWT_SECRET , { expiresIn: '7d' });

        // set token in httpOnly cookie
		const cookieOptions = {
			httpOnly: true,
			secure: process.env.NODE_ENV === 'production',
			sameSite: 'strict',
			maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
		};
		res.cookie('token', token, cookieOptions);
        const userObj = user.toObject();
		delete userObj.password;

		// Also return token in response body to allow non-cookie clients (e.g. sockets)
		return res.status(200).json({ message: 'Login successful', user: userObj, token });
	} catch (err) {
		console.error('login error', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// POST /auth/logout
exports.logout = async (req, res) => {
	try {
		// clear cookie set on login
		res.clearCookie('token', {
			httpOnly: true,
			secure: process.env.NODE_ENV === 'production',
			sameSite: 'strict',
		});
		return res.status(200).json({ message: 'Logged out' });
	} catch (err) {
		console.error('logout error', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// POST /auth/change-password
// body: { oldPassword, newPassword }
exports.changePassword = async (req, res) => {
	try {
		if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

		const userId = req.user.id;
		const { oldPassword, newPassword } = req.body || {};

		if (!oldPassword || !newPassword) {
			return res.status(400).json({ message: 'oldPassword and newPassword are required' });
		}

		if (typeof newPassword !== 'string' || newPassword.length < 6) {
			return res.status(400).json({ message: 'newPassword must be at least 6 characters' });
		}

		const user = await User.findById(userId).select('+password');
		if (!user) return res.status(404).json({ message: 'User not found' });

		const match = await user.comparePassword(oldPassword);
		if (!match) return res.status(401).json({ message: 'Old password is incorrect' });

		user.password = newPassword;
		await user.save();

		return res.status(200).json({ message: 'Password changed successfully' });
	} catch (err) {
		console.error('changePassword error', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

