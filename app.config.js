// Extends app.json. google-services.json (from the Firebase console) is only referenced once
// it exists, so `expo start` keeps working before Firebase is set up. Native builds need it.
const fs = require('node:fs');
const path = require('node:path');

const GOOGLE_SERVICES = './google-services.json';

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(fs.existsSync(path.join(__dirname, GOOGLE_SERVICES)) ? { googleServicesFile: GOOGLE_SERVICES } : {}),
  },
});
