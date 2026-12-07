const mongoose = require('mongoose');

async function runWithOptionalTransaction(work) {
  if (mongoose.connection.readyState !== 1 || typeof mongoose.startSession !== 'function') {
    return work(null);
  }

  let session = null;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const msg = err?.message || '';
    const isStandaloneError =
      msg.includes('Transaction numbers are only allowed on a replica set') ||
      msg.includes('does not support retryable writes') ||
      err?.code === 20;
    if (isStandaloneError) {
      return work(null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession().catch(() => {});
    }
  }
}

module.exports = { runWithOptionalTransaction };
