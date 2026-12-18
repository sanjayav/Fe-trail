import { Download, FileUp, Upload } from 'lucide-react'

export const revalidate = 30

export default async function BatchImportPage() {
  const requiredCount = FIELDS.filter((f) => f.required).length
  return (
    <div className="page">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Batch import</h1>
          <p className="page-lede">
            Bulk-import passport data from CSV, Excel or SAP exports. Each row becomes one draft
            passport.
          </p>
        </div>
        <button type="button" className="btn-ghost">
          <Download className="h-3.5 w-3.5" />
          Download template
        </button>
      </header>

      {/* ── Upload zone ────────────────────────────────────────────────── */}
      <section className="mb-6 rounded-[var(--radius-lg)] border border-dashed border-[var(--surface-border-strong)] bg-[var(--surface-raised)] px-8 py-12 text-center transition-colors hover:border-[var(--color-accent)]">
        <div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-[var(--surface-recessed)] text-[var(--fg-subtle)]">
          <FileUp className="h-5 w-5" />
        </div>
        <p className="text-[14px] font-semibold text-[var(--fg-default)]">
          Drop a file here, or browse
        </p>
        <p className="mt-1 text-[12px] text-[var(--fg-subtle)]">
          .csv, .xlsx or .json · up to 10,000 rows per file
        </p>
        <button type="button" className="btn-primary mt-4">
          <Upload className="h-3.5 w-3.5" />
          Upload file
        </button>
      </section>

      {/* ── Field mapping guide ────────────────────────────────────────── */}
      <section className="panel mb-6">
        <header className="panel-head">
          <div>
            <p className="panel-title">Column reference</p>
            <p className="panel-sub">
              {FIELDS.length} columns · {requiredCount} required. Header names must match exactly.
            </p>
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Column</th>
                <th>Type</th>
                <th>Example</th>
                <th>Required</th>
              </tr>
            </thead>
            <tbody>
              {FIELDS.map((f) => (
                <tr key={f.column}>
                  <td className="whitespace-nowrap">
                    <span className="ident text-[var(--fg-default)]">{f.column}</span>
                  </td>
                  <td className="whitespace-nowrap">{f.type}</td>
                  <td className="whitespace-nowrap text-[var(--fg-subtle)]">{f.example}</td>
                  <td>
                    <span className={`chip ${f.required ? 'chip-info' : 'chip-neutral'}`}>
                      {f.required ? 'Required' : 'Optional'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Recent imports ──────────────────────────────────────────────── */}
      <section className="panel">
        <header className="panel-head">
          <p className="panel-title">Recent imports</p>
        </header>
        <div className="px-[18px] py-10 text-center">
          <p className="text-[13px] font-medium text-[var(--fg-default)]">No imports yet</p>
          <p className="mt-1 text-[12px] text-[var(--fg-subtle)]">
            Uploaded files and their row-level results will be listed here.
          </p>
        </div>
      </section>
    </div>
  )
}

const FIELDS = [
  {
    column: 'product_identifier',
    type: 'string',
    example: 'ECOZEN-SHG-99995-001',
    required: true,
  },
  { column: 'brand', type: 'string', example: 'EcoZen SHG 99.995', required: true },
  { column: 'alloy', type: 'IS / ASTM grade', example: 'IS 209:1992 — Zn99.995', required: true },
  { column: 'form', type: 'enum', example: 'sow_ingot', required: true },
  { column: 'weight_kg', type: 'number', example: '850', required: true },
  { column: 'cfp_kg_co2e_per_tonne', type: 'number', example: '950', required: true },
  { column: 'recycled_content_pct', type: 'number (0-100)', example: '5.0', required: true },
  {
    column: 'manufacturer_name',
    type: 'string',
    example: 'Hindustan Zinc Limited',
    required: true,
  },
  { column: 'manufacturing_date', type: 'ISO date', example: '2026-05-01', required: true },
  {
    column: 'manufacturing_facility',
    type: 'string',
    example: 'Chanderiya Lead-Zinc Smelter',
    required: false,
  },
  { column: 'energy_source', type: 'string', example: 'Serentica RE PDA (530 MW)', required: false },
  { column: 'certification', type: 'string', example: 'IZA Zinc Mark', required: false },
]
