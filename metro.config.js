// Metro can't follow the Windows junction npm creates for the local `file:` scoring-engine
// package, so resolve it straight from packages/ instead of node_modules.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const ENGINE = '@crickrate/scoring-engine';
const ENGINE_ENTRY = path.join(__dirname, 'packages/scoring-engine/src/index.js');

const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === ENGINE) return { type: 'sourceFile', filePath: ENGINE_ENTRY };
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
