const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withShortCmakePath(config) {
  return withAppBuildGradle(config, (gradleConfig) => {
    let { contents } = gradleConfig.modResults;
    if (!contents.includes('CMAKE_OBJECT_PATH_MAX')) {
      contents = contents.replace(
        /(defaultConfig\s*\{[\s\S]*?buildConfigField[^\n]*\n)/,
        '$1        externalNativeBuild {\n            cmake {\n                arguments "-DCMAKE_OBJECT_PATH_MAX=235"\n            }\n        }\n'
      );
    }
    if (!contents.includes('buildStagingDirectory')) {
      contents = contents.replace(
        /(android\s*\{\s*\n)/,
        '$1    if (System.getProperty("os.name").toLowerCase().contains("win")) {\n        externalNativeBuild {\n            cmake {\n                buildStagingDirectory file("$rootDir/c")\n            }\n        }\n    }\n'
      );
    }
    gradleConfig.modResults.contents = contents;
    return gradleConfig;
  });
};
