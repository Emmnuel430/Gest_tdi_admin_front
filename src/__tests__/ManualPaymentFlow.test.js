import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const mockNavigate = jest.fn();
const mockShowToast = jest.fn();

jest.mock("date-fns", () => ({
  format: () => "09/12/2026",
}));

jest.mock(
  "date-fns/locale",
  () => ({
    fr: {},
  }),
  { virtual: true },
);

jest.mock(
  "react-router-dom",
  () => ({
    useNavigate: () => mockNavigate,
    useSearchParams: () => [new URLSearchParams("mode=manual&ref=TDI-TEST-01")],
    Link: ({ children, to, ...rest }) =>
      require("react").createElement("a", { href: to, ...rest }, children),
  }),
  { virtual: true },
);

jest.mock("../components/Layout/LayoutAdherent", () => ({ children }) =>
  require("react").createElement(
    "div",
    { "data-testid": "layout-adherent" },
    children,
  ),
);

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    adherent: {
      id: 7,
      nom: "Cohen",
      prenom: "David",
      email: "david@torahdiffusion.ci",
      contact: "0701020304",
    },
  }),
}));

jest.mock("../context/ToastContext", () => ({
  useToast: () => ({
    showToast: mockShowToast,
  }),
}));

import ManualPaymentAdherent from "../pages/payments/ManualPaymentAdherent";
import AdhModalComponent from "../components/adherents/AdhModalComponent";
import OrdersTable from "../components/orders/OrdersTable";

describe("Flux Paiement Mobile Money Statique & Non-régression Backoffice", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.clear();
    process.env.REACT_APP_API_BASE_URL = "http://localhost:8000/api";
  });

  test("affiche les 3 opérateurs Mobile Money officiels et soumet la déclaration confirm-manual", async () => {
    sessionStorage.setItem(
      "adherent_manual_payment",
      JSON.stringify({
        planName: "Étudiant Akadem",
        payload: {
          nom: "Cohen",
          prenom: "David",
          email: "david@torahdiffusion.ci",
          numero: "0701020304",
          subscription_plan_id: 2,
          totalPrice: 5000,
          type: "subscription",
          payment_step: "installment",
        },
        paymentInfo: {
          mode: "manual",
          reference: "TDI-20261209-ADH001",
          amount: 5000,
          currency: "XOF",
          valid_until: "fin janvier 2027",
          operators: [
            {
              code: "orange_money",
              label: "Orange Money",
              number: "07 05 18 83 75",
            },
            { code: "wave", label: "Wave", number: "05 02 74 97 97" },
            {
              code: "mtn_momo",
              label: "MTN Mobile Money",
              number: "05 02 74 97 97",
            },
          ],
        },
      }),
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: "pending_validation",
        reference: "TDI-20261209-ADH001",
      }),
    });

    render(<ManualPaymentAdherent />);

    expect(screen.getByText("07 05 18 83 75")).toBeInTheDocument();
    expect(screen.getAllByText("05 02 74 97 97").length).toBeGreaterThanOrEqual(
      2,
    );
    expect(screen.getByText("TDI-20261209-ADH001")).toBeInTheDocument();
    expect(screen.getByText(/fin janvier 2027/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("operator-card-wave"));

    fireEvent.change(screen.getByLabelText(/Référence SMS/i), {
      target: { value: "WAVE-REF-777" },
    });

    fireEvent.click(screen.getByTestId("confirm-manual-payment-btn"));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    const [calledUrl, calledOpts] = global.fetch.mock.calls[0];
    expect(calledUrl).toBe("http://localhost:8000/api/payments/confirm-manual");
    const sentBody = JSON.parse(calledOpts.body);
    expect(sentBody.operator).toBe("wave");
    expect(sentBody.payer_phone).toBe("0701020304");
    expect(sentBody.operator_reference).toBe("WAVE-REF-777");
    expect(mockNavigate).toHaveBeenCalledWith(
      "/payment/success?mode=manual&ref=TDI-20261209-ADH001",
    );
  });

  test("AdhModalComponent ne compte pas une mensualité pending comme payée et permet sa validation", () => {
    const onConfirmPayment = jest.fn();
    const adherent = {
      id: 12,
      nom: "Azoulay",
      prenom: "Yoni",
      email: "yoni@example.com",
      contact: "0502001122",
      is_active: true,
      profile_completed: true,
      active_subscription: {
        id: 4,
        status: "active",
        starts_at: "2026-12-01T00:00:00Z",
        ends_at: "2027-04-01T00:00:00Z",
        remaining_months: 2,
        plan: {
          id: 2,
          name: "Étudiant Akadem",
          is_student_plan: true,
          registration_fee: 10000,
          monthly_price: 5000,
          total_payments: 2,
        },
        transactions: [
          {
            id: 101,
            reference: "TDI-REG-01",
            status: "success",
            payment_step: "registration",
            amount: 10000,
          },
          {
            id: 102,
            reference: "TDI-MENS-PENDING",
            status: "pending",
            payment_step: "installment",
            payment_index: 1,
            amount: 5000,
            currency: "XOF",
            metadata: {
              mobile_money_operator_label: "Wave",
              payer_phone: "0502001122",
            },
          },
        ],
      },
    };

    render(
      <AdhModalComponent
        selectedAdherent={adherent}
        loading={false}
        onConfirmPayment={onConfirmPayment}
      />,
    );

    expect(
      screen.getByText(/Paiement Mobile Money en attente de validation/i),
    ).toBeInTheDocument();

    const m1Badge = screen.getByText("M1");
    expect(m1Badge.className).not.toContain("bg-success");

    fireEvent.click(screen.getByText(/Valider & Envoyer l'email/i));
    expect(onConfirmPayment).toHaveBeenCalledTimes(1);
  });

  test("OrdersTable affiche le statut de paiement en attente sans crasher si transactions est vide", () => {
    const openConfirmPayment = jest.fn();
    const orders = [
      {
        id: 1,
        reference: "TDI-ORD-01",
        nom: "Sarah",
        email: "sarah@example.com",
        status: "pending",
        total_items: 1,
        created_at: "2026-12-09T12:00:00Z",
        transactions: [
          {
            id: 55,
            amount: 4000,
            currency: "XOF",
            status: "pending",
            metadata: { mobile_money_operator_label: "Orange Money" },
          },
        ],
      },
      {
        id: 2,
        reference: "TDI-ORD-EMPTY",
        nom: "SansTx",
        email: "sanstx@example.com",
        status: "pending",
        total_items: 2,
        created_at: "2026-12-09T12:00:00Z",
        transactions: [],
      },
    ];

    render(
      <OrdersTable
        orders={orders}
        openStatus={jest.fn()}
        openDetails={jest.fn()}
        openConfirmPayment={openConfirmPayment}
      />,
    );

    expect(screen.getAllByText("Paiement en attente").length).toBe(2);
    expect(screen.getByText("Orange Money")).toBeInTheDocument();
  });
});
