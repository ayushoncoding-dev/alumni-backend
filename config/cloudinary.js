const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const path = require('path');

const enabled = !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

if (enabled) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

async function uploadImage(filePath, options = {}) {
  if (!enabled) throw new Error('Cloudinary not configured');
  // options can include folder, public_id, transformation, etc.
  return cloudinary.uploader.upload(filePath, options);
}

module.exports = {
  enabled,
  uploadImage,
  cloudinary,
  // Multer upload middleware to accept single file uploads. Files are stored in `uploads/`.
  upload: multer({ dest: path.join(__dirname, '..', 'uploads') }),
};
