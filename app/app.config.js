const pkg = require('./package.json');
// 0.3.1 -> 301. Goes up with every release so that new versions install as updates.
const [major, minor, patch] = pkg.version.split('.').map(Number);
const fonts = '@expo-google-fonts/bricolage-grotesque';

module.exports = {
  name: 'File Cleaner',
  slug: 'file-cleaner',
  version: pkg.version,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  android: {
    package: 'com.badshah.filecleaner',
    versionCode: major * 10000 + minor * 100 + patch,
    adaptiveIcon: { backgroundColor: '#12306B', foregroundImage: './assets/icon-front.png' },
    allowBackup: false,
    // HARD RULE: this app never goes online. The build fails if the finished APK has this permission.
    blockedPermissions: ['android.permission.INTERNET', 'android.permission.SYSTEM_ALERT_WINDOW'],
  },
  plugins: [
    ['expo-build-properties', { android: { minSdkVersion: 30 } }],
    ['expo-font', { android: { fonts: [
      `node_modules/${fonts}/500Medium/BricolageGrotesque_500Medium.ttf`,
      `node_modules/${fonts}/700Bold/BricolageGrotesque_700Bold.ttf`,
      `node_modules/${fonts}/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf`,
    ] } }],
    './plugins/withReleaseSigning',
  ],
};
