module.exports = function chatHandler(io, socket) {

  socket.on('privateMessage', async ({ receiverId, text }) => {
    if (!socket.user || !receiverId || !text) return;

    const senderId = socket.user?.id || socket.user?._id;
    const payload = {
      senderId,
      receiverId,
      text,
      createdAt: new Date()
    };

    // debug logs to trace message flow
    try {
      console.log('chat: privateMessage received', { from: senderId, to: receiverId, text });
    } catch (e) {}

    try {
      const Message = require('../models/Message');
      await Message.create(payload);
    } catch (e) {
      console.error('Message save failed:', e.message);
    }

    try {
      // check room membership count for debugging
      try {
        const room = io.sockets.adapter.rooms.get(`user_${receiverId}`)
        const count = room ? room.size : 0
        console.log('chat: target room user_' + receiverId + ' members=', count)
      } catch (e) {}

      io.to(`user_${receiverId}`).emit('privateMessage', payload);
      console.log('chat: emitted privateMessage to', `user_${receiverId}`);
    } catch (e) {
      console.warn('chat emit privateMessage failed', e.message || e);
    }

    try {
      socket.emit('privateMessageSent', payload);
      console.log('chat: emitted privateMessageSent to sender', senderId);
    } catch (e) {
      console.warn('chat emit privateMessageSent failed', e.message || e);
    }
  });

  // typing indicator: forward to receiver's room
  socket.on('typing', ({ receiverId, isTyping = true }) => {
    try {
      if (!receiverId) return;
      io.to(`user_${receiverId}`).emit('typing', { from: socket.user?.id || socket.user?._id, isTyping });
    } catch (e) {
      // ignore
    }
  });

};
