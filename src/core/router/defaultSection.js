import { ROUTES_HOME } from '@/core/configs/configRoutes';

const CREATE_WALLET_NAMES = new Set([
  ROUTES_HOME.CREATE_WALLET.NAME,
  ROUTES_HOME.CREATE_WALLET_SOFTWARE_OVERVIEW.NAME,
  ROUTES_HOME.CREATE_WALLET_SOFTWARE_MNEMONIC.NAME,
  ROUTES_HOME.CREATE_WALLET_SOFTWARE_KEYSTORE.NAME
]);

const TOOLS_NAMES = new Set([
  ROUTES_HOME.TOOLS.NAME,
  ROUTES_HOME.CONVERT_UNITS.NAME
]);

const getDefaultSection = (route, isOfflineApp = false) => {
  const name = route && route.name;
  if (name === ROUTES_HOME.ACCESS_WALLET.NAME) return 'access';
  if (isOfflineApp && name === ROUTES_HOME.HOME.NAME) return 'access';
  if (CREATE_WALLET_NAMES.has(name)) return 'create';
  if (TOOLS_NAMES.has(name)) return 'tools';
  if (name === ROUTES_HOME.HELP.NAME) return 'help';
  if (name === ROUTES_HOME.HOME.NAME) return 'home';
  const matched = (route && route.matched) || [];
  if (matched.some(r => r.path === ROUTES_HOME.CREATE_WALLET.PATH)) {
    return 'create';
  }
  return '';
};

const isDarkDefaultSection = (route, isOfflineApp = false) => {
  const section = getDefaultSection(route, isOfflineApp);
  return section === 'access' || section === 'create';
};

export { getDefaultSection, isDarkDefaultSection };
