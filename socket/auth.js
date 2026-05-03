const jwt = require('jsonwebtoken');

module.exports = async function verifySocketToken(token) {
  if (!token) return null;
  if (!process.env.JWT_SECRET) return null;

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload?.id) return null;

    return {
      id: payload.id,
      role: payload.role,
      email: payload.email
    };
  } catch {
    return null;
  }
};
