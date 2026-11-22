// Pins the Firebase Android BoM used by React Native Firebase.
// RNFB 27.x defaults to BoM 35, whose firebase-auth 25 ships Kotlin 2.4 metadata; React Native
// 0.88 compiles with Kotlin 2.2, so the RNFB auth module fails to build. BoM 34.19.0 (firebase-auth
// 24.2.0) is the newest that works. Remove this once React Native moves to Kotlin 2.3+.
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// @crickrate firebase-bom';

module.exports = function withFirebaseBom(config, { bom = '34.19.0' } = {}) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      // RNFB's documented override: project.ext['react-native'].versions.firebase.bom
      cfg.modResults.contents += `\n${MARKER}\nproject.ext {\n  set('react-native', [versions: [firebase: [bom: "${bom}"]]])\n}\n`;
    }
    return cfg;
  });
};
