const { existsSync } = require('node:fs');

/** @param {import('expo/config').ConfigContext} context */
module.exports = ({ config }) => {
  const firebase = process.env.GOOGLE_SERVICES_JSON ||
    (existsSync('./google-services.json') ? './google-services.json' : undefined);
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
  return {
    ...config,
    android: { ...config.android, googleServicesFile: firebase },
    extra: { ...config.extra, androidPush: !!firebase, androidMaps: !!mapsKey },
    plugins: [
      ...config.plugins,
      ...(mapsKey ? [['react-native-maps', { androidGoogleMapsApiKey: mapsKey }]] : []),
    ],
  };
};
