'use client'

import { useMemo, useState, useTransition } from 'react'
import { CheckCircle2, FileArchive } from 'lucide-react'

import { Button } from '@dpp/ui'

import { Callout, Panel, TableEmpty, TableScroll } from '@/components/portal/PageParts'
import type { CustomerDppRow } from '@/lib/customer-api'

interface ExportTableProps {
  rows: CustomerDppRow[]
}

export function ExportTable({ rows }: ExportTableProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [filterBrand, setFilterBrand] = useState<string>('all')
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [lastReceipt, setLastReceipt] = useState<{
    id: string
    bytes: number
    items: number
  } | null>(null)

  const brands = useMemo(() => {
    const set = new Set<string>()
    rows.forEach((r) => set.add(r.brand))
    return ['all', ...Array.from(set).sort()]
  }, [rows])

  const filtered = useMemo(
    () => (filterBrand === 'all' ? rows : rows.filter((r) => r.brand === filterBrand)),
    [rows, filterBrand],
  )

  const allSelectedInFilter = filtered.length > 0 && filtered.every((r) => selected.has(r.upi))

  function toggleAll() {
    setSelected((cur) => {
      const next = new Set(cur)
      if (allSelectedInFilter) filtered.forEach((r) => next.delete(r.upi))
      else filtered.forEach((r) => next.add(r.upi))
      return next
    })
  }

  function toggle(upi: string) {
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(upi)) next.delete(upi)
      else next.add(upi)
      return next
    })
  }

  async function exportSelected() {
    setError(null)
    setLastReceipt(null)
    const upis = Array.from(selected)
    if (upis.length === 0) {
      setError('Select at least one DPP to export.')
      return
    }
    start(async () => {
      try {
        const res = await fetch('/api/portal/export', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ upis }),
        })
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { detail?: string }
          throw new Error(body.detail ?? `HTTP ${res.status}`)
        }
        const blob = await res.blob()
        const receiptId = res.headers.get('X-Bundle-Receipt-Id') ?? 'bundle'
        const itemCount = Number(res.headers.get('X-Bundle-Item-Count') ?? upis.length)
        const sizeBytes = blob.size
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = `${receiptId}.zip`
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        URL.revokeObjectURL(url)
        setLastReceipt({ id: receiptId, bytes: sizeBytes, items: itemCount })
        setSelected(new Set())
      } catch (e) {
        setError(e instanceof Error ? e.message : 'export failed')
      }
    })
  }

  const countFor = (b: string) => (b === 'all' ? rows.length : rows.filter((r) => r.brand === b).length)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Filter by brand">
          {brands.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setFilterBrand(b)}
              aria-pressed={filterBrand === b}
              className="seg-item"
            >
              {b === 'all' ? 'All brands' : b}
              <span className="seg-count">{countFor(b)}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="tabular text-[13px] text-[var(--fg-subtle)]">
            {selected.size > 0 ? (
              <>
                <span className="font-medium text-[var(--fg-default)]">{selected.size}</span> selected
              </>
            ) : (
              'Select passports to bundle'
            )}
          </span>
          <Button
            onClick={exportSelected}
            disabled={selected.size === 0 || pending}
            loading={pending}
            leadingIcon={<FileArchive className="h-4 w-4" />}
          >
            {pending ? 'Building bundle…' : 'Export selected'}
          </Button>
        </div>
      </div>

      {error && (
        <Callout tone="danger" className="mb-4">
          {error}
        </Callout>
      )}
      {lastReceipt && (
        <Callout tone="success" className="mb-4">
          <span className="inline-flex flex-wrap items-center gap-x-1.5">
            <CheckCircle2 className="h-4 w-4" />
            Bundle <code className="ident !text-current">{lastReceipt.id}</code> ·{' '}
            {lastReceipt.items} {lastReceipt.items === 1 ? 'passport' : 'passports'} ·{' '}
            {(lastReceipt.bytes / 1024).toFixed(1)} KB · signed by issuer DID
          </span>
        </Callout>
      )}

      <Panel flush>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-10 !pr-0">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allSelectedInFilter}
                    onChange={toggleAll}
                    disabled={filtered.length === 0}
                    className="accent-[var(--color-accent)]"
                  />
                </th>
                <th>UPI</th>
                <th>Brand</th>
                <th>Grade</th>
                <th className="!text-right">Mass (kg)</th>
                <th className="!text-right">CFP (kg CO₂e/t)</th>
                <th className="!text-right">Recycled</th>
                <th>Verifier</th>
                <th>Issued</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {filtered.length === 0 && (
                <TableEmpty
                  colSpan={9}
                  title={rows.length === 0 ? 'No passports received yet' : 'No passports for this brand'}
                  hint={
                    rows.length === 0
                      ? 'Passports Hindustan Zinc sends you can be bundled and exported here.'
                      : 'Pick another brand above.'
                  }
                />
              )}
              {filtered.map((r) => {
                const isSel = selected.has(r.upi)
                return (
                  <tr key={r.upi} className={isSel ? '!bg-[var(--color-accent-soft)]' : ''}>
                    <td className="!pr-0">
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.upi}`}
                        checked={isSel}
                        onChange={() => toggle(r.upi)}
                        className="accent-[var(--color-accent)]"
                      />
                    </td>
                    <td>
                      <span className="ident block max-w-[260px] truncate" title={r.upi}>
                        {r.upi}
                      </span>
                    </td>
                    <td className="whitespace-nowrap !text-[var(--fg-default)]">{r.brand}</td>
                    <td className="whitespace-nowrap">{r.alloy}</td>
                    <td className="text-right">{Math.round(r.weightKg).toLocaleString()}</td>
                    <td className="text-right">{Math.round(r.cfpKgCo2ePerTonne).toLocaleString()}</td>
                    <td className="text-right">{r.recycledContentPct.toFixed(0)}%</td>
                    <td className="whitespace-nowrap">{r.verifierName ?? '—'}</td>
                    <td className="whitespace-nowrap">{r.issuedAt?.slice(0, 10) ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </>
  )
}
