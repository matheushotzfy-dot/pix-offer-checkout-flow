import { ENDPOINT } from "@/lib/serviceUrls";
export { ENDPOINT } from "@/lib/serviceUrls";

const EXAMPLE = {
  client_reference_id: "pedido-2026-000123",
  product_name: "Tênis Runner Pro",
  product_description: "Tênis de corrida, tamanho 38, cor azul",
  product_image_url: "https://sualoja.com.br/fotos/tenis.jpg",
  quantity: 1,
  amount_cents: 29990,
  customer_name: "Maria Silva",
  customer_cpf: "52998224725",
  customer_email: "cliente@exemplo.invalid",
  customer_phone: "11999998888",
  cep: "01310100",
  address_street: "Av. Paulista",
  address_number: "1000",
  address_complement: "Apto 51",
  address_neighborhood: "Bela Vista",
  address_city: "São Paulo",
  address_state: "SP",
};
export const PAYLOAD = JSON.stringify(EXAMPLE, null, 2);

/** Pedido com mais de um produto: `items` substitui os campos product_*. */
const { product_name: _n, product_description: _d, product_image_url: _i, quantity: _q, ...BASE } = EXAMPLE;
export const ITEMS_PAYLOAD = JSON.stringify({
  ...BASE,
  client_reference_id: "pedido-2026-000124",
  amount_cents: 38980,
  items: [
    { name: "Tênis Runner Pro", description: "Tamanho 38, cor azul", image_url: "https://sualoja.com.br/fotos/tenis.jpg", quantity: 1, amount_cents: 29990 },
    { name: "Meia Esportiva (kit)", image_url: "https://sualoja.com.br/fotos/meia.jpg", quantity: 2, amount_cents: 4495 },
  ],
}, null, 2);

/** Campos da resposta de sucesso. */
export const RESPONSE_FIELDS: [string, string][] = [
  ["ok", "true quando o rastreio foi criado ou reaproveitado."],
  ["tracking_code", "Código de 8 letras e números. É o que o cliente digita no site de rastreio."],
  ["tracking_url", "Link pronto do rastreio desse pedido. Envie ao cliente ou mostre na página de obrigado."],
  ["shipment_id", "Identificador interno do envio. Guarde junto do pedido para suporte."],
  ["replayed", "true quando o pedido já existia (reenvio). Nesse caso nenhum e-mail novo é enviado."],
];

export const SNIPPETS: Record<string, string> = {
  "Só o link": `# Envie o pedido para este link a partir do servidor do seu site de vendas
# (troque SUA_CHAVE pela chave de API que você recebeu):
${ENDPOINT}?key=SUA_CHAVE

# Método POST, corpo em JSON com os campos acima.
# Envie client_reference_id (número do pedido) para que reenvios
# nunca virem um segundo rastreio.`,
  cURL: `curl -X POST "${ENDPOINT}" \\
  -H "Content-Type: application/json" \\
  -H "X-Api-Key: SUA_CHAVE" \\
  -d '${JSON.stringify(EXAMPLE)}'`,
  JavaScript: `const pedido = ${PAYLOAD};
// Substitua foto e e-mail pelos dados reais do cliente.
const res = await fetch("${ENDPOINT}", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Api-Key": process.env.RASTREIO_API_KEY },
  body: JSON.stringify(pedido),
});
const data = await res.json();
if (!res.ok) throw new Error(data.error);
console.log(data.tracking_code, data.tracking_url);`,
  PHP: `$pedido = json_decode('${JSON.stringify(EXAMPLE)}', true);
$ch = curl_init("${ENDPOINT}");
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => ["Content-Type: application/json", "X-Api-Key: " . getenv("RASTREIO_API_KEY")],
  CURLOPT_POSTFIELDS => json_encode($pedido),
]);
$response = curl_exec($ch);
if ($response === false) throw new RuntimeException(curl_error($ch));
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
$data = json_decode($response, true, 512, JSON_THROW_ON_ERROR);
if ($status >= 400) throw new RuntimeException($data['error'] ?? 'Falha na integração');
echo $data['tracking_code'] . ' ' . $data['tracking_url'];`,
};

type Field = [name: string, type: string, required: boolean, rule: string];
export const FIELDS: Field[] = [
  ["client_reference_id", "string", false, "Até 120 caracteres; recomendado. Referência única por loja evita duplicação no reenvio."],
  ["items", "lista", false, "Use quando o pedido tem mais de um produto: até 20 itens, cada um com name, image_url (https), quantity e, se quiser, description (aparece no rastreio) e amount_cents (preço de uma unidade, em centavos). Quando enviado, substitui os quatro campos de produto abaixo."],
  ["product_name", "string", true, "Até 120 caracteres. Dispensado quando você envia items"],
  ["product_description", "string", false, "Até 500 caracteres"],
  ["product_image_url", "string (URL)", true, "URL pública começando com https://, até 1000 caracteres. É a foto que o cliente vê no rastreio"],
  ["quantity", "inteiro", true, "1 a 999 (número ou texto numérico, ex.: 1 ou \"1\")"],
  ["amount_cents", "inteiro", true, "Valor total em centavos, sem vírgula nem ponto: R$ 299,90 = 29990. Mínimo 1"],
  ["customer_name", "string", true, "Nome completo, de 2 a 120 caracteres"],
  ["customer_cpf", "string", true, "CPF válido com 11 dígitos; pontos e traço são removidos automaticamente"],
  ["customer_email", "string", true, "E-mail válido, até 255 caracteres"],
  ["customer_phone", "string", true, "DDD + número, 10 ou 11 dígitos, sem +55; parênteses, espaços e traços são removidos"],
  ["cep", "string", true, "8 dígitos; o traço é removido automaticamente. Precisa pertencer ao estado informado em address_state"],
  ["address_street", "string", true, "Rua / avenida, de 2 a 160 caracteres"],
  ["address_number", "string", true, "Número, até 20 caracteres"],
  ["address_complement", "string", false, "Até 120 caracteres; pode ser omitido, vazio ou null"],
  ["address_neighborhood", "string", true, "Bairro, de 2 a 100 caracteres"],
  ["address_city", "string", true, "Cidade de destino, de 2 a 100 caracteres"],
  ["address_state", "string", true, "Sigla de 2 letras do estado (ex.: SP); não aceita o nome por extenso"],
];

export const ERRORS: [string, string][] = [
  ["400", "Campos inválidos — a resposta traz `invalid_fields` com a lista."],
  ["400", "JSON inválido — o corpo não é um JSON bem formado (confira aspas e vírgulas)."],
  ["401", "Link sem identificação, ou chave inválida. Use a chave de API que você recebeu, no link (?key=) ou no header X-Api-Key."],
  ["405", "Método diferente de POST (ex.: GET aberto no navegador)."],
  ["413", "Corpo maior que 20 KB."],
  ["409", "Referência já usada com dados diferentes. Use a mesma referência e o mesmo pedido no reenvio."],
  ["500 / 503", "Falha interna ou serviço indisponível. Aguarde e reenvie com a mesma referência para evitar duplicação."],
];

export const SECTIONS = [["inicio", "Início rápido"], ["enderecos", "Endereços"], ["auth", "Autenticação"], ["endpoint", "Criar rastreio"], ["varios", "Vários produtos"], ["campos", "Campos"], ["exemplos", "Exemplos"], ["teste", "Testar agora"], ["respostas", "Respostas"], ["cliente", "O que o cliente recebe"], ["emails", "E-mails"], ["limites", "Limites e segurança"], ["checklist", "Checklist"]];

