const Job = require('../models/Job');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Post = require('../models/Post');
const Profile = require('../models/Profile');
const cloudinary = require('../config/cloudinary');
const fs = require('fs');
const Application = require('../models/Application');

// POST /jobs - create a job post (alumni only)
// body: { title, company, text, imageLink, location, salary, jobType, deadline }
exports.createJobPost = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    // Only alumni can post jobs
    if (req.user.role !== 'alumni') {
      return res.status(403).json({ message: 'Forbidden: alumni only' });
    }

    const { title, company, text, imageLink, links, externalLinks, location, salary, jobType, deadline } = req.body;

    if (!title || !company) {
      return res.status(400).json({ message: 'Title and company are required' });
    }

    // Prepare description and job data
    const description = text ? String(text) : '';

    const jobData = {
      title: String(title).trim(),
      company: String(company).trim(),
      description,
      postedBy: req.user.id,
    };

    // Parse additional external links (accept array or comma-separated string)
    const rawLinks = links || externalLinks;
    if (rawLinks) {
      let parsed = [];
      if (Array.isArray(rawLinks)) parsed = rawLinks.map(String).map(s => s.trim()).filter(Boolean);
      else if (typeof rawLinks === 'string') parsed = rawLinks.split(',').map(s => s.trim()).filter(Boolean);
      if (parsed.length) jobData.links = parsed;
    }

    // If an image file was uploaded (e.g., multer used), upload it to Cloudinary
    if (req.file && req.file.path) {
      try {
        const result = await cloudinary.uploadImage(req.file.path, {
          folder: 'job_posts',
          public_id: `job_${req.user.id}_${Date.now()}`,
          overwrite: true,
        });
        if (result && result.secure_url) {
          jobData.image = result.secure_url;
        }
      } catch (upErr) {
        console.error('cloudinary upload error:', upErr);
        // continue — fallback to imageLink if provided
      } finally {
        // remove temp file if present
        try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
      }
    } else if (imageLink) {
      const link = String(imageLink).trim();
      if (link) jobData.image = link;
    }

    if (location) jobData.location = String(location).trim();
    if (salary && !Number.isNaN(Number(salary))) jobData.salary = Number(salary);
    if (jobType && ['intern', 'full-time'].includes(jobType)) jobData.jobType = jobType;
    if (deadline) {
      const d = new Date(deadline);
      if (!Number.isNaN(d.getTime())) jobData.deadline = d;
    }

    const job = await Job.create(jobData);
    return res.status(201).json({ job });
  } catch (err) {
    console.error('createJobPost error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

  // POST /jobs/:id/apply - apply to a job (authenticated users)
  // Accepts optional resume file (req.file) or resumeLink in body
  exports.applyJob = async (req, res) => {
    try {
      if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

      const jobId = req.params.id || req.body?.jobId;
      if (!jobId || !mongoose.Types.ObjectId.isValid(jobId)) {
        return res.status(400).json({ message: 'Invalid job id' });
      }

      const job = await Job.findById(jobId);
      if (!job) return res.status(404).json({ message: 'Job not found' });

      const applicantId = req.user.id;
      if (String(job.postedBy) === String(applicantId)) {
        return res.status(400).json({ message: 'Cannot apply to your own job' });
      }

      const existing = await Application.findOne({ jobId, applicantId });
      if (existing) return res.status(400).json({ message: 'Already applied to this job' });

      let resumeUrl = '';
      if (req.file && req.file.path) {
        try {
          const resp = await cloudinary.uploadImage(req.file.path, {
            folder: 'resumes',
            public_id: `resume_${applicantId}_${jobId}_${Date.now()}`,
            resource_type: 'raw',
            overwrite: true,
          });
          if (resp && resp.secure_url) {
            resumeUrl = resp.secure_url;
          } else {
            console.error('resume upload returned no URL:', resp);
            return res.status(500).json({ message: 'Failed to upload resume' });
          }
        } catch (upErr) {
          console.error('resume upload error:', upErr);
          return res.status(500).json({ message: 'Failed to upload resume' });
        } finally {
          try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
        }
      } else if (req.body?.resumeLink) {
        resumeUrl = String(req.body.resumeLink).trim();
      }

      // Require a resume (either uploaded file or provided link)
      if (!resumeUrl) {
        return res.status(400).json({ message: 'Resume is required to apply' });
      }

      const application = await Application.create({
        jobId,
        applicantId,
        resumeLink: resumeUrl,
      });

          // notify job owner about new application (if io available, service will emit)
          try {
            const io = req.app && req.app.get && req.app.get('io');
            const { createNotification } = require('../services/notification');
            await createNotification({ userId: String(job.postedBy), type: 'job', text: `New application for your job: ${job.title}` }, io);
          } catch (e) {
            console.warn('Failed to create notification for job application:', e && e.message);
          }

          return res.status(201).json({ application });
    } catch (err) {
      console.error('applyJob error:', err);
      return res.status(500).json({ message: 'Internal server error' });
    }
  };

  // GET /jobs - list all jobs with filters, search, pagination
  exports.listAllJobs = async (req, res) => {
    try {
      const {
        company,
        jobType,
        postedBy,
        q, // general search
        page = 1,
        limit = 20,
        sort = 'newest',
      } = req.query;

      const filters = {};

      if (company) filters.company = { $regex: String(company), $options: 'i' };
      if (jobType && ['intern', 'full-time'].includes(jobType)) filters.jobType = jobType;
      if (postedBy && mongoose.Types.ObjectId.isValid(postedBy)) filters.postedBy = postedBy;

      if (q) {
        const rx = { $regex: String(q), $options: 'i' };
        filters.$or = [
          { title: rx },
          { description: rx },
          { company: rx },
        ];
      }

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const lim = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));

      let sortOption = { createdAt: -1 };
      if (sort === 'oldest') sortOption = { createdAt: 1 };
      if (sort === 'salary_desc') sortOption = { salary: -1 };
      if (sort === 'salary_asc') sortOption = { salary: 1 };

      const total = await Job.countDocuments(filters);
      const results = await Job.find(filters)
        .select('-__v')
        .populate('postedBy', 'name email role')
        .sort(sortOption)
        .skip((pageNum - 1) * lim)
        .limit(lim)
        .lean();

      // If a user is authenticated (even for this public route), try to parse token and annotate
      try {
        // attempt to read token from cookies or Authorization header without enforcing auth
        let currentUserId = null;
        const token = (req.cookies && req.cookies.token) || (req.headers.authorization && req.headers.authorization.startsWith('Bearer ') && req.headers.authorization.split(' ')[1]);
        if (token) {
          try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
            currentUserId = decoded && decoded.id;
          } catch (e) {
            // ignore invalid token
            currentUserId = null;
          }
        }

        if (currentUserId && results.length > 0) {
          const jobIds = results.map(r => r._id).filter(Boolean);
          const myApps = await Application.find({ jobId: { $in: jobIds }, applicantId: currentUserId }).lean();
          const appMap = {};
          myApps.forEach(a => { if (a && a.jobId) appMap[String(a.jobId)] = a; });
          results.forEach(j => {
            const aid = appMap[String(j._id)];
            if (aid) {
              j.applied = true;
              j.applicationId = aid._id || aid.id;
            } else {
              j.applied = false;
            }
          });
        }
      } catch (e) {
        console.warn('listAllJobs: failed to annotate user applications', e && e.message);
      }

      return res.status(200).json({ total, page: pageNum, limit: lim, results });
    } catch (err) {
      console.error('listAllJobs error:', err);
      return res.status(500).json({ message: 'Internal server error' });
    }
  };
    // GET /jobs/mine - list jobs posted by authenticated user (with optional search, pagination)

