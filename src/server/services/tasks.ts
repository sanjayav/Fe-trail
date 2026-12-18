/**
 * Data-collection tasks: data requests, delegation chains, submission and review.
 *
 * Task subject encoding (tasks has no subject columns, so `batchRef` carries it):
 *   batchRef = 'trace_unit:<uuid>' | 'party:<uuid>' | 'site:<uuid>'
 *   batchRef = '<uuid>'            → trace unit id (legacy / seed)
 *   batchRef = '<code>'            → trace unit code (heat / coil number)
 *   batchRef null + passportId     → passport
 *   batchRef null                  → product
 *
 * Pure server code (no next/*). Server actions do auth, audit and revalidation.
 */
import { and, asc, desc, eq, inArray, isNull, or, type SQL } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  dataPoints,
  files,
  memberships,
  parties,
  processSteps,
  products,
  sites,
  tasks,
  traceUnits,
  users,
  type SourceKind,
  type TaskStatus,
  type Verification,
} from '@/server/db/schema'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { recordDataPoint, type SubjectType } from './datapoints'
import { partyOwnerKind, type OwnerKind } from './process'

export type TaskRow = typeof tasks.$inferSelect

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface TaskSubject {
  type: SubjectType
  id: string
}

export function encodeSubject(s: { type: SubjectType; id: string } | null): string | null {
  if (!s || s.type === 'product' || s.type === 'passport') return null
  return `${s.type}:${s.id}`
}

function isPlainCode(ref: string): boolean {
  return !/^(trace_unit|party|site):/.test(ref) && !UUID_RE.test(ref)
}

/** Subject from a task, given trace-unit ids for plain heat/coil codes. */
function subjectFromRef(task: TaskRow, codeToId: Map<string, string>): TaskSubject | null {
  const ref = task.batchRef?.trim()
  if (ref) {
    const m = /^(trace_unit|party|site):(.+)$/.exec(ref)
    if (m && m[1] && m[2]) return { type: m[1] as SubjectType, id: m[2] }
    if (UUID_RE.test(ref)) return { type: 'trace_unit', id: ref }
    const id = codeToId.get(ref)
    if (id) return { type: 'trace_unit', id }
  }
  if (task.passportId) return { type: 'passport', id: task.passportId }
  if (task.productId) return { type: 'product', id: task.productId }
  return null
}

async function codeMap(tenantId: string, rows: TaskRow[]): Promise<Map<string, string>> {
  const codes = [...new Set(rows.map((r) => r.batchRef?.trim()).filter((r): r is string => !!r && isPlainCode(r)))]
  if (!codes.length) return new Map()
  const found = await db
    .select({ id: traceUnits.id, code: traceUnits.code, kind: traceUnits.kind })
    .from(traceUnits)
    .where(and(eq(traceUnits.tenantId, tenantId), inArray(traceUnits.code, codes)))
  // prefer the heat when a code exists at several levels
  const out = new Map<string, string>()
  for (const f of found) if (!out.has(f.code) || f.kind === 'heat') out.set(f.code, f.id)
  return out
}

/** Resolve the data-point subject a task writes to. */
export async function taskSubject(tenantId: string, task: TaskRow): Promise<TaskSubject | null> {
  return subjectFromRef(task, await codeMap(tenantId, [task]))
}

export interface SubjectLabel {
  type: SubjectType
  id: string
  code: string | null
  kind: string | null
  name: string | null
  nameZh: string | null
}

