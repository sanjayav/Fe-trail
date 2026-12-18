import { PageHeader } from '@/components/portal/PageParts'
import { IssueCredentialForm } from '@/components/verifier/IssueCredentialForm'

export default function IssuePage() {
  const today = new Date()
  const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1))
  const yearEnd = new Date(Date.UTC(today.getUTCFullYear(), 11, 31))

  return (
    <div className="page">
      <PageHeader
        title="Issue credential"
        lede="Sign a new annual CFP statement into the platform reference store. The prior active credential for the brand is marked superseded; rolling referencing passports forward is a separate, explicit step."
      />

      <IssueCredentialForm
        defaults={{
          brand: 'EcoZen SHG 99.995',
          periodFrom: yearStart.toISOString().slice(0, 10),
          periodTo: yearEnd.toISOString().slice(0, 10),
          valueKgCo2ePerTonne: 950,
          statementRef: `DNV-${today.getUTCFullYear()}-ASR-EcoZen`,
          verifierName: 'DNV Business Assurance India',
        }}
      />
    </div>
  )
}
