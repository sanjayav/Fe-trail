/**
 * Fe Trail RBAC vocabulary — roles are named bundles of permissions, granted at
 * a scope (org / product / masterdata area / process step / party / passport).
 * Inheritance flows downward: an org-scoped grant covers every product, step
 * and passport in the tenant. Enforced by `can()` in src/server/auth/rbac.ts.
 */
import type { RoleKey, ScopeType } from '@/server/db/schema'

export const PERMISSIONS = [
  'org.manage', // company profile, identifiers, plan
  'team.manage', // invite users, grant/revoke roles
  'brand.manage', // passport page designer
  'product.manage', // catalogue CRUD, data-set choice, product admins
  'masterdata.edit', // sites, materials, certificates (scope: masterdata area)
  'supplier.invite', // invite suppliers / sub-suppliers
  'supplier.delegate', // hand supplier onboarding to someone else
  'process.edit', // process map editor
  'task.assign', // create / assign data tasks
  'data.submit', // fill tasks, upload evidence
  'data.review', // accept / reject submissions
  'production.record', // record heats, slabs, coils
  'passport.create',
  'passport.approve',
  'passport.publish', // sign + publish, revise, suspend, revoke
  'compliance.view', // CBAM, compliance views
  'audit.read',
] as const
export type Permission = (typeof PERMISSIONS)[number]

export interface RoleDef {
  key: RoleKey
  label: string
  labelZh: string
  side: 'producer' | 'supplier' | 'third_party' | 'customer'
  /** scopes this role may be granted at */
  scopes: ScopeType[]
  permissions: Permission[]
  description: string
  descriptionZh: string
}

