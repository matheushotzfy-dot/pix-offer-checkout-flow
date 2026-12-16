import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr, Img,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

interface Props {
  firstName?: string
  trackingCode?: string
  trackingUrl?: string
  orderUrl?: string
  productTitle?: string
  quantity?: number
  amount?: string
  productImage?: string
  address?: string
}

const Email = ({
  firstName = 'cliente',
  trackingCode = '--------',
  trackingUrl = '#',
  orderUrl = '#',
  productTitle = 'Vivenpro · Guarda-chuva dobrável',
  quantity = 1,
  amount = 'R$ 24,99',
  productImage = 'https://id-preview--01134d11-b9a3-4fe4-b17d-7c9e70b1ca9b.lovable.app/email/kit-1.jpg',
  address = '',
}: Props) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>Pedido {trackingCode} confirmado — acompanhe a entrega</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={header}>
          <Text style={brand}>VIVENPRO</Text>
          <Heading style={h1}>Pagamento confirmado ✓</Heading>
        </Section>

        <Section style={{ padding: '28px 32px 8px' }}>
          <Text style={p}>Olá, <strong>{firstName}</strong>!</Text>
          <Text style={p}>
            Recebemos seu pagamento e seu pedido já entrou em <strong>separação</strong>.
            Você receberá atualizações a cada etapa da entrega.
          </Text>
        </Section>

        <Section style={card}>
          <Img src={productImage} width="100" alt={productTitle} style={{ borderRadius: 8 }} />
          <Text style={cardLabel}>SEU PEDIDO</Text>
          <Text style={cardTitle}>{productTitle}</Text>
          <Text style={cardMeta}>Quantidade: <strong>{quantity}</strong></Text>
          <Text style={cardAmount}>{amount}</Text>
        </Section>

        <Section style={{ padding: '20px 32px' }}>
          <div style={trackBox}>
            <Text style={trackLabel}>CÓDIGO DE RASTREIO</Text>
            <Text style={trackCode}>{trackingCode}</Text>
          </div>
        </Section>

        <Section style={{ padding: '8px 32px 16px', textAlign: 'center' as const }}>
          <a href={trackingUrl} target="_blank" rel="noopener noreferrer" style={btnPrimary}>Rastrear pedido</a>
          <Text style={{ margin: '10px 0 0' }}>
            <a href={orderUrl} target="_blank" rel="noopener noreferrer" style={btnSecondary}>Ver pedido</a>
          </Text>
        </Section>

        {address ? (
          <Section style={{ padding: '8px 32px 24px' }}>
            <Text style={smallLabel}>ENDEREÇO DE ENTREGA</Text>
            <Text style={addressBox}>{address}</Text>
          </Section>
        ) : null}

        <Hr style={hr} />
        <Section style={{ padding: '16px 32px 28px' }}>
          <Text style={footer}>
            Prazo estimado: 5–10 dias úteis · Garantia de 7 dias.<br />
            Guarde este e-mail — o código <strong>{trackingCode}</strong> é sua chave de acesso ao pedido.
          </Text>
        </Section>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (d: Props) => `Pedido ${d.trackingCode ?? ''} confirmado — acompanhe a entrega`,
  displayName: 'Pedido confirmado',
  previewData: {
    firstName: 'Maria',
    trackingCode: 'ABC12345',
    trackingUrl: 'https://id-preview--01134d11-b9a3-4fe4-b17d-7c9e70b1ca9b.lovable.app/rastreio/ABC12345',
    orderUrl: 'https://id-preview--01134d11-b9a3-4fe4-b17d-7c9e70b1ca9b.lovable.app',
    productTitle: 'Vivenpro · 1 guarda-chuva dobrável',
    quantity: 1,
    amount: 'R$ 24,99',
    address: 'Rua Exemplo, 123 · Centro · São Paulo - SP · CEP 01000-000',
  },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif', color: '#1a1a1a' }
const container = { maxWidth: '600px', margin: '0 auto', backgroundColor: '#ffffff' }
const header = { backgroundColor: '#0a0a0a', padding: '28px 32px', textAlign: 'center' as const }
const brand = { color: '#1d4ed8', fontSize: '11px', fontWeight: 700, letterSpacing: '3px', margin: 0 }
const h1 = { color: '#ffffff', fontSize: '24px', fontWeight: 800, margin: '6px 0 0' }
const p = { fontSize: '15px', lineHeight: 1.6, color: '#333', margin: '10px 0' }
const card = { backgroundColor: '#f6f8fe', borderRadius: '12px', margin: '16px 32px', padding: '20px', textAlign: 'center' as const }
const cardLabel = { fontSize: '11px', fontWeight: 700, color: '#1d4ed8', letterSpacing: '1.5px', margin: '12px 0 2px' }
const cardTitle = { fontSize: '16px', fontWeight: 700, margin: '4px 0' }
const cardMeta = { fontSize: '14px', color: '#4a4a4a', margin: '4px 0' }
const cardAmount = { fontSize: '20px', fontWeight: 800, margin: '6px 0 0' }
const trackBox = { backgroundColor: '#0a0a0a', borderRadius: '12px', padding: '18px', textAlign: 'center' as const }
const trackLabel = { color: '#1d4ed8', fontSize: '11px', fontWeight: 700, letterSpacing: '2px', margin: 0 }
const trackCode = { color: '#ffffff', fontSize: '26px', fontWeight: 800, letterSpacing: '4px', margin: '6px 0 0', fontFamily: 'monospace' }
const btnPrimary = { backgroundColor: '#1d4ed8', color: '#0a0a0a', padding: '14px 26px', borderRadius: '8px', fontWeight: 700, fontSize: '14px', textDecoration: 'none' }
const btnSecondary = { backgroundColor: '#0a0a0a', color: '#ffffff', padding: '14px 26px', borderRadius: '8px', fontWeight: 700, fontSize: '14px', textDecoration: 'none' }
const smallLabel = { fontSize: '11px', fontWeight: 700, color: '#8a8a8a', letterSpacing: '1.5px', margin: '0 0 8px' }
const addressBox = { fontSize: '14px', lineHeight: 1.6, backgroundColor: '#f6f8fe', borderRadius: '10px', padding: '14px', margin: 0 }
const hr = { borderColor: '#eee', margin: '8px 32px' }
const footer = { fontSize: '12px', color: '#8a8a8a', lineHeight: 1.6, textAlign: 'center' as const, margin: 0 }
