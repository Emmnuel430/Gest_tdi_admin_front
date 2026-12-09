import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Row, Col, Card, Badge, Form, Button } from "react-bootstrap";
import Layout from "../../components/Layout/LayoutAdherent";
import CopyableField from "../../components/ui/CopyableField";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { formatPrice } from "../../utils/useful";
import logo from "../../assets/img/logo.png";

const DEFAULT_OPERATORS = [
  {
    code: "orange_money",
    label: "Orange Money",
    number: process.env.REACT_APP_MM_ORANGE || "07 05 18 83 75",
  },
  {
    code: "wave",
    label: "Wave",
    number: process.env.REACT_APP_MM_WAVE || "05 02 74 97 97",
  },
  {
    code: "mtn_momo",
    label: "MTN Mobile Money",
    number: process.env.REACT_APP_MM_MTN || "05 02 74 97 97",
  },
];

const STEP_LABELS = {
  installment: "Règlement de mensualité étudiante",
  monthly: "Renouvellement mensuel d'abonnement",
  registration: "Frais d'inscription",
  full: "Règlement d'abonnement",
};

const OperatorBadge = ({ code }) => {
  if (code === "orange_money") {
    return (
      <div className="d-flex align-items-center gap-2">
        <span
          className="d-inline-flex align-items-center justify-content-center rounded px-2 py-1 fw-bold"
          style={{ backgroundColor: "#FF7900", color: "#111827", fontSize: "0.8rem" }}
        >
          OM
        </span>
        <span className="fw-bold text-body">Orange Money</span>
      </div>
    );
  }

  if (code === "wave") {
    return (
      <div className="d-flex align-items-center gap-2">
        <span
          className="d-inline-flex align-items-center justify-content-center rounded px-2 py-1 fw-bold"
          style={{ backgroundColor: "#1DC4FF", color: "#ffffff", fontSize: "0.8rem" }}
        >
          Wave
        </span>
        <span className="fw-bold text-body">Wave</span>
      </div>
    );
  }

  return (
    <div className="d-flex align-items-center gap-2">
      <span
        className="d-inline-flex align-items-center justify-content-center rounded px-2 py-1 fw-bold"
        style={{ backgroundColor: "#FFCC00", color: "#111827", fontSize: "0.8rem" }}
      >
        MTN
      </span>
      <span className="fw-bold text-body">MTN MoMo</span>
    </div>
  );
};

