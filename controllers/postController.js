const Post = require('../models/Post');
const Job = require('../models/Job');
const User = require('../models/User');
const Profile = require('../models/Profile');
const cloudinary = require('../config/cloudinary');
const fs = require('fs');

// POST /posts - create a post (admin or alumni only)
// Accepts multipart file in `image` (optional) or `imageLink`, and optional `links` (array or comma-separated)
exports.createPost = async (req, res) => {
	try {
		if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

		const role = req.user.role;
		if (role !== 'admin' && role !== 'alumni') {
			return res.status(403).json({ message: 'Forbidden: admin or alumni only' });
		}

		const { title, content, imageLink, links, externalLinks } = req.body;
		if (!title) return res.status(400).json({ message: 'Title is required' });

		const postData = {
			title: String(title).trim(),
			content: content ? String(content) : '',
			author: req.user.id,
		};

		// parse links
		const rawLinks = links || externalLinks;
		if (rawLinks) {
			let parsed = [];
			if (Array.isArray(rawLinks)) parsed = rawLinks.map(String).map(s => s.trim()).filter(Boolean);
			else if (typeof rawLinks === 'string') parsed = rawLinks.split(',').map(s => s.trim()).filter(Boolean);
			if (parsed.length) postData.links = parsed;
		}

		// handle uploaded image
		if (req.file && req.file.path) {
			try {
				const result = await cloudinary.uploadImage(req.file.path, {
					folder: 'posts',
					public_id: `post_${req.user.id}_${Date.now()}`,
					overwrite: true,
				});
				if (result && result.secure_url) postData.image = result.secure_url;
				else return res.status(500).json({ message: 'Failed to upload image' });
			} catch (err) {
				console.error('post image upload error:', err);
				return res.status(500).json({ message: 'Failed to upload image' });
			} finally {
				try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
			}
		} else if (imageLink) {
			const l = String(imageLink).trim();
			if (l) postData.image = l;
		}

		const post = await Post.create(postData);
		const out = await Post.findById(post._id).populate('author', 'name email role').select('-__v').lean();
		return res.status(201).json({ post: out });
	} catch (err) {
		console.error('createPost error:', err);
		return res.status(500).json({ message: 'Internal server error' });
	}
};

// GET /feed - merged feed of posts and jobs
// Query params: q, types=comma-separated (posts,jobs), author, page, limit, sort (newest|oldest)





