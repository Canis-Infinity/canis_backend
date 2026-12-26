const multer = require('multer');
const fs = require('fs');
const path = require('path');

function createDiskUpload({ destination, filename, limits, fileFilter }) {
  const storage = multer.diskStorage({
    destination(req, file, cb) {
      cb(null, destination);
    },
    filename(req, file, cb) {
      cb(null, filename(file));
    },
  });

  return multer({ storage, limits, fileFilter });
}

const loginFields = multer({ limits: { files: 0, fields: 2, fieldSize: 64 * 1024 } }).none();

function parseLoginFields(req, res, next) {
  loginFields(req, res, (error) => {
    if (error) return res.status(400).send('登入表單僅接受帳號與密碼，請確認欄位格式與大小');
    next();
  });
}

const profileUploadDirectory = path.join(__dirname, '../../public/uploads/profile');
fs.mkdirSync(profileUploadDirectory, { recursive: true });
const canisWorldUploadDirectory = path.join(__dirname, '../../public/uploads/canis-world');
fs.mkdirSync(canisWorldUploadDirectory, { recursive: true });

const profileImageUpload = createDiskUpload({
  destination: profileUploadDirectory,
  filename(file) {
    const extensions = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
    const extension = extensions[file.mimetype] || '.jpg';
    return `avatar-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;
  },
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    callback(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype));
  },
}).single('avatar');

const canisWorldMediaUpload = createDiskUpload({
  destination: canisWorldUploadDirectory,
  filename(file) {
    const extensions = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
    const extension = extensions[file.mimetype] || '.jpg';
    return `daily-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;
  },
  limits: { fileSize: 12 * 1024 * 1024, files: 8 },
  fileFilter(req, file, callback) {
    callback(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype));
  },
}).array('media', 8);

function uploadProfileImage(req, res, next) {
  profileImageUpload(req, res, (error) => {
    if (error) {
      error.statusCode = 400;
      return next(error);
    }
    if (!req.file) return res.status(400).send('請選擇 JPG、PNG 或 WEBP 圖片');
    next();
  });
}

function uploadCanisWorldMedia(req, res, next) {
  canisWorldMediaUpload(req, res, (error) => {
    if (error) {
      error.statusCode = 400;
      return next(error);
    }
    if (!req.files?.length) return res.status(400).send('請選擇 JPG、PNG 或 WEBP 圖片');
    next();
  });
}

module.exports = {
  parseLoginFields,
  uploadProfileImage,
  uploadCanisWorldMedia,
};
