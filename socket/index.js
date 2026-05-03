const verifySocketToken = require('./verifySocketToken');

module.exports = function initSockets(io) {

  // 🔐 socket auth middleware (connection se pehle)
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    const user = await verifySocketToken(token);
    if (!user) return next(new Error('Unauthorized'));

    socket.user = user;

    // personal room
    socket.join(`user_${user.id || user._id}`);

    next();
  });

  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.user._id || socket.user.id);

    require('./chat')(io, socket);
    require('./notification')(io, socket);

    socket.on('disconnect', (reason) => {
      console.log(
        'Socket disconnected:',
        socket.user._id || socket.user.id,
        reason
      );
    });
  });
};
