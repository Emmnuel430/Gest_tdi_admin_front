import React, { useEffect, useState } from "react";
import { Row, Col, Badge, Table } from "react-bootstrap";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  formatPrice,
  getStatusColor,
  getStatusLabel,
  UserName,
} from "../../utils/useful";
import CopyableField from "../ui/CopyableField";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { useFetchWithToken } from "../../hooks/useFetchWithToken";
import ConfirmPopup from "../Layout/ConfirmPopup";
import { PaymentProofLink } from "../../utils/paymentProof";

const OrderDetailsModal = ({ order, onOrderUpdated }) => {
  // console.log(order.metadata);

  /**************************************************************************
   * HOOKS
   **************************************************************************/

  const { isDarkMode } = useTheme();
  const { showToast } = useToast();
  const { fetchWithToken } = useFetchWithToken();

  /**************************************************************************
   * ETATS
   **************************************************************************/

  // Popup de modification des quantités livrées
  const [showEditDeliveryPopup, setShowEditDeliveryPopup] = useState(false);

  // Données en cours d'édition dans la popup
  const [editableDeliveryDetails, setEditableDeliveryDetails] = useState([]);

  // Données réellement enregistrées en base
  const [currentDeliveryDetails, setCurrentDeliveryDetails] = useState(
    order.metadata?.delivery_details || [],
  );

  // Suivi de la commande et réexpédition des ressources bibliothèque
  const [currentOrder, setCurrentOrder] = useState(order);
  const [showResendModal, setShowResendModal] = useState(false);
  const [showConfirmPaymentModal, setShowConfirmPaymentModal] = useState(false);
  const [resendEmail, setResendEmail] = useState(order?.email || "");
  const [isResending, setIsResending] = useState(false);

  /**************************************************************************
   * SYNCHRONISATION
   **************************************************************************/

  // Lorsque la commande change,
  // on recharge les delivery_details depuis les metadata
  useEffect(() => {
    setCurrentOrder(order);
    setCurrentDeliveryDetails(order.metadata?.delivery_details || []);
    setResendEmail(order?.resource_recipient_email || order?.email || "");
  }, [order]);

  const handleResendResources = async () => {
    setIsResending(true);
    try {
      const res = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/orders/${currentOrder.id}/resend-resources`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: resendEmail }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Erreur lors de la réexpédition");

      showToast(data.message, "success");
      setShowResendModal(false);
      if (data.data) {
        setCurrentOrder(data.data);
        if (onOrderUpdated) onOrderUpdated(data.data);
      }
    } catch (err) {
      showToast(err.message, "danger");
    } finally {
      setIsResending(false);
    }
  };

  const handleConfirmOrderPayment = async () => {
    try {
      const res = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/orders/${currentOrder.id}/confirm-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Erreur lors de la validation du paiement");
      }
      showToast(data.message || "Paiement validé et email envoyé !", "success");
      setShowConfirmPaymentModal(false);
      if (data.data) {
        setCurrentOrder(data.data);
        if (onOrderUpdated) onOrderUpdated(data.data);
      }
    } catch (err) {
      showToast(err.message, "danger");
    }
  };

  /**************************************************************************
   * FORMATAGE
   **************************************************************************/

  const formatDate = (value) => {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "-";

    return format(date, "dd MMMM yyyy HH:mm", {
      locale: fr,
    });
  };

  /**************************************************************************
   * EXTRACTION DES METADATA
   **************************************************************************/

  const metadata = currentOrder?.metadata || order?.metadata || {};

  // Produits commandés
  const cartDetails = Array.isArray(metadata.cart_details)
    ? metadata.cart_details
    : [];

  // Détecte si un article est réellement une ressource numérique de la bibliothèque
  const isValidHttpUrl = (val) =>
    typeof val === "string" && /^https?:\/\//i.test(val.trim());

  const isLibraryResourceItem = (item) => {
    const from = String(item?.itemFrom || "")
      .trim()
      .toLowerCase();

    if (from === "boutique") {
      return false;
    }

    if (from === "bibliotheque" || from === "bibliothèque") {
      return true;
    }

    return item?.type === "ressource" && isValidHttpUrl(item?.link);
  };

  const hasDigitalItemInCart = cartDetails.some(isLibraryResourceItem);
  const hasLibraryResources =
    currentOrder.resource_delivery_status !== "not_applicable" &&
    (cartDetails.length > 0
      ? hasDigitalItemInCart
      : Boolean(currentOrder.resource_delivery_status));

  // Produits réellement livrés
  const deliveryDetails = currentDeliveryDetails;

  // Autres clés metadata
  const otherMetaKeys = Object.keys(metadata).filter(
    (key) => key !== "cart_details" && key !== "delivery_details",
  );

  /**************************************************************************
   * TABLEAU DE SYNTHÈSE COMMANDE / LIVRAISON
   **************************************************************************/

  /*
   * Fusionne :
   *
   * cart_details
   * +
   * delivery_details
   *
   * pour obtenir :
   *
   * Produit
   * Quantité commandée
   * Quantité livrée
   */
  const deliveredItems = cartDetails.map((item) => {
    const delivery = deliveryDetails.find(
      (d) => Number(d.product_id) === Number(item.product_id),
    );

    return {
      ...item,

      orderedQuantity: Number(item.quantity),

      deliveredQuantity: delivery?.delivered_quantity ?? 0,
    };
  });

  /**************************************************************************
   * INFORMATIONS DE PAIEMENT
   **************************************************************************/

  const orderAmount = order.transactions?.[0]?.amount || "-";

  const orderCurrency = order.transactions?.[0]?.currency || "XOF";

  /**************************************************************************
   * CONSTRUCTION DES DONNÉES ÉDITABLES
   **************************************************************************/

  /*
   * Prépare les données qui seront affichées
   * dans la popup de modification.
   *
   * On ne conserve que les produits dont
   * la quantité livrée est différente
   * de la quantité commandée.
   */
  const buildEditableDeliveryDetails = () =>
    cartDetails
      .map((item) => {
        const delivery = deliveryDetails.find(
          (d) => Number(d.product_id) === Number(item.product_id),
        );

        const orderedQuantity = Number(item.quantity);

        return {
          product_id: Number(item.product_id),
          title: item.title,
          ordered_quantity: orderedQuantity,
          delivered_quantity: delivery?.delivered_quantity ?? 0,
        };
      })
      .filter((item) => item.delivered_quantity < item.ordered_quantity);

  /**************************************************************************
   * OUVERTURE POPUP MODIFICATION
   **************************************************************************/

  const openEditDeliveryPopup = () => {
    const items = buildEditableDeliveryDetails();

    if (items.length === 0) return;

    setEditableDeliveryDetails(items);

    setShowEditDeliveryPopup(true);
  };

  /*
   * Utilisé pour afficher ou non
   * le bouton "Modifier les livraisons"
   */
  const editableDeliveryItems = buildEditableDeliveryDetails();

  /**************************************************************************
   * GESTION DES QUANTITÉS
   **************************************************************************/

  /*
   * Met à jour la quantité livrée
   *
   * Contraintes :
   *
   * 0 <= livré <= commandé
   */
  const updateDeliveredQuantity = (productId, delta) => {
    setEditableDeliveryDetails((prev) =>
      prev.map((item) =>
        item.product_id === productId
          ? {
              ...item,

              delivered_quantity: Math.min(
                item.ordered_quantity,

                Math.max(0, item.delivered_quantity + delta),
              ),
            }
          : item,
      ),
    );
  };

  const increaseDeliveredQty = (productId) => {
    updateDeliveredQuantity(productId, 1);
  };

  const decreaseDeliveredQty = (productId) => {
    updateDeliveredQuantity(productId, -1);
  };

  /**************************************************************************
   * SAUVEGARDE API
   **************************************************************************/

  const handleConfirmDeliveryUpdate = async () => {
    const deliveryMap = new Map(
      deliveryDetails.map((item) => [Number(item.product_id), item]),
    );

    editableDeliveryDetails.forEach((item) => {
      deliveryMap.set(Number(item.product_id), {
        product_id: item.product_id,
        delivered_quantity: item.delivered_quantity,
      });
    });

    const payload = {
      delivery_details: Array.from(deliveryMap.values()),
    };

    const response = await fetchWithToken(
      `${process.env.REACT_APP_API_BASE_URL}/orders/${order.id}/delivery-details`,
      {
        method: "PATCH",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify(payload),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Erreur lors de la mise à jour");
    }

    // Mise à jour locale avec les données fusionnées
    setCurrentDeliveryDetails(Array.from(deliveryMap.values()));

    setShowEditDeliveryPopup(false);

    showToast(data.message || "Détails de livraison mis à jour", "success");
  };

  /**************************************************************************
   * COMPOSANT QUANTITÉ
   **************************************************************************/

  const QuantityControl = ({ item }) => (
    <div className="d-inline-flex align-items-center bg-body rounded-pill px-2 py-1 gap-2">
      <button
        type="button"
        className="btn btn-sm btn-body border rounded-circle shadow-sm"
        disabled={item.delivered_quantity <= 0}
        onClick={() => decreaseDeliveredQty(item.product_id)}
        style={{
          width: 32,
          height: 32,
        }}
      >
        −
      </button>

      <span className="fw-semibold text-center" style={{ minWidth: 40 }}>
        {item.delivered_quantity}/{item.ordered_quantity}
      </span>

      <button
        type="button"
        className="btn btn-sm btn-body border rounded-circle shadow-sm"
        disabled={item.delivered_quantity >= item.ordered_quantity}
        onClick={() => increaseDeliveredQty(item.product_id)}
        style={{
          width: 32,
          height: 32,
        }}
      >
        +
      </button>
    </div>
  );

  return (
    <div className="transaction-details">
      <Row className="mb-3">
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Référence
            </label>
            <div>
              <CopyableField value={order.reference} />
            </div>
          </div>
        </Col>
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Statut
            </label>
            <div className="pt-2">
              <Badge
                bg={
                  isDarkMode
                    ? `${getStatusColor(order.status)}-subtle`
                    : getStatusColor(order.status)
                }
                className={`fs-6 border border-${
                  isDarkMode
                    ? `${getStatusColor(order.status)}-subtle`
                    : getStatusColor(order.status)
                }`}
              >
                {getStatusLabel(order.status)}
              </Badge>
            </div>
          </div>
        </Col>
      </Row>

      <Row className="mb-3">
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Montant
            </label>
            <div className="fs-5 fw-bold">
              {orderAmount !== "-"
                ? `${formatPrice(orderAmount)} ${orderCurrency}`
                : "-"}
            </div>
          </div>
        </Col>
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Articles
            </label>
            <div className="pt-2">
              <Badge
                bg={isDarkMode ? "info-subtle" : "info"}
                className="border border-info-subtle fs-6 text-body"
              >
                {order.total_items || cartDetails.length || 0} article(s)
              </Badge>
            </div>
          </div>
        </Col>
      </Row>

      <Row className="mb-3">
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Nom
            </label>
            <div className="text-body">
              <UserName name={order.nom} />
            </div>
          </div>
        </Col>
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Email
            </label>
            <div className="text-body text-truncate" title={order.email || ""}>
              {order.email || "-"}
            </div>
          </div>
        </Col>
      </Row>

      <Row className="mb-3">
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Numéro
            </label>
            <div className="text-body font-monospace">
              {order.numero || "-"}
            </div>
          </div>
        </Col>
        <Col md={6}>
          <div className="mb-3">
            <label className="text-muted small text-uppercase fw-bold">
              Date
            </label>
            <div className="text-body">{formatDate(order.created_at)}</div>
          </div>
        </Col>
      </Row>

      {order.commune && (
        <Row className="mb-3">
          <Col md={12}>
            <div className="mb-3">
              <label className="text-muted small text-uppercase fw-bold">
                Commune
              </label>
              <div className="text-body text-capitalize">{order.commune}</div>
            </div>
          </Col>
        </Row>
      )}

      {/* 💳 STATUT PAIEMENT MOBILE MONEY & DÉCLENCHEMENT EMAIL */}
      {(() => {
        const tx = currentOrder.transactions?.[0];
        if (!tx) return null;
        const meta = tx.metadata || {};
        return (
          <Row className="mb-3">
            <Col md={12}>
              <div className="p-3 border rounded bg-body-tertiary shadow-sm">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <div>
                    <label className="text-muted small text-uppercase fw-bold d-block mb-1">
                      Règlement Mobile Money
                    </label>
                    <div className="d-flex align-items-center flex-wrap gap-2">
                      <Badge
                        bg={
                          tx.status === "success"
                            ? "success"
                            : tx.status === "failed"
                              ? "danger"
                              : "warning"
                        }
                        text={tx.status === "pending" ? "dark" : undefined}
                        className="fs-6"
                      >
                        {tx.status === "success"
                          ? "✓ Paiement confirmé"
                          : tx.status === "failed"
                            ? "✕ Paiement rejeté"
                            : "⏳ Paiement en attente de vérification"}
                      </Badge>
                      {meta.mobile_money_operator_label && (
                        <span className="small text-body">
                          Opérateur :{" "}
                          <strong>{meta.mobile_money_operator_label}</strong>
                        </span>
                      )}
                      {meta.payer_phone && (
                        <span className="small text-body font-monospace">
                          • Émetteur : <strong>{meta.payer_phone}</strong>
                        </span>
                      )}
                      <PaymentProofLink metadata={meta} />
                    </div>
                  </div>

                  {tx.status === "pending" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-success d-inline-flex align-items-center gap-2 shadow-sm"
                      onClick={() => setShowConfirmPaymentModal(true)}
                    >
                      <i className="fas fa-check-circle"></i>
                      {hasLibraryResources
                        ? "Valider le paiement & Envoyer les ressources"
                        : "Valider le paiement & Envoyer confirmation"}
                    </button>
                  )}
                </div>
              </div>
            </Col>
          </Row>
        );
      })()}

      {/* 📚 SUIVI ET RÉEXPÉDITION DES RESSOURCES NUMÉRIQUES (BIBLIOTHÈQUE) — affiché uniquement s'il y a au moins une ressource numérique */}
      {hasLibraryResources && (
        <Row className="mb-3">
          <Col md={12}>
            <div className="p-3 border rounded bg-body shadow-sm">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                <div>
                  <label className="text-muted small text-uppercase fw-bold d-block mb-1">
                    Livraison des Ressources Numériques (Bibliothèque)
                  </label>
                  <div className="d-flex align-items-center flex-wrap gap-2">
                    <Badge
                      bg={
                        currentOrder.resource_delivery_status === "sent"
                          ? "success"
                          : currentOrder.resource_delivery_status === "failed"
                            ? "danger"
                            : "warning"
                      }
                      className="fs-6"
                    >
                      {currentOrder.resource_delivery_status === "sent" &&
                        "✓ Envoyé par email"}
                      {currentOrder.resource_delivery_status === "failed" &&
                        "⚠ Échec d'envoi"}
                      {currentOrder.resource_delivery_status === "pending" &&
                        "⏳ En attente d'envoi"}
                    </Badge>
                    {currentOrder.resource_recipient_email && (
                      <span className="small text-body">
                        Destinataire :{" "}
                        <strong>{currentOrder.resource_recipient_email}</strong>
                      </span>
                    )}
                    {currentOrder.resource_sent_at && (
                      <span className="small text-muted">
                        (le {formatDate(currentOrder.resource_sent_at)})
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1 shadow-sm"
                  onClick={() => {
                    setResendEmail(
                      currentOrder.resource_recipient_email ||
                        currentOrder.email ||
                        "",
                    );
                    setShowResendModal(true);
                  }}
                >
                  <i className="fas fa-paper-plane me-1"></i> Renvoyer les
                  ressources
                </button>
              </div>

              {currentOrder.delivery_error && (
                <div className="alert alert-danger py-2 px-3 small mb-0 mt-2">
                  <strong>Dernière erreur SMTP :</strong>{" "}
                  {currentOrder.delivery_error}
                </div>
              )}
            </div>
          </Col>
        </Row>
      )}

      {cartDetails.length > 0 && (
        <Row className="mb-3">
          <Col md={12}>
            <div className="mb-3">
              <label className="text-muted small text-uppercase fw-bold">
                Produits commandés
              </label>
              <div className="table-responsive rounded border bg-body">
                <Table
                  striped
                  bordered
                  hover
                  size="sm"
                  className="mb-0 align-middle"
                >
                  <thead className="bg-light">
                    <tr>
                      <th>Produit</th>
                      <th>Provenance</th>
                      <th className="text-end">Prix</th>
                      <th className="text-end">Quantité</th>
                      <th className="text-end">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cartDetails.map((item, index) => {
                      const price = parseFloat(item.price) || 0;
                      const quantity = parseInt(item.quantity, 10) || 0;
                      return (
                        <tr key={index}>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              {item.image && (
                                <img
                                  src={item.image}
                                  alt={item.title}
                                  width={50}
                                  height={50}
                                  className="rounded"
                                  style={{ objectFit: "cover" }}
                                />
                              )}
                              <span>{item.title || "-"}</span>
                            </div>
                          </td>
                          <td className="text-capitalize">
                            {item.itemFrom || "-"}
                          </td>
                          <td className="text-end">{formatPrice(price)}</td>
                          <td className="text-end">{quantity}</td>
                          <td className="text-end">
                            {formatPrice(price * quantity)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </div>
            </div>
          </Col>
        </Row>
      )}

      {deliveryDetails.length > 0 && (
        <Row className="mb-3">
          <Col md={12}>
            <div className="mb-3">
              <label className="text-muted small text-uppercase fw-bold">
                Livraison
              </label>

              <div className="table-responsive rounded border bg-body">
                <Table
                  striped
                  bordered
                  hover
                  size="sm"
                  className="mb-0 align-middle"
                >
                  <thead>
                    <tr>
                      <th>Produit</th>
                      <th className="text-center">Commandé</th>
                      <th className="text-center">Livré</th>
                      <th className="text-center">État</th>
                    </tr>
                  </thead>

                  <tbody>
                    {deliveredItems.map((item) => {
                      const complete =
                        item.deliveredQuantity === item.orderedQuantity;

                      const partial =
                        item.deliveredQuantity > 0 &&
                        item.deliveredQuantity < item.orderedQuantity;

                      return (
                        <tr key={item.product_id}>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              {item.image && (
                                <img
                                  src={item.image}
                                  alt={item.title}
                                  width={40}
                                  height={40}
                                  className="rounded"
                                  style={{ objectFit: "cover" }}
                                />
                              )}

                              <span>{item.title}</span>
                            </div>
                          </td>

                          <td className="text-center">
                            {item.orderedQuantity}
                          </td>

                          <td className="text-center">
                            {item.deliveredQuantity}
                          </td>

                          <td className="text-center">
                            {complete ? (
                              <span className="badge bg-success">Livré</span>
                            ) : partial ? (
                              <span className="badge bg-warning text-dark">
                                Partiel
                              </span>
                            ) : (
                              <span className="badge bg-danger">Non livré</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </div>
              {editableDeliveryItems.length > 0 && (
                <div className="d-flex justify-content-end mt-3">
                  <button
                    type="button"
                    className="btn btn-outline-primary"
                    onClick={openEditDeliveryPopup}
                  >
                    Modifier
                  </button>
                </div>
              )}
            </div>
          </Col>
        </Row>
      )}

      {!cartDetails.length && otherMetaKeys.length === 0 && (
        <Row className="mb-3">
          <Col md={12}>
            <div className="bg-body p-3 rounded" style={{ fontSize: "0.9rem" }}>
              <pre className="m-0" style={{ whiteSpace: "pre-wrap" }}>
                {JSON.stringify(metadata, null, 2)}
              </pre>
            </div>
          </Col>
        </Row>
      )}

      {order.created_at !== order.updated_at && order.updated_at && (
        <Row>
          <Col md={6}>
            <div className="mb-3">
              <label className="text-muted small text-uppercase fw-bold">
                Mis à jour le
              </label>
              <div className="text-body small">
                {formatDate(order.updated_at)}
              </div>
            </div>
          </Col>
        </Row>
      )}

      <ConfirmPopup
        show={showEditDeliveryPopup}
        onClose={() => setShowEditDeliveryPopup(false)}
        onConfirm={handleConfirmDeliveryUpdate}
        modalSize="lg"
        title="Modifier les détails de livraison"
        btnClass="success"
        confirmText="Enregistrer"
        body={
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr>
                  <th>Produit</th>
                  <th>Qté commandée</th>
                  <th>Qté livrée</th>
                </tr>
              </thead>
              <tbody>
                {editableDeliveryDetails.map((item) => (
                  <tr key={item.product_id}>
                    <td
                      className="text-truncate"
                      style={{ maxWidth: "150px" }}
                      title={item.title}
                    >
                      {item.title}
                    </td>
                    <td>{item.ordered_quantity}</td>
                    <td>
                      <QuantityControl item={item} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        }
      />

      {/* Modal de validation du paiement Mobile Money */}
      <ConfirmPopup
        show={showConfirmPaymentModal}
        onClose={() => setShowConfirmPaymentModal(false)}
        onConfirm={handleConfirmOrderPayment}
        title="Valider le paiement Mobile Money"
        btnClass="success"
        confirmText="Valider & Envoyer l'email"
        cancelText="Annuler"
        body={
          <p className="mb-0">
            Confirmez-vous la réception du transfert Mobile Money pour la
            commande <code>{currentOrder.reference}</code> ? Le mail de
            confirmation (incluant les éventuelles ressources numériques de la
            bibliothèque) sera immédiatement envoyé à{" "}
            <strong>{currentOrder.email}</strong>.
          </p>
        }
      />

      {/* Modal de réexpédition des ressources numériques */}
      <ConfirmPopup
        show={showResendModal}
        onClose={() => setShowResendModal(false)}
        onConfirm={handleResendResources}
        title="Réexpédition des ressources numériques"
        btnClass="primary"
        confirmText={isResending ? "Envoi en cours..." : "Confirmer l'envoi"}
        cancelText="Annuler"
        body={
          <div>
            <p className="mb-2">
              Confirmez ou modifiez l'adresse email de destination pour réexpédier les liens de téléchargement de la bibliothèque :
            </p>
            <div className="form-group mb-2">
              <label className="small fw-semibold mb-1">Adresse email du destinataire</label>
              <input
                type="email"
                className="form-control"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="adresse@client.com"
                required
              />
            </div>
            <small className="text-muted d-block">
              En cas d'erreur de saisie du client lors du paiement, vous pouvez spécifier ici son adresse email rectifiée.
            </small>
          </div>
        }
      />
    </div>
  );
};

export default OrderDetailsModal;
