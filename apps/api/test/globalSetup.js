import { MongoMemoryServer } from 'mongodb-memory-server-core';

/** One real (in-memory) MongoDB for the whole test run; each test file uses its own database. */
let mongo;
export async function setup({ provide }) {
  mongo = await MongoMemoryServer.create();
  provide('mongoUri', mongo.getUri());
}
export async function teardown() {
  await mongo?.stop();
}
