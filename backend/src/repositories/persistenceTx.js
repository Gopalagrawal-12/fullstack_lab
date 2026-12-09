import mongoose from 'mongoose';

let replicaSetSupport = null;

/**
 * Detect whether the connected MongoDB deployment supports multi-document transactions.
 * On replica sets we wrap persistence in a transaction; on standalone servers we execute
 * ordered idempotent upserts keyed by raceId (Rule 11).
 */
export async function runAtomicOrIdempotent(fn) {
  if (replicaSetSupport === null) {
    try {
      const admin = mongoose.connection.db.admin();
      const info = await admin.command({ hello: 1 });
      replicaSetSupport = Boolean(info?.setName);
    } catch {
      replicaSetSupport = false;
    }
  }

  if (!replicaSetSupport) {
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