async function labelSubjects(tenantId: string, subjects: TaskSubject[]): Promise<Map<string, SubjectLabel>> {
  const out = new Map<string, SubjectLabel>()
  const ids = (t: SubjectType) =>
    [...new Set(subjects.filter((s) => s.type === t).map((s) => s.id))].filter((x) => UUID_RE.test(x))
  const tuIds = ids('trace_unit')
  const partyIds = ids('party')
  const siteIds = ids('site')
  const productIds = ids('product')
  if (tuIds.length) {
    const rows = await db
      .select({ id: traceUnits.id, code: traceUnits.code, kind: traceUnits.kind })
      .from(traceUnits)
      .where(and(eq(traceUnits.tenantId, tenantId), inArray(traceUnits.id, tuIds)))
    for (const r of rows)
      out.set(`trace_unit:${r.id}`, {
        type: 'trace_unit',
        id: r.id,
        code: r.code,
        kind: r.kind,
        name: null,
        nameZh: null,
      })
  }
  if (partyIds.length) {
    const rows = await db
      .select({ id: parties.id, name: parties.name, nameZh: parties.nameZh })
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), inArray(parties.id, partyIds)))
    for (const r of rows)
      out.set(`party:${r.id}`, { type: 'party', id: r.id, code: null, kind: null, name: r.name, nameZh: r.nameZh })
  }
  if (siteIds.length) {
    const rows = await db
      .select({ id: sites.id, name: sites.name, nameZh: sites.nameZh, bpns: sites.bpns })
      .from(sites)
      .where(and(eq(sites.tenantId, tenantId), inArray(sites.id, siteIds)))
    for (const r of rows)
      out.set(`site:${r.id}`, { type: 'site', id: r.id, code: r.bpns, kind: null, name: r.name, nameZh: r.nameZh })
  }
  if (productIds.length) {
    const rows = await db
      .select({ id: products.id, name: products.name, nameZh: products.nameZh, grade: products.gradeEn })
      .from(products)
      .where(and(eq(products.tenantId, tenantId), inArray(products.id, productIds)))
    for (const r of rows)
      out.set(`product:${r.id}`, { type: 'product', id: r.id, code: null, kind: null, name: r.name, nameZh: r.nameZh })
  }
  return out
}

export { labelSubjects }

// ─── list ────────────────────────────────────────────────────────────────────

export type TaskTab = 'mine' | 'out' | 'review' | 'all'

export interface TaskListItem {
  task: TaskRow
  productName: string | null
  productNameZh: string | null
  stepName: string | null
  stepNameZh: string | null
  subject: SubjectLabel | null
  assignee:
    | { type: 'user'; id: string; name: string }
    | { type: 'party'; id: string; name: string; nameZh: string | null; kind: OwnerKind }
    | null
}

export interface TaskScope {
  tenantId: string
  userId: string
  partyId: string | null
}

function tabWhere(scope: TaskScope, tab: TaskTab): SQL | undefined {
  const mine = scope.partyId
    ? or(eq(tasks.assigneeUserId, scope.userId), eq(tasks.assigneePartyId, scope.partyId))
    : eq(tasks.assigneeUserId, scope.userId)
  switch (tab) {
    case 'mine':
      return mine
    case 'out':
      return eq(tasks.createdBy, scope.userId)
    case 'review':
      return and(eq(tasks.status, 'submitted'), isNull(tasks.delegatedFromTaskId))
    case 'all':
      return undefined
  }
}

export async function taskCounts(scope: TaskScope): Promise<Record<TaskTab, number>> {
  const tabs: TaskTab[] = ['mine', 'out', 'review', 'all']
  const counts = await Promise.all(
    tabs.map(async (tab) => {
      const w = tabWhere(scope, tab)
      const rows = await db
        .select({ id: tasks.id, status: tasks.status })
        .from(tasks)
        .where(and(eq(tasks.tenantId, scope.tenantId), w))
      // "my tasks" counts only what still needs action
      const n = tab === 'mine' ? rows.filter((r) => r.status === 'open' || r.status === 'rejected').length : rows.length
      return [tab, n] as const
    }),
  )
  return Object.fromEntries(counts) as Record<TaskTab, number>
}

export async function listTasks(scope: TaskScope, tab: TaskTab, extra?: SQL): Promise<TaskListItem[]> {
  const rows = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.tenantId, scope.tenantId), tabWhere(scope, tab), extra))
    .orderBy(desc(tasks.updatedAt))
    .limit(300)
  return decorate(scope.tenantId, rows)
}

