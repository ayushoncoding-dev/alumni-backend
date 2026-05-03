const express = require('express');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const cors = require('cors');


dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const cookieParser = require('cookie-parser');
const http = require('http');
const { Server } = require('socket.io');

// enable CORS for incoming requests (reflect origin, allow credentials)
// Allow frontend origin and credentials. In development we reflect the origin
// to support different dev ports (Vite may pick 5173/5174).
app.use(cors({
	origin: (origin, cb) => cb(null, true),
	methods: ["GET","POST","PATCH","DELETE","OPTIONS","PUT"],
	credentials: true,
}));
// capture raw body for debugging and better JSON error logs
app.use(express.json({
	verify: (req, res, buf, encoding) => {
		req.rawBody = buf.toString(encoding || 'utf8');
	}
}));
app.use(express.urlencoded({ extended: true }));
// parse cookies for auth middleware
app.use(cookieParser());
const path = require('path');

// Serve uploaded files (fallback when external image hosting is not configured)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/', (req, res) => {
	res.json({ status: 'ok', timestamp: new Date() });
});

const routes = require('./routes');
app.use('/api', routes);

// handle invalid JSON parse errors from body-parser / express.json
app.use((err, req, res, next) => {
	if (err && err instanceof SyntaxError && err.status === 400 && 'body' in err) {
		console.error('Invalid JSON received:', err.message);
		console.error('Content-Type:', req.headers['content-type']);
		console.error('Raw body:', req.rawBody);
		return res.status(400).json({ error: 'Invalid JSON in request body' });
	}
	next(err);
});


// Connect to DB then start server. If DB fails, still start but log error.
connectDB()
	.then(() => {
		const server = http.createServer(app);
			const io = new Server(server, { cors: { origin: (origin, cb) => cb(null, true), credentials: true } });

		// make io accessible to controllers via req.app.get('io')
		app.set('io', io);

		// initialize socket handlers (socket/index.js)
		try {
			const initSockets = require('./socket');
			if (typeof initSockets === 'function') initSockets(io);
			console.log('Socket handlers initialized');
		} catch (e) {
			console.warn('No socket initializer found:', e.message || e);
		}

		server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
	})
	.catch((err) => {
		console.error('DB connect failed — starting server without DB:', err.message || err);
		const server = http.createServer(app);
			const io = new Server(server, { cors: { origin: (origin, cb) => cb(null, true), credentials: true } });

		// make io accessible to controllers via req.app.get('io')
		app.set('io', io);
		try {
			const initSockets = require('./socket');
			if (typeof initSockets === 'function') initSockets(io);
		} catch (e) {
			console.warn('No socket initializer found:', e.message || e);
		}
		server.listen(PORT, () => console.log(`Server running on port ${PORT} (no DB)`));
	});

module.exports = app;

