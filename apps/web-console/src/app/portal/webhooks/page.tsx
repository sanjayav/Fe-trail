import { PageHeader } from '@/components/portal/PageParts'
import { WebhookManager } from '@/components/portal/WebhookManager'
import { listWebhooks } from '@/lib/customer-api'

export default async function WebhooksPage() {
  const data = await listWebhooks()

  return (
    <div className="page">
      <PageHeader
        title="Webhooks"
        lede="Get every passport event pushed to your systems in real time. Deliveries are HMAC-SHA256 signed with a per-subscription secret and replay-protected; failed deliveries retry 5 times with exponential backoff before entering the dead-letter queue."
      />

      <WebhookManager initialItems={data.items} supportedEvents={data.supportedEvents} />
    </div>
  )
}
