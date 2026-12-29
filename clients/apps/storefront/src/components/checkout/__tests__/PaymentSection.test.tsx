import type { Cart, CreditCard, PaymentMethod } from "@/lib/repalis/sdk";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createRef, type Ref } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/components/checkout/StripePaymentForm", () => ({
  StripePaymentForm: ({ clientSecret }: { clientSecret: string }) => (
    <div data-testid="stripe-form">{clientSecret}</div>
  ),
  confirmWithSavedCard: vi.fn(),
}));

vi.mock("@/components/checkout/AddressFormFields", () => ({
  AddressFormFields: () => null,
}));

const getCreditCards = vi.fn();
vi.mock("@/lib/data/credit-cards", () => ({
  getCreditCards: () => getCreditCards(),
}));

const createCheckoutPaymentSession = vi.fn();
const updateCheckoutPaymentSession = vi.fn();
const getCheckoutPaymentSession = vi.fn();
const createDirectPayment = vi.fn(
  async (..._args: unknown[]): Promise<unknown> => ({ success: true }),
);
vi.mock("@/lib/data/payment", () => ({
  createCheckoutPaymentSession: (...args: unknown[]) =>
    createCheckoutPaymentSession(...args),
  createDirectPayment: (...args: unknown[]) => createDirectPayment(...args),
  getCheckoutPaymentSession: (...args: unknown[]) =>
    getCheckoutPaymentSession(...args),
  updateCheckoutPaymentSession: (...args: unknown[]) =>
    updateCheckoutPaymentSession(...args),
}));

import {
  billingFollowsShipping,
  PaymentSection,
  type PaymentSectionHandle,
} from "@/components/checkout/PaymentSection";
import { confirmWithSavedCard } from "@/components/checkout/StripePaymentForm";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const directMethod = {
  id: "pm_check",
  name: "Check",
  type: "check",
  session_required: false,
} as unknown as PaymentMethod;
const stripeMethod = {
  id: "pm_stripe",
  name: "Stripe",
  type: "stripe",
  session_required: true,
  public_preferences: { publishable_key: "pk_test_us" },
} as unknown as PaymentMethod;
const paypalMethod = {
  id: "pm_paypal",
  name: "PayPal",
  type: "paypal",
  session_required: true,
} as unknown as PaymentMethod;
const adyenMethod = {
  id: "pm_adyen",
  name: "Adyen",
  type: "adyen",
  session_required: true,
} as unknown as PaymentMethod;

const cart = {
  id: "cart_1",
  total: "10.00",
  amount_due: "10.00",
  currency: "USD",
  payment_methods: [directMethod, stripeMethod, adyenMethod, paypalMethod],
  shipping_address: null,
  billing_address: null,
  shipping_eq_billing_address: true,
} as unknown as Cart;

const savedCard = {
  id: "card_1",
  default: true,
  gateway_payment_profile_id: "pm_saved_card",
  brand: "visa",
  last_digits: "4242",
  month: 12,
  year: 2030,
} as unknown as CreditCard;

function section(
  currentCart: Cart = cart,
  setProcessing = vi.fn(),
  handlers: {
    onUpdateBillingAddress?: () => Promise<Cart | null>;
    onPaymentComplete?: () => Promise<boolean>;
    ref?: Ref<PaymentSectionHandle>;
  } = {},
) {
  return (
    <PaymentSection
      ref={handlers.ref}
      cart={currentCart}
      countries={[]}
      isAuthenticated
      fetchStates={vi.fn().mockResolvedValue([])}
      onUpdateBillingAddress={
        handlers.onUpdateBillingAddress ??
        vi.fn().mockResolvedValue(currentCart)
      }
      onPaymentComplete={
        handlers.onPaymentComplete ?? vi.fn().mockResolvedValue(true)
      }
      processing={false}
      setProcessing={setProcessing}
    />
  );
}

function renderSection() {
  return render(section());
}

const stripeSession = {
  success: true,
  session: {
    id: "ps_stripe",
    external_id: "pi_1",
    external_data: { client_secret: "stripe_secret" },
  },
};
const adyenData = {
  session_data: "adyen_data",
  client_key: "test_SESSIONKEY",
  environment: "test",
};
const adyenSession = {
  success: true,
  session: {
    id: "ps_adyen",
    external_id: "adyen_session",
    external_data: adyenData,
  },
};