export const ROLES: RoleDef[] = [
  {
    key: 'org_owner',
    label: 'Organisation owner',
    labelZh: '组织所有者',
    side: 'producer',
    scopes: ['org'],
    permissions: [...PERMISSIONS],
    description: 'Full control of the organisation, plan and every product.',
    descriptionZh: '完全控制组织、套餐及所有产品。',
  },
  {
    key: 'org_admin',
    label: 'Organisation admin',
    labelZh: '组织管理员',
    side: 'producer',
    scopes: ['org'],
    permissions: PERMISSIONS.filter((p) => p !== 'org.manage'),
    description: 'Team, roles, brand, catalogue, master data and all products.',
    descriptionZh: '管理团队、角色、品牌、产品目录、主数据及所有产品。',
  },
  {
    key: 'compliance_manager',
    label: 'Compliance manager',
    labelZh: '合规经理',
    side: 'producer',
    scopes: ['org'],
    permissions: ['compliance.view', 'passport.approve', 'data.review', 'audit.read'],
    description: 'CBAM and compliance views; approves passports.',
    descriptionZh: '查看 CBAM 与合规信息；审批护照。',
  },
  {
    key: 'auditor',
    label: 'Auditor',
    labelZh: '审计员',
    side: 'producer',
    scopes: ['org'],
    permissions: ['audit.read', 'compliance.view'],
    description: 'Read-only access including the audit trail.',
    descriptionZh: '只读访问，包括审计追踪。',
  },
  {
    key: 'product_admin',
    label: 'Product admin',
    labelZh: '产品管理员',
    side: 'producer',
    scopes: ['product', 'org'],
    permissions: [
      'product.manage',
      'process.edit',
      'task.assign',
      'data.review',
      'production.record',
      'passport.create',
      'supplier.invite',
    ],
    description: 'Owns one product: process map, data tasks and passports.',
    descriptionZh: '负责单个产品：工艺流程、数据任务与护照。',
  },
  {
    key: 'data_steward',
    label: 'Data steward',
    labelZh: '数据管理专员',
    side: 'producer',
    scopes: ['masterdata', 'org'],
    permissions: ['masterdata.edit', 'supplier.invite', 'supplier.delegate'],
    description: 'Maintains one master-data area and can delegate onboarding.',
    descriptionZh: '维护某一主数据领域，并可委派入驻工作。',
  },
  {
    key: 'step_owner',
    label: 'Process step owner',
    labelZh: '工序负责人',
    side: 'producer',
    scopes: ['step'],
    permissions: ['data.submit', 'task.assign'],
    description: 'Provides the data for one process step; may delegate to a supplier.',
    descriptionZh: '提供某一工序的数据，可委派给供应商。',
  },
  {
    key: 'contributor',
    label: 'Contributor',
    labelZh: '数据填报人',
    side: 'producer',
    scopes: ['product', 'step', 'passport', 'org'],
    permissions: ['data.submit', 'production.record'],
    description: 'Fills assigned data tasks.',
    descriptionZh: '填写被分配的数据任务。',
  },
  {
    key: 'reviewer',
    label: 'Reviewer',
    labelZh: '审核人',
    side: 'producer',
    scopes: ['product', 'org'],
    permissions: ['data.review', 'passport.approve'],
    description: 'Accepts or rejects submissions and approves passport drafts.',
    descriptionZh: '接受或驳回提交的数据，并审批护照草稿。',
  },
  {
    key: 'publisher',
    label: 'Publisher',
    labelZh: '发布人',
    side: 'producer',
    scopes: ['product', 'org'],
    permissions: ['passport.publish'],
    description: 'Signs and publishes passports; revises, suspends or revokes them.',
    descriptionZh: '签署并发布护照；修订、暂停或撤销护照。',
  },
  {
    key: 'brand_manager',
    label: 'Brand manager',
    labelZh: '品牌经理',
    side: 'producer',
    scopes: ['org'],
    permissions: ['brand.manage'],
    description: 'Designs the public passport page.',
    descriptionZh: '设计公开护照页面。',
  },
  {
    key: 'supplier_admin',
    label: 'Supplier admin',
    labelZh: '供应商管理员',
    side: 'supplier',
    scopes: ['party'],
    permissions: ['data.submit', 'supplier.invite', 'task.assign', 'team.manage'],
    description: 'Manages their company, users and sub-suppliers; delegates tasks.',
    descriptionZh: '管理本公司信息、用户及下级供应商；可委派任务。',
  },
  {
    key: 'supplier_contributor',
    label: 'Supplier contributor',
    labelZh: '供应商填报人',
    side: 'supplier',
    scopes: ['party'],
    permissions: ['data.submit'],
    description: 'Fills tasks and uploads evidence for their company.',
    descriptionZh: '为本公司填写任务并上传证明材料。',
  },
  {
    key: 'lab',
    label: 'Lab / inspector',
    labelZh: '实验室 / 检验机构',
    side: 'third_party',
    scopes: ['party', 'step'],
    permissions: ['data.submit'],
    description: 'Submits test results and EN 10204 3.2 attestations.',
    descriptionZh: '提交检测结果及 EN 10204 3.2 证明。',
  },
  {
    key: 'verifier',
    label: 'Verifier',
    labelZh: '核查机构',
    side: 'third_party',
    scopes: ['party', 'passport', 'org'],
    permissions: ['data.review', 'compliance.view'],
    description: 'Verifies carbon footprint and recycled content claims.',
    descriptionZh: '核查碳足迹与再生含量声明。',
  },
  {
    key: 'customer_viewer',
    label: 'Customer / EU importer',
    labelZh: '客户 / 欧盟进口商',
    side: 'customer',
    scopes: ['party', 'passport'],
    permissions: ['compliance.view'],
    description: 'Sees legitimate-interest data for passports they received.',
    descriptionZh: '查看所收到护照中的合法利益方数据。',
  },
]

export const ROLE_BY_KEY: Record<RoleKey, RoleDef> = Object.fromEntries(ROLES.map((r) => [r.key, r])) as Record<
  RoleKey,
  RoleDef
>

/** Role keys that can only be held by external parties (supplier/lab/verifier/customer users). */
export const EXTERNAL_ROLES: RoleKey[] = ROLES.filter((r) => r.side !== 'producer').map((r) => r.key)
