import mongoose from 'mongoose';

// Unknown fields in filters are dropped. Operator injection ({ "$gt": "" }) is blocked before it
// gets here: every input is schema-validated, and middleware/security.js rejects $-keys.
mongoose.set('strictQuery', true);

let pending = null;

/** One cached connection per process (serverless functions reuse it between invocations). */
export async function connectDb(uri) {
  if (!uri) return null;
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!pending) {
    pending = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 10, autoIndex: true })
      .then(async (m) => {
        await Promise.all(Object.values(m.models).map((model) => model.init()));
        return m.connection;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export const dbState = () => ['down', 'up', 'connecting', 'disconnecting'][mongoose.connection.readyState] ?? 'down';

export async function disconnectDb() {
  pending = null;
  await mongoose.disconnect();
}
