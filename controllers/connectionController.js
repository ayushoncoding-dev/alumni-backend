const mongoose = require('mongoose');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Connection = require('../models/Connection');
const Notification = require('../models/Notification');
const { createNotification } = require('../services/notification');

// POST /connections/:id/accept  (recipient accepts a connection request)



exports.acceptConnectionRequest = async (req, res) => {
    
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const currentUserId = req.user.id;
    const connectionId = req.params?.id || req.body?.connectionId;

    if (!connectionId) return res.status(400).json({ message: 'Connection id required' });
    if (!mongoose.Types.ObjectId.isValid(connectionId)) return res.status(400).json({ message: 'Invalid connection id' });

    const connection = await Connection.findById(connectionId);
    if (!connection) return res.status(404).json({ message: 'Connection not found' });

    if (connection.status !== 'pending') {
      return res.status(400).json({ message: `Cannot accept a connection with status '${connection.status}'` });
    }

    // only recipient can accept
    if (String(connection.recipient) !== String(currentUserId)) {
      return res.status(403).json({ message: 'Only the recipient can accept this request' });
    }

    // update connection
    connection.status = 'accepted';
    connection.respondedAt = new Date();
    await connection.save();

    const requesterId = String(connection.requester);
    const recipientId = String(connection.recipient);

    // update users: remove from incoming/outgoing request lists and add to friends
    await User.findByIdAndUpdate(requesterId, {
      $pull: { outgoingRequests: connection._id },
      $addToSet: { friends: recipientId }
    });

    await User.findByIdAndUpdate(recipientId, {
      $pull: { incomingRequests: connection._id },
      $addToSet: { friends: requesterId }
    });

    // create notification for requester
    const io = req.app && req.app.get && req.app.get('io');
    const notification = await createNotification({
      userId: requesterId,
      type: 'connection',
      text: `${req.user.email || 'A user'} accepted your connection request.`
    }, io);

    return res.status(200).json({ message: 'Connection accepted', connection, notification });
  } catch (err) {
    console.error('acceptConnectionRequest error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};





// POST /connections/:id/reject  (recipient rejects a connection request)



exports.rejectConnectionRequest = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const currentUserId = req.user.id;
    const connectionId = req.params?.id || req.body?.connectionId;

    if (!connectionId) return res.status(400).json({ message: 'Connection id required' });
    if (!mongoose.Types.ObjectId.isValid(connectionId)) return res.status(400).json({ message: 'Invalid connection id' });

    const connection = await Connection.findById(connectionId);
    if (!connection) return res.status(404).json({ message: 'Connection not found' });

    if (connection.status !== 'pending') {
      return res.status(400).json({ message: `Cannot reject a connection with status '${connection.status}'` });
    }

    // only recipient can reject
    if (String(connection.recipient) !== String(currentUserId)) {
      return res.status(403).json({ message: 'Only the recipient can reject this request' });
    }

    // set status to rejected
    connection.status = 'rejected';
    connection.respondedAt = new Date();
    await connection.save();

    const requesterId = String(connection.requester);
    const recipientId = String(connection.recipient);

    // update users: remove request refs and record rejection on recipient
    await User.findByIdAndUpdate(requesterId, {
      $pull: { outgoingRequests: connection._id }
    });

    await User.findByIdAndUpdate(recipientId, {
      $pull: { incomingRequests: connection._id },
      $addToSet: { rejectedRequests: connection._id }
    });

    // notify requester
    const io = req.app && req.app.get && req.app.get('io');
    const notification = await createNotification({
      userId: requesterId,
      type: 'connection',
      text: `${req.user.email || 'A user'} rejected your connection request.`
    }, io);

    return res.status(200).json({ message: 'Connection request rejected', connection, notification });
  } catch (err) {
    console.error('rejectConnectionRequest error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};







// DELETE /connections/:id/remove or POST /connections/remove - remove/cancel a connection
exports.removeConnection = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const currentUserId = req.user.id;
    const connectionId = req.params?.id || req.body?.connectionId;
    const otherUserId = req.body?.userId;

    if (!connectionId && !otherUserId) {
      return res.status(400).json({ message: 'Provide connectionId or userId to remove connection' });
    }

    let connection = null;
    if (connectionId) {
      if (!mongoose.Types.ObjectId.isValid(connectionId)) return res.status(400).json({ message: 'Invalid connection id' });
      connection = await Connection.findById(connectionId);
    } else {
      if (!mongoose.Types.ObjectId.isValid(otherUserId)) return res.status(400).json({ message: 'Invalid user id' });
      connection = await Connection.findOne({
        $or: [
          { requester: currentUserId, recipient: otherUserId },
          { requester: otherUserId, recipient: currentUserId }
        ]
      });
    }

    if (!connection) return res.status(404).json({ message: 'Connection not found' });

    // Only parties involved can remove
    if (String(connection.requester) !== String(currentUserId) && String(connection.recipient) !== String(currentUserId)) {
      return res.status(403).json({ message: 'Not authorized to remove this connection' });
    }

    const otherId = String(connection.requester) === String(currentUserId) ? String(connection.recipient) : String(connection.requester);

    // If they were friends, remove from friends arrays
    if (connection.status === 'accepted') {
      await User.findByIdAndUpdate(currentUserId, { $pull: { friends: otherId } });
      await User.findByIdAndUpdate(otherId, { $pull: { friends: currentUserId } });
    }

    // Remove any request references from both users
    await User.updateMany(
      { _id: { $in: [currentUserId, otherId] } },
      { $pull: { incomingRequests: connection._id, outgoingRequests: connection._id, rejectedRequests: connection._id } }
    );

    // delete the connection record
    await Connection.deleteOne({ _id: connection._id });

    // notify the other user
    const io = req.app && req.app.get && req.app.get('io');
    const notification = await createNotification({
      userId: otherId,
      type: 'connection',
      text: `${req.user.email || 'A user'} removed the connection.`
    }, io);

    return res.status(200).json({ message: 'Connection removed', notification });
  } catch (err) {
    console.error('removeConnection error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /connections or /connections/:id - get friends and request lists for a user
exports.getConnections = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const targetUserId = req.params?.id || req.user.id;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) return res.status(400).json({ message: 'Invalid user id' });

    // populate basic user refs (without profile fields, which live in Profile)
    const user = await User.findById(targetUserId)
      .select('-password')
      .populate('friends', 'name email')
      .populate({ path: 'incomingRequests', populate: { path: 'requester recipient', select: 'name email' } })
      .populate({ path: 'outgoingRequests', populate: { path: 'requester recipient', select: 'name email' } })
      .populate({ path: 'rejectedRequests', populate: { path: 'requester recipient', select: 'name email' } });

    if (!user) return res.status(404).json({ message: 'User not found' });

    // Collect all user ids we need profile data for (friends + any requester/recipient)
    const ids = new Set();
    (user.friends || []).forEach(f => ids.add(String(f._id || f)));
    (user.incomingRequests || []).forEach(reqItem => {
      if (reqItem.requester) ids.add(String(reqItem.requester._id || reqItem.requester));
      if (reqItem.recipient) ids.add(String(reqItem.recipient._id || reqItem.recipient));
    });
    (user.outgoingRequests || []).forEach(reqItem => {
      if (reqItem.requester) ids.add(String(reqItem.requester._id || reqItem.requester));
      if (reqItem.recipient) ids.add(String(reqItem.recipient._id || reqItem.recipient));
    });
    (user.rejectedRequests || []).forEach(reqItem => {
      if (reqItem.requester) ids.add(String(reqItem.requester._id || reqItem.requester));
      if (reqItem.recipient) ids.add(String(reqItem.recipient._id || reqItem.recipient));
    });

    const idArray = Array.from(ids).filter(Boolean);
    const profiles = idArray.length > 0 ? await Profile.find({ userId: { $in: idArray } }).lean() : [];
    const profileMap = {};
    profiles.forEach(p => { profileMap[String(p.userId)] = p });

    const mergeProfile = (userObj) => ({
      ...(userObj.toObject ? userObj.toObject() : userObj),
      ...(profileMap[String(userObj._id || userObj)] || {})
    });

    const mergedFriends = (user.friends || []).map(f => mergeProfile(f));

    const mergeReqList = (list = []) => list.map(item => {
      const out = { ...item.toObject ? item.toObject() : item };
      if (out.requester) out.requester = mergeProfile(out.requester);
      if (out.recipient) out.recipient = mergeProfile(out.recipient);
      return out;
    });

    return res.status(200).json({
      userId: user._id,
      friends: mergedFriends,
      incomingRequests: mergeReqList(user.incomingRequests || []),
      outgoingRequests: mergeReqList(user.outgoingRequests || []),
      rejectedRequests: mergeReqList(user.rejectedRequests || [])
    });
  } catch (err) {
    console.error('getConnections error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};



/// send connection request (student/alumni sends a request to connect with another user)

exports.sendConnectionRequest = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const senderId = req.user.id;
    const recipientId = req.params?.id || req.body?.recipientId;

    // basic validations
    if (!recipientId) {
      return res.status(400).json({ message: 'Recipient id required' });
    }

    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({ message: 'Invalid recipient id' });
    }

    if (String(senderId) === String(recipientId)) {
      return res.status(400).json({ message: 'Cannot send request to yourself' });
    }

    // recipient existence check (lightweight)
    const recipientExists = await User.exists({ _id: recipientId });
    if (!recipientExists) {
      return res.status(404).json({ message: 'Recipient not found' });
    }

    // check for existing connection in either direction
    const existing = await Connection.findOne({
      $or: [
        { requester: senderId, recipient: recipientId },
        { requester: recipientId, recipient: senderId }
      ]
    });

    if (existing) {
      if (existing.status === 'pending') {
        return res.status(409).json({ message: 'Connection request already pending' });
      }

      if (existing.status === 'accepted') {
        return res.status(409).json({ message: 'You are already connected' });
      }

      // rejected / cancelled → clean old record
      await Connection.deleteOne({ _id: existing._id });

      await User.updateMany(
        { _id: { $in: [senderId, recipientId] } },
        {
          $pull: {
            incomingRequests: existing._id,
            outgoingRequests: existing._id,
            rejectedRequests: existing._id
          }
        }
      );
    }

    // create new connection
    const connection = await Connection.create({
      requester: senderId,
      recipient: recipientId,
      message: req.body?.message || '',
      status: 'pending'
    });

    // update users' request lists (directional)
    await User.findByIdAndUpdate(
      senderId,
      { $push: { outgoingRequests: connection._id } }
    );

    await User.findByIdAndUpdate(
      recipientId,
      { $push: { incomingRequests: connection._id } }
    );

    // create notification for recipient
    const io = req.app && req.app.get && req.app.get('io');
    const notification = await createNotification({
      userId: recipientId,
      type: 'connection',
      text: `You have a new connection request from ${req.user.email || 'a user'}`
    }, io);

    return res.status(201).json({
      message: 'Connection request sent successfully',
      connection,
      notification
    });

  } catch (err) {
    console.error('sendConnectionRequest error:', err);

    // unique index protection
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'Connection request already exists' });
    }

    return res.status(500).json({ message: 'Internal server error' });
  }
};
