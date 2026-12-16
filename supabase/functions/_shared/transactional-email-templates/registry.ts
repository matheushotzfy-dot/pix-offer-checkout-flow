import type { ComponentType } from 'npm:react@18.3.1'
import { template as orderConfirmed } from './order-confirmed.tsx'
import { template as pixRecovery } from './pix-recovery.tsx'

export interface TemplateEntry {
  component: ComponentType<any>
  subject: string | ((data: any) => string)
  displayName?: string
  previewData?: Record<string, any>
  to?: string
}

export const TEMPLATES: Record<string, TemplateEntry> = {
  'order-confirmed': orderConfirmed,
  'pix-recovery': pixRecovery,
}
