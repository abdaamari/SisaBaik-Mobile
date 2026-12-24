const { existsSync, appendFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const WORKMANAGER_PROGUARD_RULES = `
# Keep Room/WorkManager classes used by expo-notifications under R8
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class androidx.work.** { *; }
-keep class androidx.startup.** { *; }
`;

function withWorkManagerProguard(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const proguardPath = join(mod.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      if (existsSync(proguardPath)) {
        const current = readFileSync(proguardPath, 'utf8');
        if (!current.includes('androidx.room.RoomDatabase')) {
          appendFileSync(proguardPath, WORKMANAGER_PROGUARD_RULES);
        }
      }
      return mod;
    },
  ]);
}

/** @param {import('expo/config').ConfigContext} context */
module.exports = ({ config }) => {
  const firebase = process.env.GOOGLE_SERVICES_JSON ||
    (existsSync('./google-services.json') ? './google-services.json' : undefined);
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
  return withWorkManagerProguard({
    ...config,
    android: { ...config.android, googleServicesFile: firebase },
    extra: { ...config.extra, androidPush: !!firebase, androidMaps: !!mapsKey },
    plugins: [
      ...config.plugins,
      ...(mapsKey ? [['react-native-maps', { androidGoogleMapsApiKey: mapsKey }]] : []),
    ],
  });
};
