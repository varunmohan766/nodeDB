// require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host: process.env.CLIENT_A_DB_HOST,
    user: process.env.CLIENT_A_DB_USER,
    password: process.env.CLIENT_A_DB_PASSWORD,
    database: process.env.CLIENT_A_DB_NAME
});

module.exports = pool;