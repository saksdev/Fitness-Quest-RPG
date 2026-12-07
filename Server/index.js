require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/dbconnection');
const { loadAndApplyRuntimeConfig } = require('./services/appConfigService');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    await loadAndApplyRuntimeConfig();
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (err) {
    console.error('MongoDB Connection Error:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
