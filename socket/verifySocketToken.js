const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
let User;
try { User = require('../models/User'); } catch (e) { User = null; }

/**
 * Verify a JWT token string and return a minimal user object or null on failure.
 * This helper is used by socket middleware which handles joining rooms and
 * calling `next()` itself.
 * @param {string} authToken
 * @returns {Promise<{id:string,email:string,role:string}|null>}
 */
module.exports = async function verifySocketToken(authToken) {
  try {
    if (!authToken) return null;
    if (!process.env.JWT_SECRET) return null;

    let payload;
    try {
      payload = jwt.verify(authToken, process.env.JWT_SECRET);
    } catch (err) {
      return null;
    }

    if (!payload || !payload.id) return null;

    // minimal user from token
    let user = { id: payload.id.toString(), email: payload.email, role: payload.role };

    // if DB is connected, try to refresh user data
    try {
      const ready = mongoose.connection && mongoose.connection.readyState === 1;
      if (ready && User) {
        const dbUser = await User.findById(payload.id).select('-password');
        if (dbUser) user = { id: dbUser._id.toString(), email: dbUser.email, role: dbUser.role };
      }
    } catch (e) {
      // ignore DB lookup failures and fall back to token payload
    }

    return user;
  } catch (err) {
    return null;
  }
};
