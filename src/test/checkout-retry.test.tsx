import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Checkout from '@/pages/Checkout';
const { invoke, navigate } = vi.hoisted(()=>({invoke:vi.fn(),navigate:vi.fn()}));
const values={customer_name:'Cliente Teste',customer_email:'checkout@example.com',customer_cpf:'52998224725',customer_phone:'11999991234',address_street:'Rua Teste',address_neighborhood:'Centro',address_city:'São Paulo',address_state:'SP',shipping_method:'pac' as const};
vi.mock('react-router-dom',()=>({useNavigate:()=>navigate}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke}}}));
vi.mock('@/components/checkout/CheckoutForm',()=>({CheckoutForm:({onSubmit}:{onSubmit:(data:typeof values)=>void})=><button onClick={()=>onSubmit(values)}>Submit fixture</button>}));
vi.mock('@/lib/pixel',()=>({capiTrack:vi.fn(),getFbCookies:()=>({}),sessionEventSuffix:()=> 'test'}));
vi.mock('@/lib/funnel',()=>({trackFunnel:vi.fn(),watchScrollDepth:()=>()=>{}}));
vi.mock('@/lib/upsellTracking',()=>({logUpsellEvent:vi.fn()}));
vi.mock('@/lib/errorLog',()=>({logClientError:vi.fn()}));
vi.mock('@/lib/identity',()=>({saveIdentity:vi.fn(),getVisitorId:()=> 'test-visitor'}));
vi.mock('@/lib/pixHandoff',()=>({savePixHandoff:vi.fn(),warmOrderFunctions:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
async function start(){render(<Checkout/>);fireEvent.click(screen.getByRole('button',{name:'Submit fixture'}));fireEvent.click(screen.getByRole('button',{name:'Recusar e continuar para o PIX'}));}
describe('Tentativas da finalização',()=>{
 it('aceita o trio relâmpago em um clique por R$ 19,99, sem adicionar o quinteto',async()=>{
  invoke.mockResolvedValue({data:{order_id:'flash-order',access_token:'test-token'},error:null});
  render(<Checkout/>);
  fireEvent.click(screen.getByRole('button',{name:'Submit fixture'}));
  fireEvent.click(screen.getByRole('button',{name:/Sim, adicionar por/}));
  await waitFor(()=>expect(navigate).toHaveBeenCalledWith('/pix/flash-order?t=test-token',{replace:false}));
  expect(invoke.mock.calls[0][1].body).toMatchObject({amount_cents:4397,quantity:4,upsell_kit:true,upsell_kit_flash:true,upsell_kit5:false,upsell_kit5_flash:false});
 });
 it.each([false,true])('trio já marcado vai direto ao PIX, quinteto marcado: %s',async(five)=>{
  invoke.mockResolvedValue({data:{order_id:'bump-order',access_token:'test-token'},error:null});
  render(<Checkout/>);
  fireEvent.click(screen.getByRole('button',{name:/3 guarda-chuvas estampados/}));
  if(five)fireEvent.click(screen.getByRole('button',{name:/5 guarda-chuvas estampados/}));
  fireEvent.click(screen.getByRole('button',{name:'Submit fixture'}));
  await waitFor(()=>expect(navigate).toHaveBeenCalled());
  expect(invoke.mock.calls[0][1].body).toMatchObject({amount_cents:6397+(five?4999:0),upsell_kit:true,upsell_kit_flash:false,upsell_kit5:five,upsell_kit5_flash:false});
 });
 it('mantém o quinteto do checkout e oferece somente o trio na relâmpago',async()=>{
  invoke.mockResolvedValue({data:{order_id:'five-order',access_token:'test-token'},error:null});
  render(<Checkout/>);
  fireEvent.click(screen.getByRole('button',{name:/5 guarda-chuvas estampados/}));
  fireEvent.click(screen.getByRole('button',{name:'Submit fixture'}));
  fireEvent.click(screen.getByRole('button',{name:/Sim, adicionar por/}));
  await waitFor(()=>expect(navigate).toHaveBeenCalled());
  expect(invoke.mock.calls[0][1].body).toMatchObject({amount_cents:9396,quantity:9,upsell_kit_flash:true,upsell_kit5:true,upsell_kit5_flash:false});
 });
 it('repete falha temporária 503 e abre o pedido recuperado sem perder os dados',async()=>{
  invoke.mockResolvedValueOnce({data:null,error:{context:Response.json({error:'temporarily unavailable'},{status:503})}})
   .mockResolvedValueOnce({data:{order_id:'recovered-order',access_token:'test-token'},error:null});
  await start();await waitFor(()=>expect(navigate).toHaveBeenCalledWith('/pix/recovered-order?t=test-token',{replace:false}),{timeout:3000});
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(invoke.mock.calls[1][1].body).toMatchObject({customer_email:'checkout@example.com',cep:'',address_number:'S/N',amount_cents:2398});
 });
 it('não repete erro de validação 400',async()=>{
  invoke.mockResolvedValue({data:null,error:{context:Response.json({error:'invalid input'},{status:400})}});
  await start();await waitFor(()=>expect(invoke).toHaveBeenCalledTimes(1));expect(navigate).not.toHaveBeenCalled();
 });
});
