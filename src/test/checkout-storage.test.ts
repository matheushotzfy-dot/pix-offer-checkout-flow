import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensureBrowserStorage } from '@/lib/browserStorage';
import { saveIdentity, getIdentity, getVisitorId, clearIdentity } from '@/lib/identity';
afterEach(()=>vi.restoreAllMocks());
describe('Compra em navegador com armazenamento bloqueado',()=>{
 it('não deixa a captura dos dados interromper o preenchimento ou a compra',()=>{
  vi.spyOn(window,'localStorage','get').mockImplementation(()=>{throw new DOMException('Blocked','SecurityError');});
  vi.spyOn(window,'sessionStorage','get').mockImplementation(()=>{throw new DOMException('Blocked','SecurityError');});
  expect(()=>saveIdentity({name:'Cliente Teste',email:'checkout@example.com'})).not.toThrow();
  expect(()=>getIdentity()).not.toThrow(); expect(getVisitorId()).toMatch(/^v_/); expect(()=>clearIdentity()).not.toThrow();
 });
 it('inicializa com armazenamento temporário quando o navegador bloqueia o acesso',()=>{
  vi.spyOn(window,'localStorage','get').mockImplementation(()=>{throw new DOMException('Blocked','SecurityError');});
  ensureBrowserStorage();
  window.localStorage.setItem('checkout:selection','single');
  expect(window.localStorage.getItem('checkout:selection')).toBe('single');
  window.localStorage.clear();expect(window.localStorage.length).toBe(0);
 });
 it('ignora cookie corrompido sem quebrar a criação do pedido',()=>{
  vi.spyOn(document,'cookie','get').mockReturnValue('capi_vid=%broken');
  expect(()=>getVisitorId()).not.toThrow();
 });
});
