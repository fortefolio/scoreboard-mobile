const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Configures Android release signing from SCOREBOARD_UPLOAD_* / MYAPP_UPLOAD_*
 * Gradle properties, env vars, or macOS Keychain (`android-upload-store-pass`,
 * `android-upload-key-pass`) so `expo prebuild` never reverts release builds to debug.keystore.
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
                def keychainPass = { String service ->
                    if (!System.getProperty('os.name').toLowerCase().contains('mac')) return null
                    def proc = ['security', 'find-generic-password', '-s', service, '-w'].execute()
                    proc.waitFor()
                    return proc.exitValue() == 0 ? proc.text.trim() : null
                }
                storeFile file(storeFileProp)
                storePassword(findProperty('SCOREBOARD_UPLOAD_STORE_PASSWORD') ?: findProperty('MYAPP_UPLOAD_STORE_PASSWORD') ?: System.getenv('SCOREBOARD_UPLOAD_STORE_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_STORE_PASSWORD') ?: keychainPass('android-upload-store-pass'))
                keyAlias(findProperty('SCOREBOARD_UPLOAD_KEY_ALIAS') ?: findProperty('MYAPP_UPLOAD_KEY_ALIAS') ?: System.getenv('SCOREBOARD_UPLOAD_KEY_ALIAS') ?: System.getenv('MYAPP_UPLOAD_KEY_ALIAS'))
                keyPassword(findProperty('SCOREBOARD_UPLOAD_KEY_PASSWORD') ?: findProperty('MYAPP_UPLOAD_KEY_PASSWORD') ?: System.getenv('SCOREBOARD_UPLOAD_KEY_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_KEY_PASSWORD') ?: keychainPass('android-upload-key-pass'))
            }
        }
    }`
      );

      contents = contents.replace(
        /release\s*\{\s*(?:\/\/[^\n]*\n\s*)*signingConfig\s+signingConfigs\.debug/,
        `release {
            def hasUploadStore = (findProperty('SCOREBOARD_UPLOAD_STORE_FILE') ?: findProperty('MYAPP_UPLOAD_STORE_FILE') ?: System.getenv('SCOREBOARD_UPLOAD_STORE_FILE') ?: System.getenv('MYAPP_UPLOAD_STORE_FILE'))
            signingConfig(hasUploadStore ? signingConfigs.release : signingConfigs.debug)`
      );

      contents += `

gradle.taskGraph.whenReady { graph ->
    def isReleaseBuild = graph.allTasks.any { task ->
        task.name.toLowerCase().contains('release') &&
            (task.name.startsWith('assemble') || task.name.startsWith('bundle') || task.name.startsWith('sign'))
    }
    if (isReleaseBuild) {
        def rc = android.signingConfigs.release
        if (!rc.storeFile || !rc.storePassword || !rc.keyAlias || !rc.keyPassword) {
            throw new GradleException('Android release signing credentials missing (set SCOREBOARD_UPLOAD_* / MYAPP_UPLOAD_* or macOS Keychain entries). Refusing to fall back to debug.keystore.')
        }
    }
}
`;
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
};
