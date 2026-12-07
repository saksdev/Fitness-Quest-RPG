require('dotenv').config();
const { connectDB, mongoose } = require('../config/dbconnection');
const { ActivityLog } = require('../models/ActivityLog');

/**
 * Idempotently marks historical manual ActivityLog records without a `source`
 * field as `source: 'legacy_manual'`. Never alters XP, Coins, dates, or records.
 */
async function markLegacyActivities() {
  const filter = {
    $or: [{ source: { $exists: false } }, { source: null }],
  };
  const result = await ActivityLog.updateMany(filter, {
    $set: { source: 'legacy_manual' },
  });
  return {
    matchedCount: result.matchedCount ?? result.n ?? 0,
    modifiedCount: result.modifiedCount ?? result.nModified ?? 0,
  };
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      const summary = await markLegacyActivities();
      console.log('Legacy ActivityLog migration completed:', summary);
      await mongoose.disconnect();
      process.exit(0);
    } catch (err) {
      console.error('Migration failed:', err);
      process.exit(1);
    }
  })();
}

module.exports = { markLegacyActivities };
