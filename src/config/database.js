require('dotenv').config();

const { drizzle } = require('drizzle-orm/postgres-js');
const postgres = require('postgres');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is required');
}

const queryClient = postgres(process.env.DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
  onnotice: () => { },
});

const db = drizzle(queryClient);

async function testConnection() {
  try {
    await queryClient`SELECT 1 as test`;
    return true;
  } catch (error) {
    throw new Error(`Database connection failed: ${error.message}`);
  }
}

async function closeConnection() {
  try {
    await queryClient.end();
  } catch {
    // ignore close errors
  }
}

module.exports = {
  db,
  queryClient,
  testConnection,
  closeConnection,
};