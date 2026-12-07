import { MongoMemoryServer } from 'mongodb-memory-server-core';

/**
 * Local development without Atlas: starts a throwaway in-memory MongoDB, then the API.
 * Data is lost when the process stops. Never used in production.
 */
const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('sk-music-dev');
process.env.NODE_ENV ??= 'development';
console.info('[dev] in-memory MongoDB started (data is temporary)');
await import('./server.js');
