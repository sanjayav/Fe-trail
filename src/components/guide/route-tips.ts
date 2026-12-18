import type { TourId } from '@/domain/tours'

/**
 * "What can I do here?" — maps a pathname to a tip set (messages under
 * `guide.tips.<key>`), a recommended tour and related glossary terms.
 */
export type TipKey =
  | 'home'
  | 'passports'
  | 'passportNew'
  | 'passportDetail'
  | 'production'
  | 'tasks'
  | 'taskDetail'
  | 'products'
  | 'productDetail'
  | 'process'
  | 'suppliers'
  | 'supplierDetail'
  | 'masterData'
  | 'registry'
  | 'cbam'
  | 'copilot'
  | 'organisation'
  | 'team'
  | 'memberDetail'
  | 'access'
  | 'brand'
  | 'audit'
  | 'upgrade'
  | 'workspace'
  | 'portalHome'
  | 'portalTasks'
  | 'portalTaskDetail'
  | 'portalCompany'
  | 'portalSubSuppliers'
  | 'portalTeam'
  | 'general'

export interface RouteTips {
  key: TipKey
  tour: TourId | null
  terms: string[]
}

const RULES: [RegExp, TipKey, TourId | null, string[]][] = [
  [/^\/console\/?$/, 'home', 'welcome', ['dpp', 'sandbox']],
  [/^\/console\/passports\/new\/?$/, 'passportNew', 'productToPassport', ['heat', 'coil', 'dataSet']],
  [/^\/console\/passports\/[^/]+/, 'passportDetail', 'productToPassport', ['upi', 'accessTiers', 'signature']],
  [/^\/console\/passports\/?$/, 'passports', 'productToPassport', ['dpp', 'upi', 'carbonClass']],
  [/^\/console\/production/, 'production', 'productToPassport', ['heat', 'slab', 'coil']],
  [/^\/console\/tasks\/[^/]+/, 'taskDetail', 'supplierCollab', ['dataTask', 'delegate', 'evidence']],
  [/^\/console\/tasks/, 'tasks', 'supplierCollab', ['dataTask', 'delegate']],
  [/^\/console\/products\/[^/]+\/process/, 'process', 'productToPassport', ['processMap', 'stepOwner', 'bfBof']],
  [/^\/console\/products\/[^/]+/, 'productDetail', 'productToPassport', ['dataSet', 'cnCode', 'pcf']],
  [/^\/console\/products/, 'products', 'productToPassport', ['dataSet', 'bfBof', 'eaf']],
  [/^\/console\/suppliers\/[^/]+/, 'supplierDetail', 'supplierCollab', ['uscc', 'bpn', 'subSupplier']],
  [/^\/console\/suppliers/, 'suppliers', 'supplierCollab', ['subSupplier', 'uscc']],
  [/^\/console\/master-data/, 'masterData', null, ['installation', 'bpn', 'en10204']],
  [/^\/console\/registry/, 'registry', 'productToPassport', ['registry', 'evidence']],
  [/^\/console\/cbam\/copilot/, 'copilot', 'cbam', ['cbam', 'embeddedEmissions', 'defaultActual']],
  [/\/copilot(\/|$)/, 'copilot', 'cbam', ['cbam', 'embeddedEmissions', 'defaultActual']],
  [/^\/console\/cbam/, 'cbam', 'cbam', ['embeddedEmissions', 'precursor', 'defaultActual', 'cnCode']],
  [/^\/console\/organisation/, 'organisation', null, ['uscc', 'bpn']],
  [/\/access(\/|$)/, 'access', 'rolesAccess', ['roleScope']],
  [/^\/console\/team\/[^/]+/, 'memberDetail', 'rolesAccess', ['roleScope']],
  [/^\/console\/team/, 'team', 'rolesAccess', ['roleScope']],
  [/^\/console\/brand/, 'brand', null, ['accessTiers', 'dpp']],
  [/^\/console\/audit/, 'audit', 'rolesAccess', ['signature']],
  [/^\/console\/upgrade/, 'upgrade', null, ['sandbox']],
  [/\/workspace(\/|$)/, 'workspace', 'welcome', ['sandbox']],
  [/^\/portal\/?$/, 'portalHome', 'supplierWelcome', ['dataTask', 'subSupplier']],
  [/^\/portal\/tasks\/[^/]+/, 'portalTaskDetail', 'supplierWelcome', ['evidence', 'delegate']],
  [/^\/portal\/tasks/, 'portalTasks', 'supplierWelcome', ['dataTask', 'delegate']],
  [/^\/portal\/company/, 'portalCompany', 'supplierWelcome', ['uscc', 'bpn']],
  [/^\/portal\/sub-suppliers/, 'portalSubSuppliers', 'supplierWelcome', ['subSupplier']],
  [/^\/portal\/team/, 'portalTeam', null, ['roleScope']],
]

export function tipsFor(pathname: string): RouteTips {
  for (const [re, key, tour, terms] of RULES) {
    if (re.test(pathname)) return { key, tour, terms }
  }
  return { key: 'general', tour: null, terms: ['dpp'] }
}
