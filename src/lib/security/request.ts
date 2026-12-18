/**
 * Request facts for server actions and route handlers.
 */
import { headers } from 'next/headers'
import { clientIpFrom } from './client-ip'

export async function requestIp(): Promise<string> {
  return clientIpFrom(await headers())
}