/** Tasks visible in the supplier portal: assigned to the party / user, or delegated out by them. */
export async function listPortalTasks(scope: TaskScope): Promise<TaskListItem[]> {
  const conds: SQL[] = [eq(tasks.assigneeUserId, scope.userId), eq(tasks.createdBy, scope.userId)]
  if (scope.partyId) conds.push(eq(tasks.assigneePartyId, scope.partyId))
  const rows = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.tenantId, scope.tenantId), or(...conds)))
    .orderBy(desc(tasks.updatedAt))
    .limit(300)
  return decorate(scope.tenantId, rows)
}

export async function decorate(tenantId: string, rows: TaskRow[]): Promise<TaskListItem[]> {
  if (rows.length === 0) return []
  const productIds = [...new Set(rows.map((r) => r.productId).filter((x): x is string => !!x))]
  const stepIds = [...new Set(rows.map((r) => r.stepId).filter((x): x is string => !!x))]
  const userIds = [...new Set(rows.map((r) => r.assigneeUserId).filter((x): x is string => !!x))]
  const partyIds = [...new Set(rows.map((r) => r.assigneePartyId).filter((x): x is string => !!x))]
  const [prodRows, stepRows, userRows, partyRows] = await Promise.all([
    productIds.length
      ? db
          .select({ id: products.id, name: products.name, nameZh: products.nameZh })
          .from(products)
          .where(and(eq(products.tenantId, tenantId), inArray(products.id, productIds)))
      : [],
    stepIds.length
      ? db
          .select({ id: processSteps.id, name: processSteps.name, nameZh: processSteps.nameZh })
          .from(processSteps)
          .where(and(eq(processSteps.tenantId, tenantId), inArray(processSteps.id, stepIds)))
      : [],
    userIds.length ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds)) : [],
    partyIds.length
      ? db
          .select({
            id: parties.id,
            name: parties.name,
            nameZh: parties.nameZh,
            kind: parties.kind,
            roles: parties.roles,
            tier: parties.tier,
          })
          .from(parties)
          .where(and(eq(parties.tenantId, tenantId), inArray(parties.id, partyIds)))
      : [],
  ])
  const codes = await codeMap(tenantId, rows)
  const subjects = rows.map((r) => subjectFromRef(r, codes))
  const labels = await labelSubjects(
    tenantId,
    subjects.filter((s): s is TaskSubject => !!s),
  )
  const prodById = new Map(prodRows.map((p) => [p.id, p]))
  const stepById = new Map(stepRows.map((s) => [s.id, s]))
  const userById = new Map(userRows.map((u) => [u.id, u]))
  const partyById = new Map(partyRows.map((p) => [p.id, p]))
  return rows.map((task, i) => {
    const prod = task.productId ? prodById.get(task.productId) : undefined
    const step = task.stepId ? stepById.get(task.stepId) : undefined
    const subj = subjects[i]
    let assignee: TaskListItem['assignee'] = null
    if (task.assigneeType === 'party' && task.assigneePartyId) {
      const p = partyById.get(task.assigneePartyId)
      if (p) assignee = { type: 'party', id: p.id, name: p.name, nameZh: p.nameZh, kind: partyOwnerKind(p) }
    } else if (task.assigneeUserId) {
      const u = userById.get(task.assigneeUserId)
      if (u) assignee = { type: 'user', id: u.id, name: u.name }
    }
    return {
      task,
      productName: prod?.name ?? null,
      productNameZh: prod?.nameZh ?? null,
      stepName: step?.name ?? null,
      stepNameZh: step?.nameZh ?? null,
      subject: subj
        ? (labels.get(`${subj.type}:${subj.id}`) ?? { ...subj, code: null, kind: null, name: null, nameZh: null })
        : null,
      assignee,
    }
  })
}

// ─── detail ──────────────────────────────────────────────────────────────────