// GET /posts/user/:idOrName or /posts/user?name=... or /posts/user?id=...
// Fetch posts by user id or user name (case-insensitive)
exports.getUserPost = async (req, res) => {
  try {
    const identifier = req.params.id || req.params.name || req.params.idOrName || req.query.id || req.query.name || req.query.idOrName;
    console.log('getUserPost called with identifier:', identifier)
    if (!identifier) return res.status(400).json({ message: 'Provide user id or name as param or query' });

    const isObjectId = typeof identifier === 'string' && identifier.match(/^[0-9a-fA-F]{24}$/);
    console.log('isObjectId:', !!isObjectId)

    let user;
    if (isObjectId) {
      user = await User.findById(identifier).select('_id name');
    } else {
      // simple case-insensitive exact match on name
      const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp('^' + escapeRegExp(String(identifier).trim()) + '$', 'i');
      user = await User.findOne({ name: re }).select('_id name');
    }

    if (!user) {
      console.log('getUserPost: user not found for identifier', identifier)
      // Fallback: maybe posts exist with author equal to this identifier even if User lookup failed
      const samplePost = await Post.findOne({ author: identifier }).lean()
      if (samplePost) {
        console.log('getUserPost: found posts for identifier without user record, proceeding using author id', identifier)
        user = { _id: identifier, name: samplePost.author?.name || '' }
      } else {
        return res.status(404).json({ message: 'User not found' });
      }
    }
    console.log('getUserPost: found user', user._id)

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const [posts, total] = await Promise.all([
      Post.find({ author: user._id })
        .populate('author', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Post.countDocuments({ author: user._id }),
    ]);

    // Enrich posts with profile data (profilePhoto, company, graduationYear) from Profile model
    const authorIds = [...new Set(posts.map(p => String(p.author?._id || p.author)))]
    if (authorIds.length > 0) {
      const profiles = await Profile.find({ userId: { $in: authorIds } }).select('userId profilePhoto company graduationYear').lean()
      const profileMap = {}
      profiles.forEach(pr => { profileMap[String(pr.userId)] = pr })

      for (const p of posts) {
        const aid = String(p.author?._id || p.author)
        const pr = profileMap[aid]
        if (pr) {
          // attach under author and also add top-level conveniences used by frontend
          p.author = p.author || {}
          p.author.profilePhoto = p.author.profilePhoto || pr.profilePhoto || ''
          p.author.company = p.author.company || pr.company || ''
          p.author.graduationYear = p.author.graduationYear || pr.graduationYear || null

          p.profilePhoto = p.profilePhoto || p.author.profilePhoto
          p.company = p.company || p.author.company
          p.graduationYear = p.graduationYear || p.author.graduationYear
        }
      }
    }

    return res.status(200).json({ user: { id: user._id, name: user.name }, total, page, limit, posts });
  } catch (err) {
    console.error('getUserPost error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

// Debug wrapper: identical to getUserPost but does not require auth middleware on the route.
exports.getUserPostNoAuth = async (req, res) => {
  try {
    return await exports.getUserPost(req, res)
  } catch (err) {
    console.error('getUserPostNoAuth error:', err)
    return res.status(500).json({ message: 'Internal server error' })
  }
}




exports.toggleReaction = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const postId = req.params.id;
    if (!postId || !postId.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'Invalid post id' });
    }

    const { action } = req.body;
    if (!['like', 'dislike'].includes(action)) {
      return res.status(400).json({ message: 'Invalid action' });
    }

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });

    const userId = String(req.user.id);

    const hasLiked = post.likes.map(String).includes(userId);
    const hasDisliked = post.dislikes.map(String).includes(userId);

    if (action === 'like') {
      if (hasLiked) {
        post.likes = post.likes.filter(id => String(id) !== userId);
      } else {
        post.likes.push(req.user.id);
        if (hasDisliked) {
          post.dislikes = post.dislikes.filter(id => String(id) !== userId);
        }
      }
    }

    if (action === 'dislike') {
      if (hasDisliked) {
        post.dislikes = post.dislikes.filter(id => String(id) !== userId);
      } else {
        post.dislikes.push(req.user.id);
        if (hasLiked) {
          post.likes = post.likes.filter(id => String(id) !== userId);
        }
      }
    }

    await post.save();

    return res.status(200).json({
      likes: post.likes.length,
      dislikes: post.dislikes.length,
      liked: post.likes.map(String).includes(userId),
      disliked: post.dislikes.map(String).includes(userId),
    });

  } catch (err) {
    console.error('toggleReaction error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

  // POST /posts/:id/comment - add a comment to a post
  exports.commentOnPost = async (req, res) => {
    try {
      if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

      const postId = req.params.id;
      if (!postId || !postId.match(/^[0-9a-fA-F]{24}$/)) return res.status(400).json({ message: 'Invalid post id' });

      const { text } = req.body;
      if (!text || !String(text).trim()) return res.status(400).json({ message: 'Comment text is required' });

      const post = await Post.findById(postId);
      if (!post) return res.status(404).json({ message: 'Post not found' });

      const comment = { author: req.user.id, text: String(text).trim() };
      post.comments.push(comment);
      await post.save();

      // return the newly added comment (last element)
      const savedComment = post.comments[post.comments.length - 1];
      return res.status(201).json({ comment: savedComment, commentsCount: post.comments.length });
    } catch (err) {
      console.error('commentOnPost error:', err);
      return res.status(500).json({ message: 'Internal server error' });
    }
  };

    // DELETE /posts/:id - delete a post (only post owner or admin)
    exports.deletePost = async (req, res) => {
      try {
        if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

        const postId = req.params.id;
        if (!postId || !postId.match(/^[0-9a-fA-F]{24}$/)) return res.status(400).json({ message: 'Invalid post id' });

        const post = await Post.findById(postId);
        if (!post) return res.status(404).json({ message: 'Post not found' });

        const requesterId = String(req.user.id);
        const isOwner = String(post.author) === requesterId;
        const isAdmin = req.user.role === 'admin';

        if (!isOwner && !isAdmin) return res.status(403).json({ message: 'Forbidden: only post owner or admin can delete' });

        await Post.findByIdAndDelete(postId);

        return res.status(200).json({ message: 'Post deleted' });
      } catch (err) {
        console.error('deletePost error:', err);
        return res.status(500).json({ message: 'Internal server error' });
      }
    };
