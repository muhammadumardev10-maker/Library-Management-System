const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const config = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { connectDB } = require('./config/db');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use((req, _res, next) => { req.body ??= {}; next(); });
let dbPromise;
app.use(async (req, res, next) => {
  try {
    dbPromise ||= connectDB();
    await dbPromise;
    next();
  } catch (err) {
    dbPromise = null;
    console.error(err);
    next(err);
  }
});
app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