export async function getTask(tenantId: string, taskId: string): Promise<TaskRow | null> {
  if (!UUID_RE.test(taskId)) return null
  const [t] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.tenantId, tenantId), eq(tasks.id, taskId)))
    .limit(1)
  return t ?? null
}

/** Ancestors (root first) of a task. */
export async function ancestors(tenantId: string, task: TaskRow): Promise<TaskRow[]> {
  const out: TaskRow[] = []
  let parentId = task.delegatedFromTaskId
  const seen = new Set<string>([task.id])
  while (parentId && !seen.has(parentId) && out.length < 10) {
    seen.add(parentId)
    const p = await getTask(tenantId, parentId)
    if (!p) break
    out.unshift(p)
    parentId = p.delegatedFromTaskId
  }
  return out
}

/** All descendants (breadth-first) of a task. */
export async function descendants(tenantId: string, taskId: string): Promise<TaskRow[]> {
  const out: TaskRow[] = []
  let frontier = [taskId]
  const seen = new Set<string>([taskId])
  for (let depth = 0; depth < 10 && frontier.length; depth++) {
    const rows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.tenantId, tenantId), inArray(tasks.delegatedFromTaskId, frontier)))
      .orderBy(asc(tasks.createdAt))
    frontier = []
    for (const r of rows) {
      if (seen.has(r.id)) continue
      seen.add(r.id)
      out.push(r)
      frontier.push(r.id)
    }
  }
  return out
}

export interface SubmissionView {
  id: string
  attributeKey: string
  value: unknown
  unit: string | null
  sourceKind: SourceKind
  verification: Verification
  verifiedAt: Date | null
  verifiedByName: string | null
  submittedByName: string | null
  submittedByPartyName: string | null
  evidenceFileId: string | null
  evidenceName: string | null
  rowHash: string
  taskId: string | null
  createdAt: Date
}

/** Latest submitted data point per attribute for the task tree. */
export async function taskSubmissions(tenantId: string, taskIds: string[]): Promise<SubmissionView[]> {
  if (!taskIds.length) return []
  const rows = await db
    .select({ dp: dataPoints, userName: users.name, partyName: parties.name })
    .from(dataPoints)
    .leftJoin(users, eq(users.id, dataPoints.submittedByUserId))
    .leftJoin(parties, eq(parties.id, dataPoints.submittedByPartyId))
    .where(and(eq(dataPoints.tenantId, tenantId), inArray(dataPoints.taskId, taskIds)))
    .orderBy(desc(dataPoints.createdAt))
  const verifierIds = [...new Set(rows.map((r) => r.dp.verifiedBy).filter((x): x is string => !!x))]
  const fileIds = [...new Set(rows.map((r) => r.dp.evidenceFileId).filter((x): x is string => !!x))]
  const [verifiers, fileRows] = await Promise.all([
    verifierIds.length
      ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, verifierIds))
      : [],
    fileIds.length ? db.select({ id: files.id, name: files.name }).from(files).where(inArray(files.id, fileIds)) : [],
  ])
  const vById = new Map(verifiers.map((v) => [v.id, v.name]))
  const fById = new Map(fileRows.map((f) => [f.id, f.name]))
  const seen = new Set<string>()
  const out: SubmissionView[] = []
  for (const { dp, userName, partyName } of rows) {
    if (seen.has(dp.attributeKey)) continue
    seen.add(dp.attributeKey)
    out.push({
      id: dp.id,
      attributeKey: dp.attributeKey,
      value: dp.value,
      unit: dp.unit,
      sourceKind: dp.sourceKind,
      verification: dp.verification,
      verifiedAt: dp.verifiedAt,
      verifiedByName: dp.verifiedBy ? (vById.get(dp.verifiedBy) ?? null) : null,
      submittedByName: userName,
      submittedByPartyName: partyName,
      evidenceFileId: dp.evidenceFileId,
      evidenceName: dp.evidenceFileId ? (fById.get(dp.evidenceFileId) ?? null) : null,
      rowHash: dp.rowHash,
      taskId: dp.taskId,
      createdAt: dp.createdAt,
    })
  }
  return out
}

