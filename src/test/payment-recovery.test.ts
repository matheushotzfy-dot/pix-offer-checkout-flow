import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import * as umbrellas from '../../supabase/functions/_shared/umbrella-bump';
import { normalizeBrazilState } from '../../supabase/functions/_shared/brazil-state';
const id = '00000000-0000-4000-8000-000000000002';
function handlerFor(name: string, modules: Record<string, unknown>, fetchMock: unknown) {
 let handler: ((request:Request)=>Promise<Response>) | undefined;
 const js = ts.transpileModule(readFileSync(`supabase/functions/${name}/index.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports','Deno','fetch','console','crypto',js)(()=>modules,{},
  {env:{get:(key:string)=>key==='SUPABASE_URL'?'https://backend.example.com':'test'},serve:(h:typeof handler)=>{handler=h;}},fetchMock,{log:vi.fn(),error:vi.fn(),warn:vi.fn()},webcrypto);
 if(!handler)throw new Error('Missing handler');return handler;
}
const request=(body:unknown)=>new Request('https://backend.example.com',{method:'POST',body:JSON.stringify(body)});
async function createOrder(payload:Record<string,unknown>, networkFailure=false) {
 let inserted:Record<string,unknown>={};
 const client = {from:()=>{
  let inserting=false; const q={select:()=>q,eq:()=>q,in:()=>q,gte:()=>q,order:()=>q,limit:()=>q,
   insert:(value:Record<string,unknown>)=>{inserting=true;inserted=value;return q;},
   maybeSingle:async()=>({data:null,error:null}),single:async()=>({data:inserting?{id,access_token:'test-token'}:null,error:null})};return q;
 }};
 const modules={...umbrellas,normalizeBrazilState,createClient:()=>client,detectFakeCustomer:()=>({blocked:false}),isTestOrder:()=>true,skipUtmify:()=>true,
  logServerError:vi.fn(async()=>{}),cleanUtmValue:()=>null,brushLine:()=>null,BRUSH_MODES:[]};
 const fetchMock=vi.fn(async()=>{if(networkFailure)throw new Error('network timeout');return Response.json({error:'provider unavailable'},{status:502});});
 const response=await handlerFor('create-order',modules,fetchMock)(request(payload));
 return {response,body:await response.json(),inserted,fetchMock};
}
const payload={offer_type:'single',amount_cents:2398,customer_name:'Cliente Teste',customer_email:'checkout@example.com',customer_cpf:'52998224725',customer_phone:'+55 (11) 99999-1234',address_street:'Rua Teste',address_neighborhood:'Centro',address_city:'Rio de Janeiro',address_state:'Rio de Janeiro'};
describe('Recuperação de pedido já salvo',()=>{
 it.each([false,true])('entrega o acesso ao pedido quando o PIX falha (rede=%s)',async(networkFailure)=>{
  const result=await createOrder(payload,networkFailure);
  expect(result.response.status).toBe(200);expect(result.body).toMatchObject({order_id:id,access_token:'test-token',pix_pending:true,amount_cents:2398});
  expect(result.inserted).toMatchObject({cep:'',address_number:'S/N',address_state:'RJ',customer_phone:'11999991234'});
 });
 it('corrigir a rua não reutiliza um pedido com endereço anterior',async()=>{
  const a=await createOrder(payload);const b=await createOrder({...payload,address_street:'Outra Rua'});
  expect(a.inserted.idempotency_key).not.toBe(b.inserted.idempotency_key);
 });
 it('dados com tipo incorreto recebem erro controlado, sem criar pedido',async()=>{
  const result=await createOrder({...payload,customer_cpf:123});expect(result.response.status).toBe(400);expect(result.inserted).toEqual({});
 });
});

describe('Geração simultânea e persistência do PIX',()=>{
 it('uma chamada concorrente aguarda o mesmo código e falhas de gravação repetem só a gravação',async()=>{
  let order:Record<string,unknown>={id,status:'pending',pix_code:null,pix_lock_at:null,amount_cents:2398,customer_name:'Cliente Teste',customer_email:'checkout@example.com',created_at:new Date().toISOString()};
  let saveAttempts=0;let providerResolve:((response:Response)=>void)|undefined;
  const client={from:(table:string)=>{
   let update:Record<string,unknown>|undefined;let leaseFilter:string|undefined;
   const result=()=>{
    if(table==='configurations')return {data:[{key:'PAYMENT_GATEWAY',value:'fruitfy'},{key:'FRUITFY_API_TOKEN',value:'dummy'},{key:'FRUITFY_STORE_ID',value:'dummy'},{key:'FRUITFY_PRODUCT_ID',value:'dummy'}],error:null};
    if(update?.pix_lock_at && order.pix_lock_at)return {data:null,error:null};
    if(leaseFilter && order.pix_lock_at!==leaseFilter)return {data:null,error:null};
    if(update?.pix_code && ++saveAttempts<3)return {data:null,error:{message:'temporary save failure'}};
    if(update)order={...order,...update};return {data:{...order},error:null};
   };
   const q={select:()=>q,eq:(key:string,value:string)=>{if(key==='pix_lock_at')leaseFilter=value;return q;},in:()=>q,or:()=>q,is:()=>q,
    update:(value:Record<string,unknown>)=>{update=value;return q;},maybeSingle:async()=>result(),then:(resolve:(v:ReturnType<typeof result>)=>unknown)=>Promise.resolve(resolve(result()))};return q;
  }};
  const fetchMock=vi.fn((url:string)=>url.includes('/api/pix/charge')?new Promise<Response>(resolve=>{providerResolve=resolve;}):Promise.resolve(Response.json({ok:true})));
  const modules={createClient:()=>client,normalizeBrazilState,logServerError:vi.fn(async()=>{}),sendWhatsAppAlert:vi.fn(async()=>{}),dispatchPixEmail:vi.fn(async()=>{}),buildFruitfyPayload:()=>({external_id:id})};
  const handler=handlerFor('generate-pix',modules,fetchMock);
  const first=handler(request({order_id:id}));
  await vi.waitFor(()=>expect(providerResolve).toBeDefined());
  const second=await handler(request({order_id:id}));expect(second.status).toBe(202);
  providerResolve?.(Response.json({data:{order_id:'provider-test',pix:{code:'same-pix'}}}));
  expect((await first).status).toBe(200);expect(saveAttempts).toBe(3);expect(order.pix_code).toBe('same-pix');
  expect(fetchMock.mock.calls.filter(([url])=>url.includes('/api/pix/charge'))).toHaveLength(1);
 });
});
