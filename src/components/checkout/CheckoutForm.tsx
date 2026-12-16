import { useState, useRef, useEffect } from "react";
import { Price } from "@/components/ui/price";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MapPin, Lock, Check, X, Truck, Zap } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  CheckoutFormValues,
  checkoutSchema,
  maskCEP,
  maskCPF,
  maskPhone,
  cleanDigits,
  isValidCPF,
  EMAIL_DOMAINS,
  SHIPPING_OPTIONS,
  getShipping,
  ShippingMethod,
} from "@/lib/checkout";
import { cn } from "@/lib/utils";
import { saveIdentity } from "@/lib/identity";
import { formatBRL } from "@/data/product";
import { trackFunnel } from "@/lib/funnel";
import { BRAZIL_STATE_CODES } from "../../../supabase/functions/_shared/brazil-state";


interface Props {
  amountCents: number;
  submitting: boolean;
  onSubmit: (values: CheckoutFormValues) => void;
}

export const CheckoutForm = ({ amountCents, submitting, onSubmit }: Props) => {
  const [lookingCep, setLookingCep] = useState(false);
  const [emailSuggestions, setEmailSuggestions] = useState<string[]>([]);
  const [emailFocused, setEmailFocused] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    getValues,
    trigger,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    mode: "onBlur",
    defaultValues: { shipping_method: "pac" },
  });

  const cep = watch("cep");
  const cpf = watch("customer_cpf");
  const email = watch("customer_email");
  const shippingMethod = (watch("shipping_method") || "pac") as ShippingMethod;
  const shipping = getShipping(shippingMethod);
  const totalCents = amountCents + shipping.priceCents;

  // Captura progressiva de identidade para o Meta CAPI.
  //
  // Antes só salvávamos os dados no submit — então eventos disparados durante o
  // preenchimento (AddToCart do bump, PageView da tela do PIX quando o cliente
  // abandona e volta) saíam sem email/telefone/CEP, o que derrubava a match
  // quality. Agora cada campo válido já é persistido localmente (mesmo device,
  // hash feito no servidor) com debounce para não gravar a cada tecla.
  const watchedName = watch("customer_name");
  const watchedPhone = watch("customer_phone");
  const watchedCity = watch("address_city");
  const watchedState = watch("address_state");

  useEffect(() => {
    const t = setTimeout(() => {
      const hasSomething = watchedName || email || watchedPhone || cpf || cep || watchedCity;
      if (!hasSomething) return;
      saveIdentity({
        name: watchedName,
        // Só grava e-mail já com formato plausível: parciais ("ma@") não casam
        // com nenhuma conta e só sujariam o parâmetro.
        email: email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? email : undefined,
        phone: cleanDigits(watchedPhone || "").length >= 10 ? watchedPhone : undefined,
        cpf: cleanDigits(cpf || "").length === 11 ? cpf : undefined,
        cep: cleanDigits(cep || "").length === 8 ? cep : undefined,
        city: watchedCity,
        state: watchedState,
      });
    }, 700);
    return () => clearTimeout(t);
  }, [watchedName, email, watchedPhone, cpf, cep, watchedCity, watchedState]);

  // Funil: primeiro toque real no formulário (deixa medir quem abre a tela de
  // dados e nem começa a preencher).
  useEffect(() => {
    if (watchedName || email || watchedPhone || cpf || cep) {
      trackFunnel({ step: "checkout_start" });
    }
  }, [watchedName, email, watchedPhone, cpf, cep]);




  // Refs usados apenas para leitura/rolagem em caso de erro no envio.
  const emailRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const cpfRef = useRef<HTMLInputElement | null>(null);
  const cepRef = useRef<HTMLInputElement | null>(null);
  const streetRef = useRef<HTMLInputElement | null>(null);
  const numberRef = useRef<HTMLInputElement | null>(null);
  const neighborhoodRef = useRef<HTMLInputElement | null>(null);
  const cityRef = useRef<HTMLInputElement | null>(null);
  const submitRef = useRef<HTMLButtonElement | null>(null);

  // IMPORTANTE: não movemos mais o foco/scroll automaticamente entre os campos.
  // No mobile isso "pulava" a tela enquanto a pessoa ainda estava digitando e
  // derrubava a conversão. O cliente controla a navegação do formulário.

  // Em caso de envio inválido, levamos o cliente até o primeiro campo pendente
  // e avisamos — antes o clique simplesmente não fazia nada.
  const onInvalid = (formErrors: Record<string, unknown>) => {
    const firstField = Object.keys(formErrors)[0];
    const el = firstField
      ? document.querySelector<HTMLElement>(`[name="${firstField}"]`)
      : null;
    // Só levamos a tela até o campo — sem roubar o foco, que abre o teclado e
    // "pula" a página no celular.
    el?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    toast.error("Faltam alguns dados", {
      description: "Confira o campo destacado para finalizar seu pedido.",
    });
  };



  /**
   * Consulta de CEP resiliente.
   *
   * Motivo: ~97% dos erros do formulário eram "CEP não encontrado". A causa é
   * quase sempre a base do ViaCEP (CEPs novos/rurais ausentes) ou uma falha
   * momentânea de rede — e não um CEP inválido do cliente. Por isso:
   *   1. tentamos três bases públicas em cascata (ViaCEP -> BrasilAPI -> OpenCEP);
   *   2. cada tentativa tem timeout curto para não travar o checkout no 4G;
   *   3. se nenhuma responder, NÃO tratamos como erro bloqueante: liberamos o
   *      preenchimento manual e levamos o cliente direto para o campo Rua.
   */
  interface CepResult {
    street: string;
    neighborhood: string;
    city: string;
    state: string;
  }

  const fetchWithTimeout = async (url: string, ms = 4000): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const cepProviders: Array<(digits: string) => Promise<CepResult | null>> = [
    async (digits) => {
      const res = await fetchWithTimeout(`https://viacep.com.br/ws/${digits}/json/`);
      if (!res.ok) return null;
      const d = await res.json();
      if (!d || d.erro) return null;
      return {
        street: d.logradouro || "",
        neighborhood: d.bairro || "",
        city: d.localidade || "",
        state: (d.uf || "").toUpperCase(),
      };
    },
    async (digits) => {
      const res = await fetchWithTimeout(`https://brasilapi.com.br/api/cep/v2/${digits}`);
      if (!res.ok) return null;
      const d = await res.json();
      if (!d || !d.city) return null;
      return {
        street: d.street || "",
        neighborhood: d.neighborhood || "",
        city: d.city || "",
        state: (d.state || "").toUpperCase(),
      };
    },
    async (digits) => {
      const res = await fetchWithTimeout(`https://opencep.com/v1/${digits}`);
      if (!res.ok) return null;
      const d = await res.json();
      if (!d || !d.localidade) return null;
      return {
        street: d.logradouro || "",
        neighborhood: d.bairro || "",
        city: d.localidade || "",
        state: (d.uf || "").toUpperCase(),
      };
    },
  ];

  const cepCache = useRef<Map<string, CepResult>>(new Map());
  const lastLookup = useRef<string>("");
  const lookupVersion = useRef(0);

  const lookupCep = async (raw: string) => {
    const digits = cleanDigits(raw);
    if (digits.length !== 8) return;
    if (lastLookup.current === digits) return; // evita consultas repetidas
    lastLookup.current = digits;
    const version = ++lookupVersion.current;
    const fields = ["address_street", "address_neighborhood", "address_city", "address_state"] as const;
    const initial = getValues(fields);
    const isCurrent = () => version === lookupVersion.current && cleanDigits(getValues("cep")) === digits;

    const applyResult = (found: CepResult) => {
      if (!isCurrent()) return;
      trackFunnel({ step: "address_ok", props: { uf: found.state } });
      const values = [found.street, found.neighborhood, found.city, found.state];
      fields.forEach((field, index) => {
        // Never erase a manual correction or a rural address with an empty API field.
        if (values[index] && getValues(field) === initial[index]) {
          setValue(field, values[index], { shouldValidate: true });
        }
      });
      // Rua vazia (CEP único de cidade pequena): pedimos a rua, senão o número.
    };

    const cached = cepCache.current.get(digits);
    if (cached) {
      applyResult(cached);
      setLookingCep(false);
      return;
    }

    setLookingCep(true);
    try {
      for (const provider of cepProviders) {
        try {
          const found = await provider(digits);
          if (!isCurrent()) return;
          if (found && found.city) {
            cepCache.current.set(digits, found);
            applyResult(found);
            return;
          }
        } catch {
          /* tenta a próxima base */
        }
      }
      // Nenhuma base respondeu: seguimos com preenchimento manual, sem bloquear.
      if (isCurrent()) {
        lastLookup.current = "";
        trackFunnel({ step: "form_error", props: { field: "cep", reason: "nao_encontrado" } });
      }
    } finally {
      if (version === lookupVersion.current) setLookingCep(false);
    }
  };


  // Email autocomplete suggestions on @
  useEffect(() => {
    if (!email) {
      setEmailSuggestions([]);
      return;
    }
    const atIdx = email.indexOf("@");
    if (atIdx === -1) {
      setEmailSuggestions([]);
      return;
    }
    const local = email.slice(0, atIdx);
    if (!local) {
      setEmailSuggestions([]);
      return;
    }
    const typedDomain = email.slice(atIdx + 1).toLowerCase();
    const matches = EMAIL_DOMAINS
      .filter((d) => d.startsWith(typedDomain))
      .slice(0, 5)
      .map((d) => `${local}@${d}`);
    // Hide suggestions if user already typed full match
    if (matches.length === 1 && matches[0].toLowerCase() === email.toLowerCase()) {
      setEmailSuggestions([]);
      return;
    }
    setEmailSuggestions(matches);
  }, [email]);

  const pickEmailSuggestion = (s: string) => {
    setValue("customer_email", s, { shouldValidate: true });
    setEmailSuggestions([]);
  };

  // Register helpers that also keep our refs
  const nameReg = register("customer_name");
  const emailReg = register("customer_email");
  const phoneReg = register("customer_phone", {
    onChange: (e) => (e.target.value = maskPhone(e.target.value)),
  });
  const cpfReg = register("customer_cpf", {
    onChange: (e) => (e.target.value = maskCPF(e.target.value)),
  });
  const cepReg = register("cep", {
    onChange: (e) => {
      e.target.value = maskCEP(e.target.value);
      const digits = cleanDigits(e.target.value);
      if (digits.length === 8) {
        trigger("cep");
        void lookupCep(e.target.value);
      } else {
        ++lookupVersion.current;
        lastLookup.current = "";
        setLookingCep(false);
        if (errors.cep) {
          // Limpa o erro enquanto o usuário ainda está digitando
          trigger("cep");
        }
      }
    },
  });

  const streetReg = register("address_street");
  const numberReg = register("address_number");
  const neighborhoodReg = register("address_neighborhood");
  const cityReg = register("address_city");

  const cpfDigits = cleanDigits(cpf || "");
  const cpfValid = cpfDigits.length === 11 && isValidCPF(cpf || "");

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit, onInvalid)} className="space-y-6">
      <Step number={1} title="Seus dados">
        <Field label="Nome completo" field="customer_name" error={errors.customer_name?.message}>
          <Input
            autoComplete="name"
            placeholder="Como aparece no seu documento"
            className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta"
            id="customer_name" aria-invalid={Boolean(errors.customer_name)} {...nameReg}
            ref={(el) => { nameReg.ref(el); }}
            onBlur={async (e) => {
              nameReg.onBlur(e);
              await trigger("customer_name");
            }}
          />
        </Field>

        <Field label="E-mail" field="customer_email" error={errors.customer_email?.message}>
          <div className="relative">
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="voce@email.com"
              className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta"
              id="customer_email" aria-invalid={Boolean(errors.customer_email)} {...emailReg}
              ref={(el) => { emailReg.ref(el); emailRef.current = el; }}
              onFocus={() => setEmailFocused(true)}
              onBlur={(e) => {
                emailReg.onBlur(e);
                // Delay so click on suggestion fires first
                setTimeout(() => setEmailFocused(false), 150);
              }}
            />
            {emailFocused && emailSuggestions.length > 0 && (
              <ul className="absolute left-0 right-0 top-full mt-1 z-20 bg-card border border-ink/15 rounded-xl shadow-paper-lg overflow-hidden">
                {emailSuggestions.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                      }}
                      onClick={() => {
                        pickEmailSuggestion(s);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-honey-soft transition-colors flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{s}</span>
                      <Check className="h-3.5 w-3.5 text-moss shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Field>

        <Field label="Telefone (WhatsApp)" field="customer_phone" error={errors.customer_phone?.message}>
          <Input
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(11) 99999-9999"
            className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta"
            id="customer_phone" aria-invalid={Boolean(errors.customer_phone)} {...phoneReg}
            ref={(el) => { phoneReg.ref(el); phoneRef.current = el; }}
            onBlur={async (e) => {
              phoneReg.onBlur(e);
              await trigger("customer_phone");
            }}
          />
        </Field>

        <Field
          label="CPF" field="customer_cpf"
          error={errors.customer_cpf?.message}
          hint={
            cpfDigits.length === 11
              ? cpfValid
                ? "CPF válido"
                : undefined
              : cpfDigits.length > 0
              ? `${cpfDigits.length}/11 dígitos`
              : undefined
          }
          hintTone={cpfValid ? "success" : "muted"}
        >
          <div className="relative">
            <Input
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta pr-10"
              id="customer_cpf" aria-invalid={Boolean(errors.customer_cpf)} {...cpfReg}
              ref={(el) => { cpfReg.ref(el); cpfRef.current = el; }}
              onBlur={async (e) => {
                cpfReg.onBlur(e);
                await trigger("customer_cpf");
              }}
            />
            {cpfDigits.length === 11 && (
              cpfValid ? (
                <Check className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-moss" />
              ) : (
                <X className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-destructive" />
              )
            )}
          </div>
        </Field>
      </Step>

      <Step number={2} title="Endereço de entrega">
        <Field
          label="CEP" field="cep"
          error={errors.cep?.message}
          hint={lookingCep ? "Buscando endereço..." : undefined}
          hintTone="muted"
        >
          <div className="relative">
            <Input
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta pr-10"
              id="cep" aria-invalid={Boolean(errors.cep)} {...cepReg}
              ref={(el) => { cepReg.ref(el); cepRef.current = el; }}
            />
            <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone" />
          </div>
        </Field>

        <div className="grid grid-cols-[1fr_100px] gap-4">
          <Field label="Rua / Logradouro" field="address_street" error={errors.address_street?.message}>
            <Input
              className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta"
              autoComplete="address-line1"
              id="address_street" aria-invalid={Boolean(errors.address_street)} {...streetReg}
              ref={(el) => { streetReg.ref(el); streetRef.current = el; }}
            />
          </Field>
          <Field label="Nº (opcional)" field="address_number">
            <Input
              className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta"
              inputMode="numeric"
              placeholder="S/N"
              id="address_number" aria-invalid={Boolean(errors.address_number)} {...numberReg}
              ref={(el) => { numberReg.ref(el); numberRef.current = el; }}
            />
          </Field>
        </div>

        <Field label="Complemento (opcional)" field="address_complement">
          <Input className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta" placeholder="Apto, bloco, ref..." id="address_complement" {...register("address_complement")} />
        </Field>

        <Field label="Bairro" field="address_neighborhood" error={errors.address_neighborhood?.message}>
          <Input
            className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta"
            autoComplete="address-level3"
            id="address_neighborhood" aria-invalid={Boolean(errors.address_neighborhood)} {...neighborhoodReg}
            ref={(el) => { neighborhoodReg.ref(el); neighborhoodRef.current = el; }}
            onBlur={async (e) => {
              neighborhoodReg.onBlur(e);
              await trigger("address_neighborhood");
            }}
          />
        </Field>

        <div className="grid grid-cols-[1fr_80px] gap-4">
          <Field label="Cidade" field="address_city" error={errors.address_city?.message}>
            <Input
              className="h-12 rounded-xl bg-card border-ink/15 focus-visible:ring-terracotta"
              autoComplete="address-level2"
              id="address_city" aria-invalid={Boolean(errors.address_city)} {...cityReg}
              ref={(el) => { cityReg.ref(el); cityRef.current = el; }}
              onBlur={async (e) => {
                cityReg.onBlur(e);
                await trigger("address_city");
              }}
            />
          </Field>
          <Field label="UF (opcional)" field="address_state" error={errors.address_state?.message}>
            <select
              autoComplete="address-level1"
              className="flex h-12 w-full min-w-0 rounded-xl border border-ink/15 bg-card px-2 text-base font-bold text-center text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
              id="address_state" aria-invalid={Boolean(errors.address_state)} {...register("address_state")}
            >
              <option value="">UF</option>
              {BRAZIL_STATE_CODES.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </Field>
        </div>
      </Step>

      <Step number={3} title="Frete">
        <input type="hidden" {...register("shipping_method")} />
        <div className="space-y-3">
          {SHIPPING_OPTIONS.map((opt) => {
            const active = shippingMethod === opt.id;
            const Icon = opt.id === "sedex" ? Zap : Truck;
            const isFree = opt.priceCents === 0;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setValue("shipping_method", opt.id, { shouldValidate: true, shouldDirty: true })
                }
                className={cn(
                  "w-full text-left rounded-2xl border-2 p-4 transition-all flex items-center gap-3 press-sm",
                  active
                    ? "border-terracotta bg-terracotta-soft shadow-paper"
                    : "border-ink/10 bg-card hover:border-ink/25"
                )}
                aria-pressed={active}
              >
                <div
                  className={cn(
                    "h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border",
                    active ? "bg-terracotta text-primary-foreground border-terracotta" : "bg-honey-soft text-ink border-ink/10"
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={2.2} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-display font-bold text-base leading-tight">
                      {opt.label}
                    </p>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone">
                      {opt.carrier}
                    </span>
                    {isFree && (
                      <span className="bg-moss text-primary-foreground px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                        Grátis
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone mt-0.5">{opt.eta}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className={cn(
                    "font-display font-black text-base leading-none tracking-tight",
                    isFree ? "text-moss" : "text-ink"
                  )}>
                    {isFree ? "Grátis" : formatBRL(opt.priceCents)}
                  </p>
                </div>
                <div
                  className={cn(
                    "h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 ml-1",
                    active ? "border-terracotta bg-terracotta" : "border-ink/25"
                  )}
                >
                  {active && <Check className="h-3 w-3 text-primary-foreground" strokeWidth={3} />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Order total summary */}
        <div className="mt-4 rounded-2xl bg-surface-warm border border-ink/10 p-4 space-y-1.5">
          <Row label="Subtotal" value={formatBRL(amountCents)} />
          <Row
            label={`Frete · ${shipping.label}`}
            value={shipping.priceCents === 0 ? "Grátis" : formatBRL(shipping.priceCents)}
            valueTone={shipping.priceCents === 0 ? "moss" : "ink"}
          />
          <div className="border-t border-ink/10 pt-2 flex items-baseline justify-between">
            <span className="font-display font-bold text-sm uppercase tracking-wider">Total</span>
            <Price cents={totalCents} size="lg" className="text-terracotta" />
          </div>
        </div>
      </Step>

      <button
        ref={submitRef}
        type="submit"
        disabled={submitting}
        className={cn(
          "w-full h-16 rounded-2xl bg-terracotta text-primary-foreground font-display font-bold text-lg shadow-press press flex items-center justify-center gap-2",
          submitting && "opacity-70 cursor-wait"
        )}
      >
        {submitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            Gerando PIX...
          </>
        ) : (
          <>
            <Lock className="h-5 w-5" />
            Pagar {formatBRL(totalCents)} com PIX
          </>
        )}
      </button>

      <p className="text-center text-[11px] text-stone leading-relaxed">
        Ao continuar, você concorda com nossos termos.<br/>
        Ambiente seguro · seus dados são criptografados.
      </p>
    </form>
  );
};

const Step = ({ number, title, children }: { number: number; title: string; children: React.ReactNode }) => (
  <section className="bg-card border border-ink/10 rounded-[1.75rem] p-6 shadow-paper space-y-4">
    <div className="flex items-center gap-3">
      <div className="h-9 w-9 rounded-xl bg-honey-soft text-ink flex items-center justify-center font-display font-black text-lg">
        {number}
      </div>
      <h3 className="font-display font-bold text-xl tracking-tight">{title}</h3>
    </div>
    <div className="space-y-4">{children}</div>
  </section>
);

const Field = ({
  label,
  field,
  error,
  hint,
  hintTone = "muted",
  children,
}: {
  label: string;
  field?: keyof CheckoutFormValues;
  error?: string;
  hint?: string;
  hintTone?: "muted" | "success";
  children: React.ReactNode;
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={field} className="text-xs font-bold uppercase tracking-wider text-stone">{label}</Label>
    {children}
    {error ? (
      <p className="text-xs text-destructive font-medium">{error}</p>
    ) : hint ? (
      <p className={cn(
        "text-xs font-medium",
        hintTone === "success" ? "text-moss" : "text-muted-foreground"
      )}>{hint}</p>
    ) : null}
  </div>
);

const Row = ({
  label,
  value,
  valueTone = "ink",
}: {
  label: string;
  value: string;
  valueTone?: "ink" | "moss";
}) => (
  <div className="flex items-baseline justify-between text-sm">
    <span className="text-stone">{label}</span>
    <span className={cn("font-bold", valueTone === "moss" ? "text-moss" : "text-ink")}>
      {value}
    </span>
  </div>
);