export async function getTaskDetail(tenantId: string, taskId: string) {
  const task = await getTask(tenantId, taskId)
  if (!task) return null
  const [anc, desc_] = await Promise.all([ancestors(tenantId, task), descendants(tenantId, task.id)])
  const chainRows = [...anc, task, ...desc_]
  const decorated = await decorate(tenantId, chainRows)
  const self = decorated.find((d) => d.task.id === task.id)
  if (!self) return null
  const subject = await taskSubject(tenantId, task)
  const submissions = await taskSubmissions(tenantId, [task.id, ...desc_.map((d) => d.id)])
  const [creator] = task.createdBy
    ? await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, task.createdBy)).limit(1)
    : []
  return {
    ...self,
    subjectRef: subject,
    chain: decorated,
    ancestors: decorated.filter((d) => anc.some((a) => a.id === d.task.id)),
    descendants: decorated.filter((d) => desc_.some((a) => a.id === d.task.id)),
    submissions,
    creatorName: creator?.name ?? null,
    attributes: task.attributeKeys.map((k) => ATTRIBUTE_BY_KEY[k]).filter((a) => !!a),
  }
}

export type TaskDetail = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>

// ─── pickers ─────────────────────────────────────────────────────────────────

export async function assigneeOptions(tenantId: string) {
  const [userRows, partyRows] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.kind, 'internal')))
      .orderBy(asc(users.name)),
    db
      .select({
        id: parties.id,
        name: parties.name,
        nameZh: parties.nameZh,
        kind: parties.kind,
        roles: parties.roles,
        tier: parties.tier,
        parentPartyId: parties.parentPartyId,
      })
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), inArray(parties.kind, ['supplier', 'third_party'])))
      .orderBy(asc(parties.tier), asc(parties.name)),
  ])
  return { users: userRows, parties: partyRows.map((p) => ({ ...p, ownerKind: partyOwnerKind(p) })) }
}

/** Colleagues (same party) and direct sub-suppliers for a portal user. */
export async function portalDelegateOptions(tenantId: string, partyId: string) {
  const [colleagues, subs] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.partyId, partyId)))
      .orderBy(asc(users.name)),
    db
      .select({
        id: parties.id,
        name: parties.name,
        nameZh: parties.nameZh,
        kind: parties.kind,
        roles: parties.roles,
        tier: parties.tier,
        parentPartyId: parties.parentPartyId,
      })
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), eq(parties.parentPartyId, partyId)))
      .orderBy(asc(parties.name)),
  ])
  return { users: colleagues, parties: subs.map((p) => ({ ...p, ownerKind: partyOwnerKind(p) })) }
}

// ─── mutations ───────────────────────────────────────────────────────────────

export interface CreateTaskInput {
  tenantId: string
  createdBy: string
  productId: string
  stepId?: string | null
  subject: TaskSubject | null
  attributeKeys: string[]
  assignee: { type: 'user'; id: string } | { type: 'party'; id: string }
  dueAt?: Date | null
  title?: string
  titleZh?: string | null
}

async function defaultTitle(tenantId: string, input: CreateTaskInput): Promise<{ title: string; titleZh: string }> {
  let stepName: string | null = null
  let stepNameZh: string | null = null
  if (input.stepId) {
    const [s] = await db
      .select({ name: processSteps.name, nameZh: processSteps.nameZh })
      .from(processSteps)
      .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.id, input.stepId)))
      .limit(1)
    stepName = s?.name ?? null
    stepNameZh = s?.nameZh ?? null
  }
  let code: string | null = null
  if (input.subject?.type === 'trace_unit') {
    const labels = await labelSubjects(tenantId, [input.subject])
    code = labels.get(`trace_unit:${input.subject.id}`)?.code ?? null
  }
  const first = input.attributeKeys[0] ? ATTRIBUTE_BY_KEY[input.attributeKeys[0]] : undefined
  const what = stepName ?? first?.label ?? 'Data'
  const whatZh = stepNameZh ?? first?.labelZh ?? '数据'
  return {
    title: `${what} data${code ? ` · ${code}` : ''}`,
    titleZh: `${whatZh}数据${code ? ` · ${code}` : ''}`,
  }
}

