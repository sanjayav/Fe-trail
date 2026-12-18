import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  AUDIT_ACTIONS,
  auditActionKey,
  auditActionLabel,
  humaniseAuditAction,
  type AuditTranslator,
} from '@/domain/audit-actions'

type Messages = { actions: Record<string, string>; entity: Record<string, string> }
const load = (locale: string) =>
  JSON.parse(readFileSync(new URL(`../messages/${locale}/audit.json`, import.meta.url), 'utf8')) as Messages
const en = load('en')
const zh = load('zh-CN')

function translator(messages: Messages): AuditTranslator {
  const get = (key: string): string | undefined => {
    const [group, name] = key.split('.')
    if (group !== 'actions' || !name) return undefined
    return messages.actions[name]
  }
  return Object.assign((key: string) => get(key) ?? key, { has: (key: string) => get(key) !== undefined })
}

describe('audit action labels', () => {
  it('maps every action to a distinct message key', () => {
    const keys = AUDIT_ACTIONS.map(auditActionKey)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it.each([
    ['en', en],
    ['zh-CN', zh],
  ])('labels every action in %s, with no stale labels', (_locale, messages) => {
    const keys = AUDIT_ACTIONS.map(auditActionKey).sort()
    expect(Object.keys(messages.actions).sort()).toEqual(keys)
    for (const label of Object.values(messages.actions)) expect(label.trim()).not.toBe('')
  })

  it('keeps en and zh-CN entity labels in step', () => {
    expect(Object.keys(zh.entity).sort()).toEqual(Object.keys(en.entity).sort())
  })

  it('never shows a raw key, even for an unknown action', () => {
    const t = translator(en)
    expect(auditActionLabel(t, 'team.role.grant', { capitalise: true })).toBe('Granted a role')
    expect(auditActionLabel(translator(zh), 'sample_data.loaded')).toBe('载入了示例数据')
    expect(auditActionLabel(t, 'legacy.thing_done')).toBe('legacy thing done')
    expect(humaniseAuditAction('access.request.approve')).toBe('access request approve')
  })
})
