'use strict';

const express = require('express');
const cors = require('cors');
require('dotenv').config();

// Initialize database (runs schema + seed on first launch)
require('./db');

const app = express();

app.use(cors({ origin: '*' }));
app.use(express.json());

app.use('/api/auth',     require('./routes/auth'));
app.use('/api/spots',    require('./routes/spots'));
app.use('/api/groups',   require('./routes/groups'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/friends',  require('./routes/friends'));
app.use('/api/users',    require('./routes/users'));

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Flare server running on port ${PORT}`);
});

module.exports = app;
