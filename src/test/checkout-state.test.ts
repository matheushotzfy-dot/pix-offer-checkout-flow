import { describe, expect, it } from 'vitest';
import { BRAZIL_STATE_CODES, normalizeBrazilState } from '../../supabase/functions/_shared/brazil-state';
import { checkoutSchema } from '@/lib/checkout';
describe('Estado do endereço da compra', () => {
 it.each([undefined, '', 'XX', 'estado não informado'])('não bloqueia a compra por UF %s', (state)=>{
  const result = checkoutSchema.parse({customer_name:'Cliente Teste',customer_email:'cliente@example.com',customer_cpf:'52998224725',customer_phone:'11999991234',address_street:'Rua Teste',address_neighborhood:'Centro',address_city:'São Paulo',address_state:state,shipping_method:'pac'});
  expect(result.address_state).toBe('');
 });
 it('permite escolher todas as 27 UFs oficiais sem opções inválidas',()=>{
  expect(BRAZIL_STATE_CODES).toEqual(['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO']);
  for (const uf of BRAZIL_STATE_CODES) expect(normalizeBrazilState(uf)).toBe(uf);
 });
 it.each([['São Paulo','SP'],['Rio de Janeiro','RJ'],['Mato Grosso','MT'],['Mato Grosso do Sul','MS'],['Rio Grande do Norte','RN'],['Paraíba','PB']])('aceita %s sem enviar para outro estado', (name,uf)=>{
  expect(normalizeBrazilState(name)).toBe(uf);
 });
 it('mantém uma UF válida e não inventa uma UF inválida',()=>{
  expect(normalizeBrazilState(' rj ')).toBe('RJ'); expect(normalizeBrazilState('XX')).toBe('');
 });
 it('aceita e-mail com espaços externos e endereço sem número ou CEP',()=>{
  const result = checkoutSchema.parse({customer_name:'Cliente Teste',customer_email:' cliente@example.com ',customer_cpf:'52998224725',customer_phone:'11999991234',address_street:'Rua Teste',address_neighborhood:'Centro',address_city:'São Paulo',address_state:'São Paulo',shipping_method:'pac'});
  expect(result.customer_email).toBe('cliente@example.com');expect(result.address_state).toBe('SP');expect(result.cep).toBeUndefined();
 });
});
