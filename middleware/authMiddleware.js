const jwt = require('jsonwebtoken');

// Middleware: verifies JWT from cookie or Authorization header.
// On success attaches `req.user = { id, email, role, iat, exp }` and calls next().
// On failure returns 401.
module.exports = (req, res, next) => {
  try {
    let token;

    // 1) cookie-parser available
    if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    // 2) Authorization header
    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

   

    if (!token) return res.status(401).json({ message: 'Not authorized, token missing' });

    const secret = process.env.JWT_SECRET || 'secret';
    const decoded = jwt.verify(token, secret);

    // attach minimal user info for downstream handlers
    // Support tokens that encode either `id` or `_id` to be robust across issuers
    req.user = {
      id: decoded.id || decoded._id,
      email: decoded.email,
      role: decoded.role
    };
    return next();
  } catch (err) {
    console.error('authMiddleware error', err.message || err);
    return res.status(401).json({ message: 'Not authorized, token invalid' });
  }
};