export async function createTask(input: CreateTaskInput): Promise<TaskRow> {
  const t = input.title
    ? { title: input.title, titleZh: input.titleZh ?? null }
    : await defaultTitle(input.tenantId, input)
  const [row] = await db
    .insert(tasks)
    .values({
      tenantId: input.tenantId,
      productId: input.productId,
      stepId: input.stepId ?? null,
      passportId: input.subject?.type === 'passport' ? input.subject.id : null,
      batchRef: encodeSubject(input.subject),
      title: t.title,
      titleZh: t.titleZh,
      attributeKeys: input.attributeKeys,
      assigneeType: input.assignee.type,
      assigneeUserId: input.assignee.type === 'user' ? input.assignee.id : null,
      assigneePartyId: input.assignee.type === 'party' ? input.assignee.id : null,
      status: 'open',
      dueAt: input.dueAt ?? null,
      createdBy: input.createdBy,
    })
    .returning()
  if (!row) throw new Error('insert failed')
  return row
}

export async function delegateTask(input: {
  tenantId: string
  parent: TaskRow
  createdBy: string
  assignee: { type: 'user'; id: string } | { type: 'party'; id: string }
  attributeKeys?: string[]
  dueAt?: Date | null
}): Promise<TaskRow> {
  const p = input.parent
  const keys = input.attributeKeys?.length
    ? input.attributeKeys.filter((k) => p.attributeKeys.includes(k))
    : p.attributeKeys
  const [row] = await db
    .insert(tasks)
    .values({
      tenantId: input.tenantId,
      productId: p.productId,
      stepId: p.stepId,
      passportId: p.passportId,
      batchRef: p.batchRef,
      title: p.title,
      titleZh: p.titleZh,
      attributeKeys: keys,
      assigneeType: input.assignee.type,
      assigneeUserId: input.assignee.type === 'user' ? input.assignee.id : null,
      assigneePartyId: input.assignee.type === 'party' ? input.assignee.id : null,
      delegatedFromTaskId: p.id,
      status: 'open',
      dueAt: input.dueAt ?? p.dueAt,
      createdBy: input.createdBy,
    })
    .returning()
  if (!row) throw new Error('insert failed')
  return row
}

export async function setTaskStatus(tenantId: string, taskId: string, status: TaskStatus, reviewNote?: string | null) {
  await db
    .update(tasks)
    .set({ status, updatedAt: new Date(), ...(reviewNote !== undefined ? { reviewNote } : {}) })
    .where(and(eq(tasks.tenantId, tenantId), eq(tasks.id, taskId)))
}

export function sourceKindFor(membershipKind: string, partyRoles: string[] = []): SourceKind {
  if (membershipKind === 'supplier') return 'supplier'
  void partyRoles
  if (membershipKind === 'third_party') return 'lab'
  return 'manual'
}

export interface SubmittedValue {
  attributeKey: string
  value: unknown
  evidenceFileId: string | null
}

/**
 * Record each value as a data point on the task's subject, mark the task
 * submitted and propagate "submitted" up the delegation chain so the root task
 * lands in the reviewer's queue.
 */
