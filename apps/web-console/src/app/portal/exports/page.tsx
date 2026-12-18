import { PageHeader } from '@/components/portal/PageParts'
import { ExportTable } from '@/components/portal/ExportTable'
import { listCustomerDpps } from '@/lib/customer-api'

export default async function ExportsPage() {
  const list = await listCustomerDpps({ limit: 500 })

  return (
    <div className="page">
      <PageHeader
        title="Audit exports"
        lede="Bundle passports into one signed ZIP: canonical JSON-LD bodies, original VC envelopes, a hash-chained audit slice and a receipt signed by the issuer DID. Ready for a Tier 1 audit."
      />

      <ExportTable rows={list.items} />
    </div>
  )
}