// GET /feed - merged feed of posts and jobs (supports q, types, page, limit, sort)
exports.getFeed = async (req, res) => {
  try {
    const { q, types = 'posts,jobs', page = 1, limit = 20, sort = 'newest' } = req.query;
    const typesArr = String(types).split(',').map(s => s.trim()).filter(Boolean);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));

    const rx = q && String(q).trim() ? { $regex: String(q).trim(), $options: 'i' } : null;

    const results = [];

    if (typesArr.includes('posts')) {
      try {
        const postFilter = rx ? { $or: [{ title: rx }, { description: rx }, { content: rx }] } : {};
        const posts = await Post.find(postFilter)
          .populate('author', 'name email role')
          .populate('comments.author', 'name email role')
          .select('-__v')
          .lean();
        
        // Attach profile data to post authors and comment authors
        for (const post of posts) {
          // Get profile data for post author
          if (post.author) {
            const authorProfile = await Profile.findOne({ userId: post.author._id }).lean();
            post.name = post.author.name;
            post.role = post.author.role;
            post.company = authorProfile?.company || '';
            post.graduationYear = authorProfile?.graduationYear || '';
            post.location = authorProfile?.location || '';
            // attach profile photo so frontend can render avatars
            post.profilePhoto = authorProfile?.profilePhoto || authorProfile?.profilePhotoUrl || null;
          }
          
          // Get profile data for comment authors
          if (post.comments && post.comments.length > 0) {
            for (const comment of post.comments) {
              if (comment.author) {
                const commentProfile = await Profile.findOne({ userId: comment.author._id }).lean();
                comment.author.name = comment.author.name;
                comment.author.company = commentProfile?.company || '';
                comment.author.graduationYear = commentProfile?.graduationYear || '';
                // attach profile photo for comment authors
                comment.author.profilePhoto = commentProfile?.profilePhoto || commentProfile?.profilePhotoUrl || null;
              }
            }
          }
        }
        
        posts.forEach(p => { p._type = 'post'; results.push(p); });
      } catch (e) {
        // continue with jobs if posts fail
        console.warn('getFeed: post fetch failed', e && e.message);
      }
    }

    if (typesArr.includes('jobs')) {
      try {
        const jobFilter = rx ? { $or: [{ title: rx }, { description: rx }, { company: rx }] } : {};
        const jobs = await Job.find(jobFilter)
          .populate('postedBy', 'name email role')
          .select('-__v')
          .lean();
        jobs.forEach(j => { j._type = 'job'; results.push(j); });
      } catch (e) {
        console.warn('getFeed: job fetch failed', e && e.message);
      }
    }

    // sort combined results by createdAt
    const dir = sort === 'oldest' ? 1 : -1;
    results.sort((a, b) => {
      const ta = new Date(a.createdAt || a.created_at || 0).getTime();
      const tb = new Date(b.createdAt || b.created_at || 0).getTime();
      return (ta - tb) * dir;
    });

    const total = results.length;
    const start = (pageNum - 1) * lim;
    const paged = results.slice(start, start + lim);

    return res.status(200).json({ total, page: pageNum, limit: lim, results: paged });
  } catch (err) {
    console.error('getFeed error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

exports.getMyPostedJobs = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filters = { postedBy: req.user.id };
    if (req.query.q) {
      const rx = { $regex: String(req.query.q), $options: 'i' };
      filters.$or = [{ title: rx }, { description: rx }, { company: rx }];
    }

    const total = await Job.countDocuments(filters);
    const jobs = await Job.find(filters)
      .populate('postedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    // Attach applicants count to each job by aggregating Application documents
    try {
      // Use the jobs' _id values directly (they come from .lean() as ObjectId)
      const jobIds = jobs.map((j) => j._id).filter(Boolean);
      if (jobIds.length > 0) {
        // aggregate total counts and breakdown by status per job
        const agg = await Application.aggregate([
          { $match: { jobId: { $in: jobIds } } },
          { $group: { _id: { jobId: '$jobId', status: '$status' }, count: { $sum: 1 } } },
        ]);

        const counts = {}; // total per job
        const statusMap = {}; // per-job status breakdown

        agg.forEach((a) => {
          const jobIdStr = String(a._id.jobId);
          counts[jobIdStr] = (counts[jobIdStr] || 0) + a.count;
          statusMap[jobIdStr] = statusMap[jobIdStr] || {};
          statusMap[jobIdStr][a._id.status || 'applied'] = a.count;
        });

        // attach counts and summaries to job objects
        jobs.forEach((j) => {
          const id = String(j._id || j.id);
          j.applicantsCount = counts[id] || 0;
          j.applicationSummary = statusMap[id] || {};
        });
      }
    } catch (e) {
      console.warn('getMyPostedJobs: failed to aggregate application counts', e && e.message);
    }

    return res.status(200).json({ total, page, limit, jobs });
  } catch (err) {
    console.error('getMyPostedJobs error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /jobs/alumni/:idOrName - list jobs posted by a specific alumni (authenticated users can view)
exports.listJobsByAlumni = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const identifier = req.params.id || req.params.idOrName || req.params.name || req.query.id || req.query.name;
    if (!identifier) return res.status(400).json({ message: 'Provide alumni id or name as param or query' });

    let user;
    if (mongoose.Types.ObjectId.isValid(String(identifier))) {
      user = await User.findById(identifier).select('_id name role');
    } else {
      const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&');
      const re = new RegExp('^' + escapeRegExp(String(identifier).trim()) + '$', 'i');
      user = await User.findOne({ name: re }).select('_id name role');
    }

    if (!user) return res.status(404).json({ message: 'Alumni not found' });

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 20));

    const filters = { postedBy: user._id };
    if (req.query.q) {
      const rx = { $regex: String(req.query.q), $options: 'i' };
      filters.$or = [{ title: rx }, { description: rx }, { company: rx }];
    }

    if (req.query.isActive !== undefined) {
      const val = String(req.query.isActive).toLowerCase();
      if (val === 'true' || val === '1') filters.isActive = true;
      else if (val === 'false' || val === '0') filters.isActive = false;
    }

    const total = await Job.countDocuments(filters);
    const jobs = await Job.find(filters)
      .populate('postedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    return res.status(200).json({ alumni: { id: user._id, name: user.name, role: user.role }, total, page, limit, jobs });
  } catch (err) {
    console.error('listJobsByAlumni error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
    
// DELETE /jobs/applications/:id - withdraw an application (only owner/applicant)
exports.withdrawApplication = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const appId = req.params.id;
    if (!appId || !mongoose.Types.ObjectId.isValid(appId)) {
      return res.status(400).json({ message: 'Invalid application id' });
    }

    const application = await Application.findById(appId);
    if (!application) return res.status(404).json({ message: 'Application not found' });

    // only the applicant (owner) can withdraw their application
    if (String(application.applicantId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Forbidden: only application owner can withdraw' });
    }

    await Application.findByIdAndDelete(appId);

    return res.status(200).json({ message: 'Application withdrawn' });
  } catch (err) {
    console.error('withdrawApplication error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

// DELETE /jobs/:id - delete a job (only job owner or admin)
exports.deleteJob = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const jobId = req.params.id;
    if (!jobId || !mongoose.Types.ObjectId.isValid(jobId)) {
      return res.status(400).json({ message: 'Invalid job id' });
    }

    const job = await Job.findById(jobId);
    if (!job) return res.status(404).json({ message: 'Job not found' });

    const requesterId = String(req.user.id);
    const isOwner = String(job.postedBy) === requesterId;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) return res.status(403).json({ message: 'Forbidden: only job owner or admin can delete' });

    // delete job
    await Job.findByIdAndDelete(jobId);

    // optional: delete related applications
    try {
      await Application.deleteMany({ jobId });
    } catch (e) {
      console.warn('Failed to delete related applications for job', jobId, e.message || e);
    }

    return res.status(200).json({ message: 'Job deleted' });
  } catch (err) {
    console.error('deleteJob error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /jobs/search?q=keyword - search jobs by skill or role name (public)
exports.searchJobs = async (req, res) => {
  try {
    const q = req.query.q || req.query.qs || req.query.keyword;
    if (!q || !String(q).trim()) return res.status(400).json({ message: 'Query parameter `q` is required' });

    const keyword = String(q).trim();
    // create regex for partial, case-insensitive matches
    const rx = { $regex: keyword.split(/[\s,]+/).map(s => s.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')).join('|'), $options: 'i' };

    // Search in title, description, company, and an optional `skills` array field if present on Job
    const filters = { $or: [ { title: rx }, { description: rx }, { company: rx } ] };
    // if Job schema has `skills` array
    filters.$or.push({ skills: rx });

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 20));

    const total = await Job.countDocuments(filters);
    const results = await Job.find(filters)
      .select('-__v')
      .populate('postedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    return res.status(200).json({ total, page, limit, results });
  } catch (err) {
    console.error('searchJobs error:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
};


