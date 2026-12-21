const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Configures Android release signing from SCOREBOARD_UPLOAD_* or MYAPP_UPLOAD_*
 * Gradle properties / env vars so `expo prebuild` never reverts release builds to debug.keystore.
 */
module.exports = function withAndroidSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;
    let contents = cfg.modResults.contents;

    if (!contents.includes('SCOREBOARD_UPLOAD_STORE_FILE')) {
      contents = contents.replace(
        /signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\}\s*\}/,
        (match) => `${match.slice(0, -1)}
        release {
            def storeFileProp = findProperty('SCOREBOARD_UPLOAD_STORE_FILE') ?: findProperty('MYAPP_UPLOAD_STORE_FILE') ?: System.getenv('SCOREBOARD_UPLOAD_STORE_FILE') ?: System.getenv('MYAPP_UPLOAD_STORE_FILE')
            if (storeFileProp) {
                storeFile file(storeFileProp)
                storePassword(findProperty('SCOREBOARD_UPLOAD_STORE_PASSWORD') ?: findProperty('MYAPP_UPLOAD_STORE_PASSWORD') ?: System.getenv('SCOREBOARD_UPLOAD_STORE_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_STORE_PASSWORD'))
                keyAlias(findProperty('SCOREBOARD_UPLOAD_KEY_ALIAS') ?: findProperty('MYAPP_UPLOAD_KEY_ALIAS') ?: System.getenv('SCOREBOARD_UPLOAD_KEY_ALIAS') ?: System.getenv('MYAPP_UPLOAD_KEY_ALIAS'))
                keyPassword(findProperty('SCOREBOARD_UPLOAD_KEY_PASSWORD') ?: findProperty('MYAPP_UPLOAD_KEY_PASSWORD') ?: System.getenv('SCOREBOARD_UPLOAD_KEY_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_KEY_PASSWORD'))
            }
        }
    }`
      );

      contents = contents.replace(
        /release\s*\{\s*(?:\/\/[^\n]*\n\s*)*signingConfig\s+signingConfigs\.debug/,
        `release {
            signingConfig((findProperty('SCOREBOARD_UPLOAD_STORE_FILE') ?: findProperty('MYAPP_UPLOAD_STORE_FILE') ?: System.getenv('SCOREBOARD_UPLOAD_STORE_FILE') ?: System.getenv('MYAPP_UPLOAD_STORE_FILE')) ? signingConfigs.release : signingConfigs.debug)`
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
};
