const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * The app shares its translations, types and formatting helpers with the
 * website (client/src). Packages those files import (luxon) always come from
 * the app's own node_modules, so there is one copy and the website need not be installed.
 */
const shared = path.resolve(__dirname, '../client/src');
config.watchFolders = [...(config.watchFolders ?? []), path.join(shared, 'lib'), path.join(shared, 'i18n')];

const fromApp = path.join(__dirname, 'package.json');
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const outside = context.originModulePath.startsWith(shared + path.sep) && !moduleName.startsWith('.');
  const ctx = outside ? { ...context, originModulePath: fromApp } : context;
  return (upstream ?? ctx.resolveRequest)(ctx, moduleName, platform);
};

module.exports = config;
