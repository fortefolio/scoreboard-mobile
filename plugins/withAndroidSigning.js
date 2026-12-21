const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Configures Android release signing from MYAPP_UPLOAD_* Gradle properties or env vars
 * so `expo prebuild` never reverts release builds back to debug.keystore.
 */
module.exports = function withAndroidSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;
    let contents = cfg.modResults.contents;

    if (!contents.includes('MYAPP_UPLOAD_STORE_FILE')) {
      contents = contents.replace(
        /signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\}\s*\}/,
        (match) => `${match.slice(0, -1)}
        release {
            def storeFileProp = findProperty('MYAPP_UPLOAD_STORE_FILE') ?: System.getenv('MYAPP_UPLOAD_STORE_FILE')
            if (storeFileProp) {
                storeFile file(storeFileProp)
                storePassword(findProperty('MYAPP_UPLOAD_STORE_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_STORE_PASSWORD'))
                keyAlias(findProperty('MYAPP_UPLOAD_KEY_ALIAS') ?: System.getenv('MYAPP_UPLOAD_KEY_ALIAS'))
                keyPassword(findProperty('MYAPP_UPLOAD_KEY_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_KEY_PASSWORD'))
            }
        }
    }`
      );

      contents = contents.replace(
        /release\s*\{\s*(?:\/\/[^\n]*\n\s*)*signingConfig\s+signingConfigs\.debug/,
        `release {
            signingConfig((findProperty('MYAPP_UPLOAD_STORE_FILE') ?: System.getenv('MYAPP_UPLOAD_STORE_FILE')) ? signingConfigs.release : signingConfigs.debug)`
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
};
