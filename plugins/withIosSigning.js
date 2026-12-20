const { withXcodeProject } = require('expo/config-plugins');

/**
 * Persists Apple DEVELOPMENT_TEAM across `expo prebuild` runs.
 */
module.exports = function withIosSigning(config, { teamId } = {}) {
  const resolvedTeamId = teamId || process.env.APPLE_TEAM_ID;
  if (!resolvedTeamId) return config;

  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(configurations)) {
      const entry = configurations[key];
      if (!entry || typeof entry !== 'object' || !entry.buildSettings) continue;
      if (entry.buildSettings.PRODUCT_BUNDLE_IDENTIFIER) {
        entry.buildSettings.DEVELOPMENT_TEAM = resolvedTeamId;
      }
    }
    return cfg;
  });
};
