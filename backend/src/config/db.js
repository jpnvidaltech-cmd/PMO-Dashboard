// backend/src/config/db.js - Configuración del Pool de PostgreSQL
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'dashmch_db',
  user: process.env.DB_USER || 'dashmch_user',
  password: process.env.DB_PASSWORD || 'dashmch_secure_pass',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Error inesperado en el cliente de base de datos inactivo:', err);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};
