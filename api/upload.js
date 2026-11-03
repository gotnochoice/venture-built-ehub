const { put } = require('@vercel/blob');
const { getPool } = require('../lib/db');
const { isSuspended, SUSPENDED_MESSAGE } = require('../lib/ehub/suspension');
const { respondError, respondSuccess, applyCors, verifyToken } = require('../lib/auth');

const MAX_SIZE_BYTES = 4 * 1024 * 1024; // 4MB - stays under Vercel's serverless request body limit

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return respondError(res, 405, 'Method not allowed');
  }

  // Only signed-in members can put files in storage - without this, anyone
  // who found the URL could fill the blob store with PDFs.
  if (!verifyToken(req)) {
    return respondError(res, 401, 'Please sign in to upload files.');
  }
  if (await isSuspended(getPool(), verifyToken(req).id)) {
    return res.status(403).json({ error: SUSPENDED_MESSAGE, suspended: true });
  }

  try {
    const { filename, contentType, dataBase64, kind } = req.body;
    const uploader = verifyToken(req);

    if (!filename || !dataBase64) {
      return respondError(res, 400, 'filename and dataBase64 are required');
    }

    const buffer = Buffer.from(dataBase64, 'base64');

    // Profile photos: the hub shrinks them on the device first, so a real
    // photo is well under this. Checked by magic bytes, not the file name.
    if (kind === 'avatar' || kind === 'project') {
      if (buffer.length > 800 * 1024) return respondError(res, 400, 'That photo is too large. Please try another.');
      const b = buffer;
      const type = (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ? 'image/jpeg'
        : (b[0] === 0x89 && b.subarray(1, 4).toString('ascii') === 'PNG') ? 'image/png'
        : (b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP') ? 'image/webp'
        : null;
      if (!type) return respondError(res, 400, 'Please upload a JPG, PNG or WebP photo.');
      const ext = type.split('/')[1].replace('jpeg', 'jpg');
      const folder = kind === 'project' ? 'projects' : 'avatars';
      const blob = await put(`${folder}/${uploader.id}.${ext}`, buffer, { access: 'public', contentType: type, addRandomSuffix: true });
      return respondSuccess(res, 200, { url: blob.url });
    }

    if (buffer.length > MAX_SIZE_BYTES) {
      return respondError(res, 400, 'File is too large. Please upload a file under 4MB.');
    }

    // Verify the actual file content is a PDF (magic bytes), not just the
    // client-supplied contentType/filename, which can be spoofed.
    const isPdf = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!isPdf) {
      return respondError(res, 400, 'Only PDF files are accepted.');
    }

    const blob = await put(filename, buffer, {
      access: 'public',
      contentType: 'application/pdf',
      addRandomSuffix: true,
    });

    respondSuccess(res, 200, { url: blob.url });
  } catch (error) {
    console.error('[upload]', error && error.message);
    // Storage not connected on the host: say so plainly instead of a vague failure.
    if (error && /credentials|BLOB_READ_WRITE_TOKEN|token/i.test(error.message || '')) {
      return respondError(res, 503, 'Photo uploads aren\'t switched on yet. The Venture Built team needs to connect file storage.');
    }
    if (error && /private/i.test(error.message || '') && /access|store/i.test(error.message || '')) {
      return respondError(res, 503, 'Photo uploads need a public file store. The Venture Built team needs to fix the storage setting.');
    }
    respondError(res, 500, 'File upload failed');
  }
};