describe("PaymentSection", () => {
  beforeEach(() => {
    getCreditCards.mockReset();
    createCheckoutPaymentSession.mockReset();
    updateCheckoutPaymentSession.mockReset();
    getCheckoutPaymentSession.mockReset();
    createDirectPayment.mockReset();
  });

  it("loads saved cards for the method shown when the chosen direct one leaves the list", async () => {
    const cards = deferred<{ data: CreditCard[] }>();
    getCreditCards.mockReturnValue(cards.promise);
    createCheckoutPaymentSession.mockResolvedValue(stripeSession);

    // Check, the first method, is chosen: no session yet.
    const { rerender } = renderSection();
    expect(createCheckoutPaymentSession).not.toHaveBeenCalled();

    // A rule now excludes Check, so Stripe is shown in its place.
    rerender(
      section({
        ...cart,
        payment_methods: [stripeMethod, adyenMethod],
      } as Cart),
    );
    await act(async () => {
      cards.resolve({ data: [savedCard] });
    });

    expect(createCheckoutPaymentSession).toHaveBeenCalledTimes(1);
    expect(createCheckoutPaymentSession).toHaveBeenCalledWith(
      cart.id,
      stripeMethod.id,
      expect.objectContaining({ stripe_payment_method_id: "pm_saved_card" }),
    );
    expect(screen.getByText("savedCardLabel")).toBeInTheDocument();
  });

  it("shows a lone Stripe method's form without its name or a choice", async () => {
    getCreditCards.mockResolvedValue({ data: [] });
    createCheckoutPaymentSession.mockResolvedValue(stripeSession);
    render(section({ ...cart, payment_methods: [stripeMethod] } as Cart));

    expect(await screen.findByTestId("stripe-form")).toBeInTheDocument();
    expect(
      screen.queryByRole("radio", { name: "Stripe" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Stripe")).not.toBeInTheDocument();
  });

  it("keeps the name of a lone method that has no form of its own", () => {
    render(section({ ...cart, payment_methods: [directMethod] } as Cart));

    expect(screen.getByRole("radio", { name: "Check" })).toBeChecked();
  });

  it("names each method when there is a choice", () => {
    render(
      section({
        ...cart,
        payment_methods: [directMethod, stripeMethod],
      } as Cart),
    );

    expect(screen.getByRole("radio", { name: "Check" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Stripe" })).toBeInTheDocument();
  });

  it("shows a Stripe method sent without a publishable key as unavailable and takes no payment", async () => {
    getCreditCards.mockResolvedValue({ data: [savedCard] });
    createCheckoutPaymentSession.mockResolvedValue(stripeSession);
    const keyless = {
      ...stripeMethod,
      public_preferences: {},
    } as PaymentMethod;
    const ref = createRef<PaymentSectionHandle>();
    const onPaymentComplete = vi.fn().mockResolvedValue(true);
    render(
      section(
        { ...cart, payment_methods: [directMethod, keyless] } as Cart,
        vi.fn(),
        { ref, onPaymentComplete },
      ),
    );

    fireEvent.click(screen.getByRole("radio", { name: "Stripe" }));

    expect(await screen.findByText("unsupportedGateway")).toBeInTheDocument();
    expect(screen.queryByTestId("stripe-form")).not.toBeInTheDocument();
    expect(screen.queryByText("savedCardLabel")).not.toBeInTheDocument();

    let result: { error?: string } | undefined;
    await act(async () => {
      result = await ref.current?.submit();
    });

    expect(result).toEqual({ error: "failedToInitPayment" });
    expect(confirmWithSavedCard).not.toHaveBeenCalled();
    expect(onPaymentComplete).not.toHaveBeenCalled();
  });

  it("keeps the saved default card when the cart total changes while cards load", async () => {
    const cards = deferred<{ data: CreditCard[] }>();
    getCreditCards.mockReturnValue(cards.promise);
    createCheckoutPaymentSession.mockResolvedValue(stripeSession);
    updateCheckoutPaymentSession.mockResolvedValue(stripeSession);

    const { rerender } = renderSection();
    fireEvent.click(screen.getByRole("radio", { name: "Stripe" }));

    // Shipping update lands while saved cards are still loading.
    const updatedCart = {
      ...cart,
      total: "12.00",
      amount_due: "12.00",
    } as Cart;
    rerender(section(updatedCart));

    await act(async () => {
      cards.resolve({ data: [savedCard] });
    });

    expect(createCheckoutPaymentSession).toHaveBeenCalledTimes(1);
    expect(createCheckoutPaymentSession).toHaveBeenCalledWith(
      cart.id,
      stripeMethod.id,
      expect.objectContaining({ stripe_payment_method_id: "pm_saved_card" }),
    );
    // The new total is synced into the session once it exists.
    expect(updateCheckoutPaymentSession).toHaveBeenCalledWith(
      cart.id,
      "ps_stripe",
      { amount: "12.00" },
    );
  });
  describe("Pay now when the billing address changes the total", () => {
    const taxedCart = {
      ...cart,
      total: "10.50",
      amount_due: "10.50",
    } as Cart;

    async function renderWithSavedCard(
      onUpdateBillingAddress: () => Promise<Cart | null>,
    ) {
      getCreditCards.mockResolvedValue({ data: [savedCard] });
      createCheckoutPaymentSession.mockResolvedValue(stripeSession);
      updateCheckoutPaymentSession.mockResolvedValue(stripeSession);
      vi.mocked(confirmWithSavedCard).mockReset();
      vi.mocked(confirmWithSavedCard).mockResolvedValue({});
      const onPaymentComplete = vi.fn().mockResolvedValue(true);
      const setProcessing = vi.fn();
      const ref = createRef<PaymentSectionHandle>();

      const view = render(
        section(cart, setProcessing, {
          ref,
          onUpdateBillingAddress,
          onPaymentComplete,
        }),
      );
      fireEvent.click(screen.getByRole("radio", { name: "Stripe" }));
      await waitFor(() =>
        expect(createCheckoutPaymentSession).toHaveBeenCalledWith(
          cart.id,
          stripeMethod.id,
          expect.objectContaining({
            stripe_payment_method_id: "pm_saved_card",
          }),
        ),
      );
      await act(async () => {});

      return { ...view, ref, setProcessing, onPaymentComplete };
    }

    it("does not charge the card the amount shown before the address was saved", async () => {
      const { ref, setProcessing, onPaymentComplete } =
        await renderWithSavedCard(vi.fn().mockResolvedValue(taxedCart));

      let result: { error?: string } | undefined;
      await act(async () => {
        result = await ref.current?.submit();
      });

      expect(result).toEqual({ error: "totalChanged" });
      expect(confirmWithSavedCard).not.toHaveBeenCalled();
      expect(onPaymentComplete).not.toHaveBeenCalled();
      expect(setProcessing).toHaveBeenLastCalledWith(false);
      expect(screen.getByText("totalChanged")).toBeInTheDocument();
    });

    it("does not place a direct payment order at a total the buyer has not seen", async () => {
      createDirectPayment.mockReset();
      const onPaymentComplete = vi.fn().mockResolvedValue(true);
      const setProcessing = vi.fn();
      const ref = createRef<PaymentSectionHandle>();

      render(
        section(cart, setProcessing, {
          ref,
          onUpdateBillingAddress: vi.fn().mockResolvedValue(taxedCart),
          onPaymentComplete,
        }),
      );

      let result: { error?: string } | undefined;
      await act(async () => {
        result = await ref.current?.submit();
      });

      expect(result).toEqual({ error: "totalChanged" });
      expect(createDirectPayment).not.toHaveBeenCalled();
      expect(onPaymentComplete).not.toHaveBeenCalled();
      expect(setProcessing).toHaveBeenLastCalledWith(false);
    });

    it("stops when the total moves while it waits for the session amount", async () => {
      const billingSave = deferred<Cart | null>();
      const amountUpdate = deferred<typeof stripeSession>();
      const { ref, rerender, onPaymentComplete } = await renderWithSavedCard(
        () => billingSave.promise,
      );
      updateCheckoutPaymentSession.mockReturnValue(amountUpdate.promise);

      let submitted: Promise<{ error?: string } | undefined> | undefined;
      await act(async () => {
        submitted = ref.current?.submit();
      });

      // A gift card removed in the summary re-prices the cart mid-submit.
      const higherCart = {
        ...cart,
        total: "12.00",
        amount_due: "12.00",
      } as Cart;
      rerender(
        section(higherCart, vi.fn(), {
          ref,
          onUpdateBillingAddress: () => billingSave.promise,
          onPaymentComplete,
        }),
      );

      let result: { error?: string } | undefined;
      await act(async () => {
        billingSave.resolve(cart);
        amountUpdate.resolve({
          ...stripeSession,
          session: { ...stripeSession.session, amount: "12.00" },
        } as typeof stripeSession);
        result = await submitted;
      });

      expect(result).toEqual({ error: "totalChanged" });
      expect(confirmWithSavedCard).not.toHaveBeenCalled();
      expect(onPaymentComplete).not.toHaveBeenCalled();
    });

    it("does not pay with a session the amount update replaced", async () => {
      const amountUpdate = deferred<typeof stripeSession>();
      const { ref, rerender, onPaymentComplete } = await renderWithSavedCard(
        vi.fn().mockResolvedValue(taxedCart),
      );
      updateCheckoutPaymentSession.mockReturnValue(amountUpdate.promise);

      rerender(
        section(taxedCart, vi.fn(), {
          ref,
          onUpdateBillingAddress: vi.fn().mockResolvedValue(taxedCart),
          onPaymentComplete,
        }),
      );

      let submitted: Promise<{ error?: string } | undefined> | undefined;
      await act(async () => {
        submitted = ref.current?.submit();
      });

      // The provider could not update in place and handed back a new secret.
      let result: { error?: string } | undefined;
      await act(async () => {
        amountUpdate.resolve({
          ...stripeSession,
          session: {
            ...stripeSession.session,
            external_data: { client_secret: "stripe_secret_2" },
          },
        });
        result = await submitted;
      });

      expect(result).toEqual({ error: "failedToInitPayment" });
      expect(confirmWithSavedCard).not.toHaveBeenCalled();
      expect(onPaymentComplete).not.toHaveBeenCalled();
    });

    it("charges once the session holds the new total", async () => {
      const amountUpdate = deferred<typeof stripeSession>();
      const { ref, rerender, onPaymentComplete } = await renderWithSavedCard(
        vi.fn().mockResolvedValue(taxedCart),
      );
      updateCheckoutPaymentSession.mockReturnValue(amountUpdate.promise);

      // The checkout shows the re-priced cart; the session follows it.
      rerender(
        section(taxedCart, vi.fn(), {
          ref,
          onUpdateBillingAddress: vi.fn().mockResolvedValue(taxedCart),
          onPaymentComplete,
        }),
      );
      expect(updateCheckoutPaymentSession).toHaveBeenCalledWith(
        cart.id,
        "ps_stripe",
        { amount: "10.50" },
      );

      let submitted: Promise<{ error?: string } | undefined> | undefined;
      await act(async () => {
        submitted = ref.current?.submit();
      });
      // Nothing is charged before the session holds the new amount.
      expect(confirmWithSavedCard).not.toHaveBeenCalled();

      await act(async () => {
        amountUpdate.resolve(stripeSession);
        await submitted;
      });

      expect(confirmWithSavedCard).toHaveBeenCalledTimes(1);
      expect(onPaymentComplete).toHaveBeenCalledWith({
        type: "session",
        sessionId: "ps_stripe",
      });
    });
  });
});

describe("PaymentSection billing follows shipping", () => {
  const directCart = {
    ...cart,
    payment_methods: [directMethod],
  } as unknown as Cart;

  function renderReporting(currentCart: Cart) {
    const onUseShippingForBillingChange = vi.fn();
    render(
      <PaymentSection
        cart={currentCart}
        countries={[]}
        isAuthenticated
        fetchStates={vi.fn().mockResolvedValue([])}
        onUpdateBillingAddress={vi.fn().mockResolvedValue(currentCart)}
        onPaymentComplete={vi.fn().mockResolvedValue(true)}
        processing={false}
        setProcessing={vi.fn()}
        onUseShippingForBillingChange={onUseShippingForBillingChange}
      />,
    );
    return onUseShippingForBillingChange;
  }

  it("reports the billing choice on mount and each change", () => {
    const onChange = renderReporting(directCart);

    expect(onChange).toHaveBeenLastCalledWith(true);

    fireEvent.click(
      screen.getByRole("radio", { name: "useDifferentBillingAddress" }),
    );
    expect(onChange).toHaveBeenLastCalledWith(false);

    fireEvent.click(screen.getByRole("radio", { name: "sameAsShipping" }));
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it("reports a different billing address for a cart billed to its own address", () => {
    const onChange = renderReporting({
      ...directCart,
      billing_address: { id: "addr_bill" },
      shipping_eq_billing_address: false,
    } as unknown as Cart);

    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("starts ticked for a cart with no billing address or one matching shipping", () => {
    expect(billingFollowsShipping(directCart)).toBe(true);
    expect(
      billingFollowsShipping({
        ...directCart,
        billing_address: { id: "addr_1" },
        shipping_eq_billing_address: true,
      } as unknown as Cart),
    ).toBe(true);
    expect(
      billingFollowsShipping({
        ...directCart,
        billing_address: { id: "addr_1" },
        shipping_eq_billing_address: false,
      } as unknown as Cart),
    ).toBe(false);
  });
});

describe("PaymentSection with a direct payment method", () => {
  const codMethod = {
    id: "pm_cod",
    name: "Cash on delivery",
    type: "cash_on_delivery",
    session_required: false,
  } as unknown as PaymentMethod;
  const codCart = {
    ...cart,
    payment_methods: [codMethod, stripeMethod],
    payments: [],
  } as unknown as Cart;
  // What Repalis answers once the payment exists: the method's fee is in.
  const feeCart = {
    ...codCart,
    total: "12.00",
    amount_due: "12.00",
    payments: [
      {
        id: "pay_1",
        payment_method_id: "pm_cod",
        status: "checkout",
        amount: "12.00",
      },
    ],
  } as unknown as Cart;

  beforeEach(() => {
    createDirectPayment.mockReset();
    createCheckoutPaymentSession.mockReset();
    getCreditCards.mockReset();
    getCreditCards.mockResolvedValue({ data: [] });
  });

  function renderDirect(
    currentCart: Cart,
    handlers: {
      onUpdateBillingAddress?: () => Promise<Cart | null>;
      onPaymentComplete?: () => Promise<boolean>;
    } = {},
  ) {
    const ref = createRef<PaymentSectionHandle>();
    const onCartChange = vi.fn();
    const onPaymentComplete =
      handlers.onPaymentComplete ?? vi.fn().mockResolvedValue(true);
    render(
      <PaymentSection
        ref={ref}
        cart={currentCart}
        countries={[]}
        isAuthenticated
        fetchStates={vi.fn().mockResolvedValue([])}
        onUpdateBillingAddress={
          handlers.onUpdateBillingAddress ??
          vi.fn().mockResolvedValue(currentCart)
        }
        onPaymentComplete={onPaymentComplete}
        onCartChange={onCartChange}
        processing={false}
        setProcessing={vi.fn()}
      />,
    );
    return { ref, onCartChange, onPaymentComplete };
  }

  it("creates no payment until Pay now, on mount or when a direct method is picked", async () => {
    createCheckoutPaymentSession.mockResolvedValue(stripeSession);
    renderDirect({
      ...codCart,
      payment_methods: [stripeMethod, codMethod],
    } as unknown as Cart);
    await waitFor(() =>
      expect(createCheckoutPaymentSession).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("radio", { name: "Cash on delivery" }));
    await act(async () => {});

    expect(createDirectPayment).not.toHaveBeenCalled();
  });

  it("places the order when the payment created at Pay now leaves the total as shown", async () => {
    createDirectPayment.mockResolvedValue({
      success: true,
      cart: { ...codCart, payments: feeCart.payments },
    });
    const { ref, onPaymentComplete } = renderDirect(codCart);

    let result: { error?: string } | undefined;
    await act(async () => {
      result = await ref.current?.submit();
    });

    expect(result).toEqual({});
    expect(createDirectPayment).toHaveBeenCalledWith("cart_1", "pm_cod");
    expect(onPaymentComplete).toHaveBeenCalledWith({ type: "direct" });
  });

  it("stops to show the fee the payment created at Pay now adds", async () => {
    createDirectPayment.mockResolvedValue({ success: true, cart: feeCart });
    const { ref, onCartChange, onPaymentComplete } = renderDirect(codCart);

    let result: { error?: string } | undefined;
    await act(async () => {
      result = await ref.current?.submit();
    });

    expect(result).toEqual({ error: "totalChanged" });
    expect(onCartChange).toHaveBeenCalledWith(feeCart);
    expect(onPaymentComplete).not.toHaveBeenCalled();
  });

  it("reuses the payment a stopped Pay now left, so the next press places the order", async () => {
    const { ref, onPaymentComplete } = renderDirect(feeCart);

    let result: { error?: string } | undefined;
    await act(async () => {
      result = await ref.current?.submit();
    });

    expect(result).toEqual({});
    expect(createDirectPayment).not.toHaveBeenCalled();
    expect(onPaymentComplete).toHaveBeenCalledWith({ type: "direct" });
  });

  it("replaces a payment whose amount no longer matches the amount due", async () => {
    const shortCart = {
      ...feeCart,
      payments: [{ ...feeCart.payments[0], amount: "10.00" }],
    } as unknown as Cart;
    createDirectPayment.mockResolvedValue({ success: true, cart: feeCart });
    const { ref, onPaymentComplete } = renderDirect(shortCart);

    await act(async () => {
      await ref.current?.submit();
    });

    expect(createDirectPayment).toHaveBeenCalledTimes(1);
    expect(onPaymentComplete).toHaveBeenCalledWith({ type: "direct" });
  });

  it("does not place the order when the cart can't be read back after creating the payment", async () => {
    createDirectPayment.mockResolvedValue({ success: true, cart: null });
    const { ref, onPaymentComplete } = renderDirect(codCart);

    let result: { error?: string } | undefined;
    await act(async () => {
      result = await ref.current?.submit();
    });

    expect(result).toEqual({ error: "paymentError" });
    expect(onPaymentComplete).not.toHaveBeenCalled();
  });

  it("passes on the cart a new payment session answers with", async () => {
    createCheckoutPaymentSession.mockResolvedValue({
      ...stripeSession,
      cart: feeCart,
    });

    const { onCartChange } = renderDirect({
      ...codCart,
      payment_methods: [stripeMethod],
    } as unknown as Cart);

    await waitFor(() => expect(onCartChange).toHaveBeenCalledWith(feeCart));
    expect(createDirectPayment).not.toHaveBeenCalled();
  });

  it("keeps a newer cart when a session's read-back lands after it", async () => {
    let resolveSession: (value: unknown) => void = () => {};
    createCheckoutPaymentSession.mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );
    const startCart = {
      ...codCart,
      payment_methods: [stripeMethod],
    } as unknown as Cart;
    const onCartChange = vi.fn();
    const props = {
      countries: [],
      isAuthenticated: false,
      fetchStates: vi.fn().mockResolvedValue([]),
      onUpdateBillingAddress: vi.fn().mockResolvedValue(startCart),
      onPaymentComplete: vi.fn().mockResolvedValue(true),
      onCartChange,
      processing: false,
      setProcessing: vi.fn(),
    };
    const { rerender } = render(<PaymentSection cart={startCart} {...props} />);
    await waitFor(() =>
      expect(createCheckoutPaymentSession).toHaveBeenCalled(),
    );

    // A shipping rate saved meanwhile hands the section a newer cart.
    const newerCart = { ...startCart } as Cart;
    rerender(<PaymentSection cart={newerCart} {...props} />);
    await act(async () => {
      resolveSession({ ...stripeSession, cart: feeCart });
    });

    expect(onCartChange).not.toHaveBeenCalled();
  });

  it("keeps a cart that moved while Pay now created the payment, and does not pay", async () => {
    const creating = deferred<{ success: boolean; cart: Cart }>();
    createDirectPayment.mockReturnValue(creating.promise);
    const onCartChange = vi.fn();
    const onPaymentComplete = vi.fn().mockResolvedValue(true);
    const ref = createRef<PaymentSectionHandle>();
    const props = {
      ref,
      countries: [],
      isAuthenticated: false,
      fetchStates: vi.fn().mockResolvedValue([]),
      onUpdateBillingAddress: vi.fn().mockResolvedValue(codCart),
      onPaymentComplete,
      onCartChange,
      processing: false,
      setProcessing: vi.fn(),
    };
    const { rerender } = render(<PaymentSection cart={codCart} {...props} />);

    let submitting: Promise<{ error?: string } | undefined> | undefined;
    act(() => {
      submitting = ref.current?.submit();
    });
    await waitFor(() => expect(createDirectPayment).toHaveBeenCalled());

    // A gift card removed in the summary meanwhile raises the amount due.
    const movedCart = {
      ...codCart,
      total: "15.00",
      amount_due: "15.00",
    } as unknown as Cart;
    rerender(<PaymentSection cart={movedCart} {...props} />);
    await act(async () => {
      creating.resolve({ success: true, cart: feeCart });
    });

    expect(await submitting).toEqual({ error: "totalChanged" });
    expect(onCartChange).not.toHaveBeenCalled();
    expect(onPaymentComplete).not.toHaveBeenCalled();
  });

  it("shows why a direct payment could not go through", async () => {
    createDirectPayment.mockResolvedValue({ success: true, cart: null });
    const { ref } = renderDirect(codCart);

    await act(async () => {
      await ref.current?.submit();
    });

    expect(screen.getByText("paymentError")).toBeInTheDocument();
  });
});

describe("PaymentSection billing for a digital-only cart", () => {
  it("asks for the billing address itself, with no shipping address to copy", async () => {
    const ref = createRef<PaymentSectionHandle>();
    const onUseShippingForBillingChange = vi.fn();
    const digitalCart = { ...cart, payment_methods: [directMethod] } as Cart;
    const onUpdateBillingAddress = vi.fn().mockResolvedValue(digitalCart);
    createDirectPayment.mockResolvedValue({ success: true });
    render(
      <PaymentSection
        ref={ref}
        cart={digitalCart}
        countries={[]}
        isAuthenticated
        fetchStates={vi.fn().mockResolvedValue([])}
        onUpdateBillingAddress={onUpdateBillingAddress}
        onPaymentComplete={vi.fn().mockResolvedValue(true)}
        onUseShippingForBillingChange={onUseShippingForBillingChange}
        shippingRequired={false}
        processing={false}
        setProcessing={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("radio", { name: "sameAsShipping" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("radio", { name: "useDifferentBillingAddress" }),
    ).not.toBeInTheDocument();
    expect(onUseShippingForBillingChange).toHaveBeenLastCalledWith(false);

    await act(async () => {
      await ref.current?.submit();
    });
    expect(onUpdateBillingAddress).toHaveBeenCalledWith(
      expect.objectContaining({ billing_address: expect.any(Object) }),
    );
    expect(onUpdateBillingAddress).not.toHaveBeenCalledWith(
      expect.objectContaining({ use_shipping: true }),
    );
  });
});

describe("PaymentSection when the cart turns digital-only after mount", () => {
  it("drops a stale same-as-shipping choice and saves the cart's billing address", async () => {
    const ref = createRef<PaymentSectionHandle>();
    const billing = {
      id: "addr_bill",
      first_name: "Ada",
      last_name: "Lovelace",
      address1: "1 Main St",
      city: "New York",
      postal_code: "10001",
      country_code: "US",
    };
    const startCart = { ...cart, payment_methods: [directMethod] } as Cart;
    const onUpdateBillingAddress = vi.fn().mockResolvedValue(startCart);
    createDirectPayment.mockResolvedValue({ success: true });
    const props = {
      ref,
      countries: [],
      isAuthenticated: true,
      fetchStates: vi.fn().mockResolvedValue([]),
      onUpdateBillingAddress,
      onPaymentComplete: vi.fn().mockResolvedValue(true),
      processing: false,
      setProcessing: vi.fn(),
    };
    const { rerender } = render(<PaymentSection {...props} cart={startCart} />);
    expect(screen.getByRole("radio", { name: "sameAsShipping" })).toBeChecked();

    // The mount save put the address on the cart as both shipping and billing.
    rerender(
      <PaymentSection
        {...props}
        cart={
          {
            ...startCart,
            billing_address: billing,
            shipping_address: billing,
            shipping_eq_billing_address: true,
          } as unknown as Cart
        }
        shippingRequired={false}
      />,
    );
    expect(
      screen.queryByRole("radio", { name: "sameAsShipping" }),
    ).not.toBeInTheDocument();

    await act(async () => {
      await ref.current?.submit();
    });
    expect(onUpdateBillingAddress).toHaveBeenCalledWith({
      billing_address: expect.objectContaining({
        address1: "1 Main St",
        last_name: "Lovelace",
      }),
    });
  });
});
