import { type NotificationChannel } from '@prisma/client';
import { buildWhatsAppUrl } from './notifications.renderer';

export interface DeliverDemoInput {
  channel: NotificationChannel;
  recipientName?: string | null;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  subject?: string | null;
  body: string;
}

export interface DeliverDemoResult {
  status: 'DEMO_EMAIL_DELIVERED' | 'DEMO_WHATSAPP_DELIVERED' | 'DEMO_SENT';
  provider: 'SMTP_SANDBOX' | 'WHATSAPP_SANDBOX' | 'IN_APP_SANDBOX';
  whatsappUrl: string | null;
  deliveryMode: 'DEMO_SANDBOX';
  deliveredAt: string;
}

/**
 * Adaptador desacoplado de entrega en Modo Demo / Sandbox.
 * En modo 'demo' (por defecto) no realiza envíos reales externos y genera trazabilidad
 * completa para el Buzón Demo y enlaces wa.me verificables.
 */
export function deliverNotificationDemo(input: DeliverDemoInput): DeliverDemoResult {
  const mode = (process.env.NOTIFICATION_MODE || 'demo').toLowerCase();
  const deliveredAt = new Date().toISOString();

  if (input.channel === 'EMAIL') {
    return {
      status: 'DEMO_EMAIL_DELIVERED',
      provider: 'SMTP_SANDBOX',
      whatsappUrl: null,
      deliveryMode: mode === 'demo' ? 'DEMO_SANDBOX' : 'DEMO_SANDBOX',
      deliveredAt,
    };
  }

  if (input.channel === 'WHATSAPP') {
    return {
      status: 'DEMO_WHATSAPP_DELIVERED',
      provider: 'WHATSAPP_SANDBOX',
      whatsappUrl: buildWhatsAppUrl(input.recipientPhone, input.body),
      deliveryMode: mode === 'demo' ? 'DEMO_SANDBOX' : 'DEMO_SANDBOX',
      deliveredAt,
    };
  }

  return {
    status: 'DEMO_SENT',
    provider: 'IN_APP_SANDBOX',
    whatsappUrl: null,
    deliveryMode: 'DEMO_SANDBOX',
    deliveredAt,
  };
}
