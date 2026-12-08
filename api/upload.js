const { put } = require('@vercel/blob');
const { getPool } = require('../backend/db');
const { isSuspended, SUSPENDED_MESSAGE } = require('../backend/ehub/suspension');
const { respondError, respondSuccess, applyCors, verifyToken } = require('../backend/auth');

const MAX_SIZE_BYTES = 3 * 1024 * 1024; // 3MB - the file travels as base64 (a third bigger), and Vercel's request body limit is 4.5MB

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
      return respondError(res, 400, 'File is too large. Please upload a file under 3MB.');
    }

    // Documents for assignments (templates from admins, work handed in by members): PDF, Word, Excel or PowerPoint.
    // The kind of file is checked by its first bytes, not by the name or the type the browser claims.
    if (kind === 'document') {
      const ext = String(filename).toLowerCase().match(/\.([a-z0-9]{2,5})$/);
      const TYPES = {
        pdf: ['application/pdf', 'pdf'],
        docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'zip'],
        xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'zip'],
        pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'zip'],
        doc: ['application/msword', 'ole'], xls: ['application/vnd.ms-excel', 'ole'], ppt: ['application/vnd.ms-powerpoint', 'ole'],
      };
      const t = ext && TYPES[ext[1]];
      if (!t) return respondError(res, 400, 'Please upload a PDF, Word, Excel or PowerPoint file.');
      const b = buffer;
      const magicOk = t[1] === 'pdf' ? b.subarray(0, 5).toString('ascii') === '%PDF-'
        : t[1] === 'zip' ? (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04)
        : (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0);
      if (!magicOk) return respondError(res, 400, 'That file does not look like a real ' + ext[1].toUpperCase() + ' file.');
      const safeName = 'documents/' + String(filename).replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80);
      const blob = await put(safeName, buffer, { access: 'public', contentType: t[0], addRandomSuffix: true });
      return respondSuccess(res, 200, { url: blob.url });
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
