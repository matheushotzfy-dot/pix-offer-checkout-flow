import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
const id = '00000000-0000-4000-8000-000000000001';
async function run(name: string, order: Record<string, unknown> | null, lookupError = false) {
 let handler: ((request: Request) => Promise<Response>) | undefined;
 const mutations: Record<string, unknown>[] = [];
 const fetchMock = vi.fn(async () => { throw new Error('Provider should not be called'); });
 const client = { from: (table: string) => {
  const result = { data: table === 'configurations' ? [] : order, error: lookupError ? {message:'temporary database failure'} : null };
  const q = {select:()=>q,eq:()=>q,in:()=>q,or:()=>q,lt:()=>q,is:()=>q,order:()=>q,limit:()=>q,
   update:(v:Record<string,unknown>)=>{mutations.push(v);return q;}, maybeSingle:async()=>result,
   then:(resolve:(v:typeof result)=>unknown)=>Promise.resolve(resolve(result))}; return q;
 }};
 const modules = {createClient:()=>client,logServerError:vi.fn(),sendWhatsAppAlert:vi.fn(),dispatchPixEmail:vi.fn()};
 const js = ts.transpileModule(readFileSync(`supabase/functions/${name}/index.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports','Deno','fetch','console',js)(()=>modules,{}, {env:{get:()=> 'test'},serve:(h:typeof handler)=>{handler=h;}},fetchMock,{error:vi.fn(),log:vi.fn(),warn:vi.fn()});
 if (!handler) throw new Error('Missing handler');
 const response = await handler(new Request('https://backend.example.com', {method:'POST',body:JSON.stringify({order_id:id,access_token:'test-token'})}));
 return {response, body:await response.json(), mutations, fetchMock};
}
describe('PIX e consulta resilientes',()=>{
 it('reutiliza código existente mesmo se a imagem estiver ausente',async()=>{
  const result = await run('generate-pix',{id,status:'pending',pix_code:'existing-pix',pix_qr_image:null});
  expect(result.response.status).toBe(200); expect(result.body.pix_code).toBe('existing-pix'); expect(result.fetchMock).not.toHaveBeenCalled();
 });
 it('não gera uma nova cobrança para compra paga sem imagem',async()=>{
  const result = await run('generate-pix',{id,status:'paid',pix_code:null,pix_qr_image:null});
  expect(result.body.status).toBe('paid'); expect(result.mutations).toEqual([]); expect(result.fetchMock).not.toHaveBeenCalled();
 });
 it('diferencia indisponibilidade da consulta de pedido inexistente',async()=>{
  expect((await run('get-order',null,true)).response.status).toBe(503);
  expect((await run('get-order',null,false)).response.status).toBe(404);
 });
});
