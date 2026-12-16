const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const maxWorkers = Number(process.env.EXPO_METRO_MAX_WORKERS);

if (Number.isSafeInteger(maxWorkers) && maxWorkers > 0) {
  config.maxWorkers = maxWorkers;
}

module.exports = config;
