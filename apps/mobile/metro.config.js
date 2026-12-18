const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

// expo/metro-config detects the workspace root (pnpm) by itself: do not set watchFolders or
// nodeModulesPaths by hand. Only NativeWind is layered on top.
module.exports = withNativeWind(getDefaultConfig(__dirname), { input: './global.css' });