export async function submitTask(input: {
  tenantId: string
  task: TaskRow
  values: SubmittedValue[]
  sourceKind: SourceKind
  userId: string
  partyId: string | null
  locale?: 'en' | 'zh-CN'
}): Promise<{ dataPointIds: string[]; propagatedTo: string[] }> {
  const subject = await taskSubject(input.tenantId, input.task)
  if (!subject) throw new Error('task_has_no_subject')
  const ids: string[] = []
  for (const v of input.values) {
    const row = await recordDataPoint({
      tenantId: input.tenantId,
      subjectType: subject.type,
      subjectId: subject.id,
      attributeKey: v.attributeKey,
      value: v.value,
      sourceKind: input.sourceKind,
      taskId: input.task.id,
      submittedByUserId: input.userId,
      submittedByPartyId: input.partyId,
      evidenceFileId: v.evidenceFileId,
      locale: input.locale ?? null,
    })
    ids.push(row.id)
  }
  await setTaskStatus(input.tenantId, input.task.id, 'submitted', null)
  const anc = await ancestors(input.tenantId, input.task)
  const propagated: string[] = []
  for (const a of anc) {
    if (a.status === 'open' || a.status === 'rejected') {
      await setTaskStatus(input.tenantId, a.id, 'submitted', null)
      propagated.push(a.id)
    }
  }
  return { dataPointIds: ids, propagatedTo: propagated }
}

/**
 * Accept / reject a task tree. Accept: every current submission becomes
 * `reviewed` (lab submissions stay `third_party_verified`). Reject: they become
 * `rejected` and the note is stored on every task in the tree.
 */
export async function reviewTask(input: {
  tenantId: string
  task: TaskRow
  reviewerId: string
  decision: 'accept' | 'reject'
  note: string | null
}): Promise<{ taskIds: string[]; dataPointIds: string[] }> {
  const desc_ = await descendants(input.tenantId, input.task.id)
  const taskIds = [input.task.id, ...desc_.map((d) => d.id)]
  const subs = await taskSubmissions(input.tenantId, taskIds)
  const now = new Date()
  for (const s of subs) {
    const verification: Verification =
      input.decision === 'reject'
        ? 'rejected'
        : s.verification === 'third_party_verified' || s.sourceKind === 'lab'
          ? 'third_party_verified'
          : 'reviewed'
    await db
      .update(dataPoints)
      .set({ verification, verifiedBy: input.reviewerId, verifiedAt: now })
      .where(and(eq(dataPoints.tenantId, input.tenantId), eq(dataPoints.id, s.id)))
  }
  const status: TaskStatus = input.decision === 'accept' ? 'accepted' : 'rejected'
  for (const id of taskIds) await setTaskStatus(input.tenantId, id, status, input.note)
  return { taskIds, dataPointIds: subs.map((s) => s.id) }
}

/** Open-task summary for the portal home. */
export async function portalSummary(scope: TaskScope) {
  const items = await listPortalTasks(scope)
  const now = Date.now()
  const assigned = items.filter(
    (i) => i.task.assigneeUserId === scope.userId || (scope.partyId && i.task.assigneePartyId === scope.partyId),
  )
  const open = assigned.filter((i) => i.task.status === 'open' || i.task.status === 'rejected')
  const overdue = open.filter((i) => i.task.dueAt && i.task.dueAt.getTime() < now)
  const recent = assigned.filter((i) => i.task.status === 'submitted' || i.task.status === 'accepted').slice(0, 5)
  let subCount = 0
  if (scope.partyId) {
    const subs = await db
      .select({ id: parties.id })
      .from(parties)
      .where(and(eq(parties.tenantId, scope.tenantId), eq(parties.parentPartyId, scope.partyId)))
    subCount = subs.length
  }
  return { open, overdue, recent, subCount }
}

export async function getPartyCard(tenantId: string, partyId: string) {
  const [p] = await db
    .select()
    .from(parties)
    .where(and(eq(parties.tenantId, tenantId), eq(parties.id, partyId)))
    .limit(1)
  if (!p) return null
  let parent: { name: string; nameZh: string | null } | null = null
  if (p.parentPartyId) {
    const [pp] = await db
      .select({ name: parties.name, nameZh: parties.nameZh })
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), eq(parties.id, p.parentPartyId)))
      .limit(1)
    parent = pp ?? null
  }
  return { ...p, ownerKind: partyOwnerKind(p), parent }
}
