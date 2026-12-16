import { act, fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheckoutForm } from '@/components/checkout/CheckoutForm';
import { cleanDigits, maskPhone } from '@/lib/checkout';
vi.mock('@/lib/identity', () => ({ saveIdentity: vi.fn() }));
vi.mock('@/lib/funnel', () => ({ trackFunnel: vi.fn() }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('Preenchimento da compra', () => {
 it('só envia depois de corrigir um CPF inválido, mantendo os demais dados',async()=>{
  const onSubmit=vi.fn();
  const {container}=render(<CheckoutForm amountCents={1999} submitting={false} onSubmit={onSubmit}/>);
  const values={customer_name:'Cliente Teste',customer_email:'checkout@example.com',customer_cpf:'11111111111',customer_phone:'11999991234',address_street:'Rua Teste',address_neighborhood:'Centro',address_city:'São Paulo',address_state:'SP'};
  for(const [name,value] of Object.entries(values)){
   const input=container.querySelector(`[name="${name}"]`);if(!input)throw new Error('Campo ausente');fireEvent.change(input,{target:{value}});
  }
  const form=container.querySelector('form');if(!form)throw new Error('Formulário ausente');
  await act(async()=>{fireEvent.submit(form);});expect(onSubmit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('CPF'),{target:{value:'52998224725'}});
  await act(async()=>{fireEvent.submit(form);});
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({customer_cpf:'52998224725',customer_email:'checkout@example.com',address_state:'SP'}),expect.anything());
 });
 it('mantém o telefone brasileiro completo ao colar com +55', () => {
  expect(maskPhone('+55 (11) 99999-1234')).toBe('(11) 99999-1234');
 });
 it('aceita campos opcionais ausentes sem lançar erro', () => {
  expect(cleanDigits(undefined)).toBe('');
 });
 it('não deixa uma resposta de CEP antigo substituir o endereço atual', async () => {
  let oldResponse: ((value: Response) => void) | undefined;
  vi.stubGlobal('fetch', vi.fn((url: string) => url.includes('01001000')
   ? new Promise<Response>(resolve => { oldResponse = resolve; })
   : Promise.resolve(Response.json({ logradouro: 'Rua Atual', bairro: 'Centro', localidade: 'Cidade Atual', uf: 'RJ' }))));
  const { container } = render(<CheckoutForm amountCents={1999} submitting={false} onSubmit={vi.fn()} />);
  const cep = container.querySelector('input[name="cep"]');
  if (!cep) throw new Error('Campo CEP ausente');
  fireEvent.change(cep, {target:{value:'01001000'}});
  fireEvent.change(cep, {target:{value:'20040002'}});
  await act(async () => { await Promise.resolve(); });
  await act(async () => { oldResponse?.(Response.json({logradouro:'Rua Antiga',bairro:'Antigo',localidade:'Cidade Antiga',uf:'SP'})); });
  expect(container.querySelector('input[name="address_street"]')).toHaveValue('Rua Atual');
 });
 it('mantém a rua manual quando a consulta de CEP termina depois da digitação', async () => {
  let resolveResponse: ((value: Response) => void) | undefined;
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { resolveResponse = resolve; })));
  const { container } = render(<CheckoutForm amountCents={1999} submitting={false} onSubmit={vi.fn()} />);
  const cep = container.querySelector('input[name="cep"]');
  const street = container.querySelector('input[name="address_street"]');
  if (!cep || !street) throw new Error('Campos ausentes');
  fireEvent.change(cep, {target:{value:'01001000'}});
  fireEvent.change(street, {target:{value:'Minha Rua'}});
  await act(async () => { resolveResponse?.(Response.json({logradouro:'Rua da Base',bairro:'Centro',localidade:'São Paulo',uf:'SP'})); });
  expect(street).toHaveValue('Minha Rua');
 });
});
