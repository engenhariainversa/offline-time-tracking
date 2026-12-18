// What counts as a "native change" for the runtime version (fingerprint policy, see app.config.js).
//
// - ExpoConfigVersions: version / ios.buildNumber / android.versionCode stay OUT of the hash. The build number goes
//   up on every store build; if it counted, every build would get its own runtime and an OTA would reach only one.
// - ExpoConfigRuntimeVersionIfString: a fixed string runtimeVersion does not count.
// - PackageJsonAndroidAndIosScriptsIfNotContainRun: the "ios"/"android" package.json scripts do not count.
// - GitIgnore: .gitignore never changes the native app.
// Everything else (native libraries, config plugins, permissions, app.json, app.config.js) counts: changed, new build.
const { SourceSkips } = require('expo/fingerprint');

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips:
    SourceSkips.ExpoConfigVersions |
    SourceSkips.ExpoConfigRuntimeVersionIfString |
    SourceSkips.PackageJsonAndroidAndIosScriptsIfNotContainRun |
    SourceSkips.GitIgnore,
};
