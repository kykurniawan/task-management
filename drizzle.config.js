require('dotenv').config();


module.exports = {
  schema: './src/models/*.js',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
};
