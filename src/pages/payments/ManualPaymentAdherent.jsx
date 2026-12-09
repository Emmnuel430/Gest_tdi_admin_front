import React, { useEffect, useMemo, useState } from "react";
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

const OPERATOR_LOGOS = {
  orange_money:
    "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQUttMlwmTteyjmEHoRH5jVwT_794DIsGj4utMqti_UYclpjEVc2Zv_hfm8&s=10",
  wave: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSjJdGOjqgRyXhTKWxND-iayiQAvlUpZ7yUEoaj9bSWbzFbs7QcWGL803Y&s=10",
  mtn_momo: "https://www.uniwax.com/media/contentmanager/content/okmtnok.jpg",
};

const STEP_LABELS = {
  installment: "Règlement de mensualité étudiante",
  monthly: "Renouvellement mensuel d'abonnement",
  registration: "Frais d'inscription",
  full: "Règlement d'abonnement",
};

const MAX_PROOF_SIZE_BYTES = 5 * 1024 * 1024; // 5 Mo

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

  const [payerPhone, setPayerPhone] = useState(
    payload?.numero ||
      adherent?.contact ||
      adherent?.profile?.telephone_whatsapp ||
      "",
  );
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!proofFile || typeof URL.createObjectURL !== "function") {
      setProofPreview("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(proofFile);
    setProofPreview(objectUrl);
    return () => {
      if (typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [proofFile]);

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

  const handleProofChange = (e) => {
    setErrorMessage("");
    const file = e.target.files?.[0];
    if (!file) {
      setProofFile(null);
      return;
    }

    if (file.type && !file.type.startsWith("image/")) {
      setErrorMessage(
        "Veuillez sélectionner une image valide (JPG, PNG ou WEBP).",
      );
      e.target.value = "";
      setProofFile(null);
      return;
    }

    if (file.size > MAX_PROOF_SIZE_BYTES) {
      setErrorMessage("La capture d'écran ne doit pas dépasser 5 Mo.");
      e.target.value = "";
      setProofFile(null);
      return;
    }

    setProofFile(file);
  };

  const handleConfirmSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (!payerPhone || String(payerPhone).trim().length < 8) {
      setErrorMessage(
        "Veuillez renseigner le numéro de téléphone ayant effectué le transfert.",
      );
      return;
    }

    if (!proofFile) {
      setErrorMessage(
        "Veuillez joindre la capture d'écran de votre dépôt Mobile Money.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();

      Object.entries(payload || {}).forEach(([key, val]) => {
        if (val === undefined || val === null) return;
        if (key === "cart") {
          formData.append("cart", JSON.stringify(val));
        } else if (typeof val === "boolean") {
          formData.append(key, val ? "1" : "0");
        } else {
          formData.append(key, String(val));
        }
      });

      formData.append("reference", reference);
      formData.append("payer_phone", String(payerPhone).trim());
      formData.append("proof", proofFile);

      const res = await fetch(
        `${process.env.REACT_APP_API_BASE_URL}/payments/confirm-manual`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
          },
          body: formData,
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
                  puis joignez la capture d&apos;écran du reçu.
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

                {/* ÉTAPE 1 : OPÉRATEURS MOBILE MONEY (CARTES SIMPLES SANS COCHE) */}
                <h6 className="fw-bold text-uppercase small text-muted mb-3">
                  1. Transférez le montant sur l&apos;un de nos réseaux Mobile Money
                </h6>

                <Row className="g-3 mb-4">
                  {operators.map((op) => {
                    const logoUrl = OPERATOR_LOGOS[op.code];
                    return (
                      <Col md={4} key={op.code}>
                        <div
                          data-testid={`operator-card-${op.code}`}
                          className="p-3 rounded h-100 d-flex flex-column justify-content-between align-items-center gap-3 bg-body border shadow-sm"
                        >
                          <div
                            className="d-flex align-items-center justify-content-center"
                            style={{ height: "48px" }}
                          >
                            {logoUrl ? (
                              <img
                                src={logoUrl}
                                alt={op.label}
                                style={{
                                  maxHeight: "44px",
                                  maxWidth: "135px",
                                  objectFit: "contain",
                                }}
                              />
                            ) : (
                              <span className="fw-bold text-body">
                                {op.label}
                              </span>
                            )}
                          </div>

                          <div className="text-center">
                            <CopyableField value={op.number} />
                          </div>
                        </div>
                      </Col>
                    );
                  })}
                </Row>

                {/* ÉTAPE 2 : CONFIRMATION AVEC CAPTURE DU DÉPÔT OBLIGATOIRE */}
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
                      <Form.Group controlId="paymentProof">
                        <Form.Label className="small fw-semibold">
                          Capture d&apos;écran du dépôt *
                        </Form.Label>
                        <Form.Control
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/*"
                          required
                          onChange={handleProofChange}
                          disabled={submitting}
                        />
                        <Form.Text className="text-muted small">
                          Formats acceptés : JPG, PNG, WEBP (max. 5 Mo)
                        </Form.Text>
                      </Form.Group>
                    </Col>
                  </Row>

                  {proofFile && (
                    <div className="d-flex align-items-center gap-3 p-2 mt-3 rounded border bg-body">
                      {proofPreview && (
                        <img
                          src={proofPreview}
                          alt="Aperçu capture dépôt"
                          style={{
                            width: "56px",
                            height: "56px",
                            objectFit: "cover",
                          }}
                          className="rounded border"
                        />
                      )}
                      <div className="small">
                        <div className="fw-bold text-body">{proofFile.name}</div>
                        <div className="text-success">
                          Capture prête à être envoyée ✓
                        </div>
                      </div>
                    </div>
                  )}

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
                      disabled={submitting || !proofFile}
                      data-testid="confirm-manual-payment-btn"
                      className="px-4 fw-semibold"
                    >
                      {submitting ? (
                        <>
                          <i className="fas fa-spinner fa-spin me-2"></i>
                          Envoi en cours...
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
