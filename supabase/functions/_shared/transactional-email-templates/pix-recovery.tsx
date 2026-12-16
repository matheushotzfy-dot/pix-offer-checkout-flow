import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr, Img,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

interface Props {
  firstName?: string
  checkoutUrl?: string
  productTitle?: string
  quantity?: number
  amount?: string
  productImage?: string
}

const Email = ({
  firstName = 'cliente',
  checkoutUrl = 'https://id-preview--01134d11-b9a3-4fe4-b17d-7c9e70b1ca9b.lovable.app',
  productTitle = 'Vivenpro · Guarda-chuva dobrável',
  quantity = 1,
  amount = 'R$ 24,99',
  productImage = 'https://id-preview--01134d11-b9a3-4fe4-b17d-7c9e70b1ca9b.lovable.app/email/kit-1.jpg',
}: Props) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>Seu PIX ainda está te esperando — finalize em 1 clique</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={header}>
          <Text style={brand}>VIVENPRO</Text>
          <Heading style={h1}>Seu pedido está te esperando</Heading>
        </Section>

        <Section style={{ padding: '28px 32px 8px' }}>
          <Text style={p}>Oi, <strong>{firstName}</strong>!</Text>
          <Text style={p}>
            Notamos que você começou seu pedido mas o pagamento via PIX ainda não foi concluído.
            <strong> Garantimos seu preço promocional por mais algumas horas.</strong>
          </Text>
        </Section>

        <Section style={card}>
          <Img src={productImage} width="100" alt={productTitle} style={{ borderRadius: 8 }} />
          <Text style={cardTitle}>{productTitle}</Text>
          <Text style={cardMeta}>Quantidade: <strong>{quantity}</strong></Text>
          <Text style={cardAmount}>{amount}</Text>
        </Section>

        <Section style={{ padding: '20px 32px', textAlign: 'center' as const }}>
          <Button href={checkoutUrl} style={btnPrimary}>Finalizar meu pedido</Button>
          <Text style={smallMuted}>Pagamento aprovado na hora via PIX</Text>
        </Section>

        <Hr style={hr} />
        <Section style={{ padding: '16px 32px 28px' }}>
          <Text style={footer}>
            💎 Garantia de 7 dias · Frete rápido para todo Brasil<br />
            Se já pagou, ignore este e-mail — pode levar alguns minutos pra confirmar.
          </Text>
        </Section>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: 'Seu PIX ainda está te esperando — finalize em 1 clique',
  displayName: 'Recuperação de PIX',
  previewData: {
    firstName: 'Maria',
    checkoutUrl: 'https://id-preview--01134d11-b9a3-4fe4-b17d-7c9e70b1ca9b.lovable.app',
    productTitle: 'Vivenpro · 1 guarda-chuva dobrável',
    quantity: 1,
    amount: 'R$ 24,99',
  },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif', color: '#1a1a1a' }
const container = { maxWidth: '600px', margin: '0 auto', backgroundColor: '#ffffff' }
const header = { backgroundColor: '#0a0a0a', padding: '28px 32px', textAlign: 'center' as const }
const brand = { color: '#1d4ed8', fontSize: '11px', fontWeight: 700, letterSpacing: '3px', margin: 0 }
const h1 = { color: '#ffffff', fontSize: '24px', fontWeight: 800, margin: '6px 0 0' }
const p = { fontSize: '15px', lineHeight: 1.6, color: '#333', margin: '10px 0' }
const card = { backgroundColor: '#f6f8fe', borderRadius: '12px', margin: '16px 32px', padding: '20px', textAlign: 'center' as const }
const cardTitle = { fontSize: '16px', fontWeight: 700, margin: '10px 0 4px' }
const cardMeta = { fontSize: '14px', color: '#4a4a4a', margin: '4px 0' }
const cardAmount = { fontSize: '20px', fontWeight: 800, margin: '6px 0 0' }
const btnPrimary = { backgroundColor: '#1d4ed8', color: '#0a0a0a', padding: '16px 32px', borderRadius: '8px', fontWeight: 700, fontSize: '15px', textDecoration: 'none' }
const smallMuted = { fontSize: '12px', color: '#8a8a8a', margin: '10px 0 0' }
const hr = { borderColor: '#eee', margin: '8px 32px' }
const footer = { fontSize: '12px', color: '#8a8a8a', lineHeight: 1.6, textAlign: 'center' as const, margin: 0 }
