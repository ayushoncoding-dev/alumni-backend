const mongoose = require('mongoose')

const connectDB = async () => {
	const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/alumni';
	try {
		await mongoose.connect(uri);
		console.log('MongoDB connected');
	} catch (err) {
		console.error('MongoDB connection error:', err.message || err);
		throw err;
	}
};

module.exports = connectDB;

