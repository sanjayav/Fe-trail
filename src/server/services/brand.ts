/**
 * Brand theme service — the tenant's public passport presentation layer.
 * Branding is presentation only: changing it never re-signs a passport.
 */
import 'server-only'
import { and, asc, desc, eq } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { brandThemes, passports, products, type BrandPreset } from '@/server/db/schema'

export type BrandTheme = typeof brandThemes.$inferSelect

export const BRAND_DEFAULTS = {
  accent: '#2D5BD0',
  preset: 'editorial' as BrandPreset,
  showPlatformCredit: true,
}

export async function getBrandTheme(tenantId: string): Promise<BrandTheme | null> {
  const [row] = await db.select().from(brandThemes).where(eq(brandThemes.tenantId, tenantId)).limit(1)
  return row ?? null
}

export interface BrandThemeInput {
  accent: string
  preset: BrandPreset
  showPlatformCredit: boolean
  contactEmail: string | null
  tagline: string | null
  taglineZh: string | null
  /** undefined = keep, null = remove, string = new file id */
  logoFileId?: string | null
  logoDarkFileId?: string | null
}

export async function upsertBrandTheme(tenantId: string, input: BrandThemeInput, userId: string): Promise<BrandTheme> {
  const set = {
    accent: input.accent,
    preset: input.preset,
    showPlatformCredit: input.showPlatformCredit,
    contactEmail: input.contactEmail,
    tagline: input.tagline,
    taglineZh: input.taglineZh,
    updatedBy: userId,
    updatedAt: new Date(),
    ...(input.logoFileId !== undefined ? { logoFileId: input.logoFileId } : {}),
    ...(input.logoDarkFileId !== undefined ? { logoDarkFileId: input.logoDarkFileId } : {}),
  }
  const [row] = await db
    .insert(brandThemes)
    .values({ tenantId, ...set })
    .onConflictDoUpdate({ target: brandThemes.tenantId, set })
    .returning()
  if (!row) throw new Error('brand upsert failed')
  return row
}

/** The oldest published passport — used for the "View a live passport" link and the preview title. */
export async function firstPublishedPassport(tenantId: string): Promise<{
  upi: string
  productName: string
  productNameZh: string | null
  gradeEn: string
  gradeGb: string | null
} | null> {
  const [row] = await db
    .select({
      upi: passports.upi,
      productName: products.name,
      productNameZh: products.nameZh,
      gradeEn: products.gradeEn,
      gradeGb: products.gradeGb,
    })
    .from(passports)
    .innerJoin(products, and(eq(products.id, passports.productId), eq(products.tenantId, tenantId)))
    .where(and(eq(passports.tenantId, tenantId), eq(passports.state, 'published')))
    .orderBy(asc(passports.publishedAt), desc(passports.createdAt))
    .limit(1)
  return row ?? null
}
