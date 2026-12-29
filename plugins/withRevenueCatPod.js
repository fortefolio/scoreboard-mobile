const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

/**
 * Pins `PurchasesHybridCommon` in `ios/Podfile` to RevenueCat's matching GitHub
 * tag read dynamically from `node_modules/react-native-purchases/RNPurchases.podspec`.
 * Newer 21.x versions aren't always indexed on CocoaPods trunk, which would otherwise
 * break `pod install` after `expo prebuild`.
 */
module.exports = function withRevenueCatPod(config) {
  return withDangerousMod(config, [
    "ios",
    async (cfg) => {
      const podspecPath = path.join(
        cfg.modRequest.projectRoot,
        "node_modules",
        "react-native-purchases",
        "RNPurchases.podspec"
      );
      const podfilePath = path.join(cfg.modRequest.platformProjectRoot, "Podfile");

      if (!fs.existsSync(podspecPath) || !fs.existsSync(podfilePath)) {
        return cfg;
      }

      const podspec = fs.readFileSync(podspecPath, "utf8");
      const match = podspec.match(/PurchasesHybridCommon['"]\s*,\s*['"]([^'"]+)['"]/);
      if (!match) {
        return cfg;
      }

      const version = match[1];
      const podLine = `  pod 'PurchasesHybridCommon', :git => 'https://github.com/revenuecat/purchases-hybrid-common.git', :tag => '${version}'`;

      let podfile = fs.readFileSync(podfilePath, "utf8");
      if (podfile.includes("pod 'PurchasesHybridCommon'")) {
        podfile = podfile.replace(
          /^\s*pod 'PurchasesHybridCommon',.*$/m,
          podLine
        );
      } else {
        podfile = podfile.replace(
          /(use_expo_modules!\s*\n)/,
          `$1\n${podLine}\n`
        );
      }

      fs.writeFileSync(podfilePath, podfile, "utf8");
      return cfg;
    },
  ]);
};
