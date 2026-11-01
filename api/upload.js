const { put } = require('@vercel/blob');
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

  try {
    const { filename, contentType, dataBase64 } = req.body;

    if (!filename || !dataBase64) {
      return respondError(res, 400, 'filename and dataBase64 are required');
    }

    const buffer = Buffer.from(dataBase64, 'base64');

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
    console.error(error);
    respondError(res, 500, 'File upload failed');
  }
};