const ManualPaymentAdherent = () => {
  const navigate = useNavigate();
  const { adherent } = useAuth();
  const { showToast } = useToast();

  const sessionData = useMemo(() => {
    try {
      const raw = sessionStorage.getItem("adherent_manual_payment");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const payload = sessionData?.payload || null;
  const paymentInfo = sessionData?.paymentInfo || null;
  const planName =
    sessionData?.planName || adherent?.subscription?.plan?.name || "Abonnement";

  const operators =
    paymentInfo?.operators?.length > 0
      ? paymentInfo.operators
      : DEFAULT_OPERATORS;

  const amount = Number(paymentInfo?.amount ?? payload?.totalPrice ?? 0);
  const reference = paymentInfo?.reference || "";
  const validUntil =
    paymentInfo?.valid_until ??
    process.env.REACT_APP_MM_VALID_UNTIL ??
    "fin janvier 2027";

  const [selectedOperator, setSelectedOperator] = useState(
    operators[0]?.code || "orange_money",
  );
  const [payerPhone, setPayerPhone] = useState(
    payload?.numero ||
      adherent?.contact ||
      adherent?.profile?.telephone_whatsapp ||
      "",
  );
  const [operatorReference, setOperatorReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (!payload || !paymentInfo) {
    return (
      <Layout>
        <div className="container py-5">
          <div className="row justify-content-center">
            <div className="col-md-8 col-lg-6">
              <Card className="shadow-sm border text-center p-4 bg-body">
                <Card.Body>
                  <i className="fas fa-info-circle fa-3x text-primary mb-3"></i>
                  <h4 className="fw-bold mb-2">Aucune session de paiement active</h4>
                  <p className="text-muted mb-4">
                    Veuillez initier le règlement de votre abonnement depuis votre
                    page de profil.
                  </p>
                  <Button
                    variant="primary"
                    onClick={() => navigate("/adherent/profil")}
                  >
                    <i className="fas fa-arrow-left me-2"></i>
                    Retour à mon profil
                  </Button>
                </Card.Body>
              </Card>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  const handleConfirmSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (!selectedOperator) {
      setErrorMessage("Veuillez sélectionner l'opérateur Mobile Money utilisé.");
      return;
    }

    if (!payerPhone || String(payerPhone).trim().length < 8) {
      setErrorMessage(
        "Veuillez renseigner le numéro de téléphone ayant effectué le transfert.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `${process.env.REACT_APP_API_BASE_URL}/payments/confirm-manual`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            ...payload,
            reference,
            operator: selectedOperator,
            payer_phone: String(payerPhone).trim(),
            operator_reference: operatorReference.trim() || null,
          }),
        },
      );

      const data = await res.json();

      if (!res.ok) {
        const firstValidationError = data?.errors
          ? Object.values(data.errors)[0]?.[0]
          : null;
        throw new Error(
          firstValidationError ||
            data?.message ||
            "Erreur lors de l'enregistrement de votre paiement.",
        );
      }

      sessionStorage.removeItem("adherent_manual_payment");
      showToast(
        "Votre déclaration de paiement a bien été enregistrée !",
        "success",
      );
      navigate(
        `/payment/success?mode=manual&ref=${encodeURIComponent(reference)}`,
      );
    } catch (err) {
      setErrorMessage(err.message || "Erreur réseau.");
      showToast(err.message || "Erreur lors de l'envoi", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      <div className="container py-4">
        <Row className="justify-content-center">
          <Col lg={10} xl={9}>
            <Card className="shadow border-0 overflow-hidden bg-body">
              {/* EN-TÊTE TDI */}
              <div
                className="p-4 text-center text-white"
                style={{
                  background: "linear-gradient(135deg, #162556 0%, #0d6efd 100%)",
                  borderBottom: "4px solid #f0b100",
                }}
              >
                <img
                  src={logo}
                  alt="TDI"
                  style={{ height: "56px", objectFit: "contain" }}
                  className="mb-2"
                />
                <div>
                  <Badge bg="warning" text="dark" className="text-uppercase mb-2">
                    Règlement Mobile Money
                  </Badge>
                </div>
                <h4 className="fw-bold mb-1">
                  Finalisez votre paiement par Mobile Money
                </h4>
                <p className="small mb-0 opacity-75">
                  Effectuez le dépôt sur l&apos;un de nos numéros officiels ci-dessous,
                  puis cliquez sur « J&apos;ai effectué le paiement ».
                </p>
              </div>

              <Card.Body className="p-4">
                {/* RÉCAPITULATIF */}
                <div className="p-3 rounded border bg-body-tertiary mb-4">
                  <Row className="align-items-center g-3">
                    <Col md={7}>
                      <div className="text-muted small text-uppercase fw-bold">
                        {STEP_LABELS[payload.payment_step] || "Abonnement"} —{" "}
                        {planName}
                      </div>
                      <div className="fs-3 fw-bold text-primary mt-1">
                        {formatPrice(amount)} XOF
                      </div>
                    </Col>
                    <Col md={5} className="text-md-end">
                      <div className="text-muted small text-uppercase fw-bold mb-1">
                        Référence du règlement
                      </div>
                      <CopyableField value={reference} />
                    </Col>
                  </Row>
                </div>

                {/* ÉTAPE 1 : OPÉRATEURS MOBILE MONEY */}
                <h6 className="fw-bold text-uppercase small text-muted mb-3">
                  1. Choisissez un opérateur et copiez le numéro
                </h6>

                <Row className="g-3 mb-4">
                  {operators.map((op) => {
                    const isSelected = selectedOperator === op.code;
                    return (
                      <Col md={4} key={op.code}>
                        <div
                          role="button"
                          tabIndex={0}
                          data-testid={`operator-card-${op.code}`}
                          onClick={() => setSelectedOperator(op.code)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedOperator(op.code);
                            }
                          }}
                          className={`p-3 rounded h-100 d-flex flex-column justify-content-between gap-3 bg-body ${
                            isSelected
                              ? "border border-2 border-primary shadow-sm"
                              : "border"
                          }`}
                          style={{ cursor: "pointer" }}
                        >
                          <div className="d-flex justify-content-between align-items-center">
                            <OperatorBadge code={op.code} />
                            <i
                              className={`fas ${
                                isSelected
                                  ? "fa-check-circle text-primary fs-5"
                                  : "fa-circle text-muted opacity-25 fs-5"
                              }`}
                            ></i>
                          </div>

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="text-center"
                          >
                            <CopyableField value={op.number} />
                          </div>
                        </div>
                      </Col>
                    );
                  })}
                </Row>

                {/* ÉTAPE 2 : CONFIRMATION */}
                <Form
                  onSubmit={handleConfirmSubmit}
                  className="p-3 p-md-4 rounded border bg-body-tertiary"
                >
                  <h6 className="fw-bold text-uppercase small text-muted mb-3">
                    2. Confirmez les informations de votre transfert
                  </h6>

                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="payerPhone">
                        <Form.Label className="small fw-semibold">
                          Numéro ayant effectué le dépôt *
                        </Form.Label>
                        <Form.Control
                          type="tel"
                          required
                          value={payerPhone}
                          onChange={(e) => setPayerPhone(e.target.value)}
                          placeholder="Ex : 07 00 00 00 00"
                          disabled={submitting}
                          className="font-monospace"
                        />
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="operatorReference">
                        <Form.Label className="small fw-semibold">
                          Référence SMS (facultatif)
                        </Form.Label>
                        <Form.Control
                          type="text"
                          value={operatorReference}
                          onChange={(e) => setOperatorReference(e.target.value)}
                          placeholder="Ex : ID reçu par SMS"
                          disabled={submitting}
                          className="font-monospace"
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  {errorMessage && (
                    <div className="alert alert-danger py-2 px-3 small mt-3 mb-0">
                      <i className="fas fa-exclamation-triangle me-2"></i>
                      {errorMessage}
                    </div>
                  )}

                  <div className="d-flex flex-column flex-sm-row justify-content-between align-items-center gap-2 mt-4">
                    <Button
                      variant="outline-secondary"
                      type="button"
                      disabled={submitting}
                      onClick={() => navigate("/adherent/profil")}
                    >
                      <i className="fas fa-arrow-left me-2"></i>
                      Retour au profil
                    </Button>

                    <Button
                      variant="primary"
                      type="submit"
                      disabled={submitting}
                      data-testid="confirm-manual-payment-btn"
                      className="px-4 fw-semibold"
                    >
                      {submitting ? (
                        <>
                          <i className="fas fa-spinner fa-spin me-2"></i>
                          Enregistrement...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-check-circle me-2"></i>
                          J&apos;ai effectué le paiement
                        </>
                      )}
                    </Button>
                  </div>
                </Form>

                {/* VALIDITÉ */}
                <div className="text-center mt-4">
                  {validUntil && (
                    <div className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill border bg-body-tertiary small text-muted mb-2">
                      <i className="fas fa-calendar-alt text-primary"></i>
                      <span>
                        Cette modalité est valable jusqu&apos;à{" "}
                        <strong className="text-body">{validUntil}</strong>.
                      </span>
                    </div>
                  )}
                  <div className="small text-muted fst-italic">
                    Merci pour votre compréhension et votre fidélité à la T.D.I.
                  </div>
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </div>
    </Layout>
  );
};

export default ManualPaymentAdherent;
