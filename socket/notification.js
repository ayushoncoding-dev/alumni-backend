module.exports = function notificationHandler(io, socket) {
  // allow socket to join a user's personal room
  socket.on('registerUser', ({ userId } = {}) => {
    if (!userId) return;
    socket.join(`user_${userId}`);
  });

  // server-side notification trigger from client (basic)
  socket.on('notify', ({ userId, payload } = {}) => {
    if (!userId || !payload) return;
    io.to(`user_${userId}`).emit('notification', payload);
  });
};
