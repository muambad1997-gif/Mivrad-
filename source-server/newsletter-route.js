'use strict';

// Fastify plugin for MIVRAD email signups. Register with:
// fastify.register(require('./newsletter-route'))
// Writes only normalized email + signup timestamp to MIVRAD_SIGNUPS_CSV
// (defaults to ./data/mivrad-signups.csv). Ensure that directory is private
// and the CSV is excluded from version control before deploying.
const fs = require('node:fs/promises');
const path = require('node:path');
const filePath = path.resolve(process.env.MIVRAD_SIGNUPS_CSV || path.join(__dirname, 'data', 'mivrad-signups.csv'));
let writeQueue = Promise.resolve();
let initialized = false;

async function appendSignup(email) {
  const operation = writeQueue.then(async () => {
    await fs.mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    if (!initialized) {
      try { await fs.access(filePath); }
      catch { await fs.writeFile(filePath, 'email,created_at\n', { flag: 'wx', mode: 0o600 }).catch(err => { if (err.code !== 'EEXIST') throw err; }); }
      initialized = true;
    }
    const escaped = `"${email.replaceAll('"', '""')}"`;
    await fs.appendFile(filePath, `${escaped},${new Date().toISOString()}\n`, { mode: 0o600 });
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

module.exports = async function newsletterRoute(fastify) {
  fastify.post('/api/newsletter', {
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    schema: {
      body: {
        type: 'object', additionalProperties: false, required: ['email'],
        properties: { email: { type: 'string', minLength: 3, maxLength: 254, format: 'email' } }
      }
    }
  }, async (request, reply) => {
    const email = request.body.email.trim().toLowerCase();
    if (email.length > 254) return reply.code(400).send({ error: 'Adresse e-mail invalide.' });
    try {
      await appendSignup(email);
      return reply.code(202).send({ ok: true });
    } catch (error) {
      request.log.error({ err: error }, 'Unable to save MIVRAD signup');
      return reply.code(503).send({ error: 'Inscription momentanément indisponible.' });
    }
  });
};
