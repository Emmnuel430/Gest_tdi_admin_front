import React, { useState, useEffect } from "react";
import { Table, Button, Modal, Badge } from "react-bootstrap";
import Layout from "../../components/Layout/Layout";
import HeaderWithFilter from "../../components/Layout/HeaderWithFilter";
import Loader from "../../components/Layout/Loader";
import SearchBar from "../../components/Layout/SearchBar";
import ConfirmPopup from "../../components/Layout/ConfirmPopup";
import { useFetchWithToken } from "../../hooks/useFetchWithToken";
import { format } from "date-fns";
import { useToast } from "../../context/ToastContext";
import {
  formatPrenom,
  getStatusLabel,
  formatPrice,
  truncate,
} from "../../utils/useful";
import CopyableField from "../../components/ui/CopyableField";
import { useCrudUI } from "../../hooks/useCrudUI";
import { useTheme } from "../../context/ThemeContext";

const getDonationTx = (donation) =>
  donation?.transaction ||
  (Array.isArray(donation?.transactions)
    ? donation.transactions[0]
    : donation?.transactions) ||
  null;

const TsedakaList = () => {
  const { fetchWithToken } = useFetchWithToken();
  const { isDarkMode } = useTheme();
  const { showToast } = useToast();
  const { ui, setUi, close, openDetails } = useCrudUI();
  const [tsedakas, setTsedakas] = useState([]);
  const [sortedTsedakas, setSortedTsedakas] = useState([]);
  const [sortOption, setSortOption] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [resendTarget, setResendTarget] = useState(null);
  const [resendEmail, setResendEmail] = useState("");

  useEffect(() => {
    const fetchTsedakas = async () => {
      setLoading(true);
      try {
        const response = await fetchWithToken(
          `${process.env.REACT_APP_API_BASE_URL}/tsedakas`,
        );
        if (!response.ok) {
          throw new Error("Erreur lors de la récupération des tsedakas.");
        }

        const data = await response.json();
        setTsedakas(data.data || []);
        setSortedTsedakas(data.data || []);
      } catch (err) {
        showToast("Impossible de charger les dons : " + err.message, "danger");
      } finally {
        setLoading(false);
      }
    };

    fetchTsedakas();
  }, [showToast, fetchWithToken]);

  const syncUpdatedDonation = (updated) => {
    setTsedakas((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d)),
    );
    setSortedTsedakas((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d)),
    );
    if (ui.data?.id === updated.id) {
      setUi((prev) => ({ ...prev, data: updated }));
    }
  };

  const handleConfirmDonation = async () => {
    if (!confirmTarget) return;
    try {
      const response = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/tsedakas/${confirmTarget.id}/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Erreur lors de la validation du don.");
      }
      if (data.data) {
        syncUpdatedDonation(data.data);
      }
      showToast(
        data.message || "Don confirmé et email de remerciement envoyé !",
        "success",
      );
      setConfirmTarget(null);
    } catch (err) {
      showToast(err.message || "Erreur lors de la validation", "danger");
    }
  };

  const handleSendConfirmationMail = async () => {
    if (!resendTarget) return;
    try {
      const response = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/tsedakas/${resendTarget.id}/send-confirmation`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: resendEmail }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Échec de l'envoi de l'email.");
      }
      showToast(
        data.message || "Email de confirmation du don envoyé !",
        "success",
      );
      setResendTarget(null);
    } catch (err) {
      showToast(err.message || "Erreur d'envoi", "danger");
    }
  };

  const filteredTsedakas = sortedTsedakas.filter((donation) => {
    const tx = getDonationTx(donation);
    const txStatus = tx?.status || "success";
    if (statusFilter && txStatus !== statusFilter) {
      return false;
    }

    const normalized = (value) => (value || "").toString().toLowerCase();
    const query = searchQuery.toLowerCase();

    return [
      normalized(donation.nom),
      normalized(donation.prenom),
      normalized(donation.email),
      normalized(donation.reference),
    ].some((field) => field.includes(query));
  });

  return (
    <Layout>
      <div className="container mt-2">
        {loading ? (
          <div
            className="d-flex justify-content-center align-items-center"
            style={{ height: "80vh" }}
          >
            <Loader />
          </div>
        ) : (
          <>
            <SearchBar
              placeholder="Rechercher un donateur, référence ou email..."
              onSearch={(query) => setSearchQuery(query)}
              delay={300}
            />
            <HeaderWithFilter
              title2="Tsedakas"
              main={tsedakas.length || null}
              filter={statusFilter}
              setFilter={setStatusFilter}
              filterOptions={[
                { label: "Tous les statuts", value: "" },
                { label: "En attente de validation", value: "pending" },
                { label: "Confirmés", value: "success" },
              ]}
              sortOption={sortOption}
              setSortOption={setSortOption}
              dataList={tsedakas}
              setSortedList={setSortedTsedakas}
              dateField="created_at"
              alphaField="nom"
            />

            <Table hover responsive className="align-middle shadow-sm">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Donateur</th>
                  <th>Montant</th>
                  <th>Statut</th>
                  <th>Référence</th>
                  <th>Date</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTsedakas.length > 0 ? (
                  filteredTsedakas.map((donation, index) => {
                    const tx = getDonationTx(donation);
                    const txStatus = tx?.status || "success";
                    const operatorLabel =
                      tx?.metadata?.mobile_money_operator_label;

                    return (
                      <tr key={donation.id || index}>
                        <td className="fw-bold">{index + 1}</td>
                        <td>
                          <div className="fw-semibold">
                            <span className="text-capitalize">
                              {formatPrenom(donation.prenom)}
                            </span>{" "}
                            {donation.nom?.toUpperCase()}
                          </div>
                          <div className="text-muted small">
                            {donation.email}
                          </div>
                        </td>
                        <td>
                          <span className="fw-semibold">
                            {formatPrice(donation?.montant ?? tx?.amount)}{" "}
                            {tx?.currency || "XOF"}
                          </span>
                        </td>
                        <td>
                          <div className="d-flex flex-wrap gap-1">
                            <span
                              className={`badge ${
                                txStatus === "success"
                                  ? "bg-success"
                                  : txStatus === "failed"
                                    ? "bg-danger"
                                    : "bg-warning text-dark"
                              }`}
                            >
                              {txStatus === "success"
                                ? "Confirmé"
                                : txStatus === "failed"
                                  ? "Rejeté"
                                  : "En attente"}
                            </span>
                            {operatorLabel && (
                              <span className="badge bg-body-tertiary text-body border">
                                {operatorLabel}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="font-monospace small bg-body px-2 py-1 rounded border">
                            {truncate(donation.reference || "-")}
                          </span>
                        </td>
                        <td>
                          {donation.created_at
                            ? format(
                                new Date(donation.created_at),
                                "dd/MM/yyyy HH:mm",
                              )
                            : "-"}
                        </td>
                        <td>
                          <div className="d-flex justify-content-center gap-2">
                            {txStatus === "pending" ? (
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => setConfirmTarget(donation)}
                                title="Valider le don & Envoyer l'email de confirmation"
                              >
                                <i className="fas fa-check"></i>
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline-primary"
                                onClick={() => {
                                  setResendEmail(donation.email || "");
                                  setResendTarget(donation);
                                }}
                                title="Envoyer / Renvoyer l'email de remerciement"
                              >
                                <i className="fas fa-paper-plane"></i>
                              </Button>
                            )}

                            <button
                              onClick={() => openDetails(donation)}
                              className="btn btn-info btn-sm"
                              title="Détails du don"
                            >
                              <i className="fas fa-eye"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="7" className="text-center text-muted py-4">
                      Aucun don trouvé.
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
          </>
        )}

        <Modal show={ui.mode === "details"} onHide={close} centered size="lg">
          <Modal.Header closeButton>
            <Modal.Title>Détails du don</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {ui.data && (
              <div className="container">
                <div className="card mb-4 shadow-sm">
                  <div className="card-body">
                    <h6 className="text-muted mb-3">Donateur</h6>
                    <div className="d-flex flex-wrap gap-4">
                      {!ui.data.anonymous && (
                        <div>
                          <div className="text-muted small">Nom complet</div>
                          <div className="fw-semibold">
                            <span className="text-uppercase">
                              {ui.data.nom}
                            </span>{" "}
                            <span className="text-capitalize">
                              {ui.data.prenom}
                            </span>
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="text-muted small">Email</div>
                        <div className="text-break">{ui.data.email || "-"}</div>
                      </div>
                      {ui.data.numero && (
                        <div>
                          <div className="text-muted small">Numéro</div>
                          <div className="text-break">
                            {ui.data.numero || "-"}
                          </div>
                        </div>
                      )}

                      <div>
                        {ui.data.anonymous && (
                          <Badge
                            bg={isDarkMode ? "primary-subtle" : "primary"}
                            className={`fs-6 border border-${
                              isDarkMode ? "primary-subtle" : "primary"
                            }`}
                          >
                            Don anonyme
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="card mb-4 shadow-sm">
                  <div className="card-body">
                    <h6 className="text-muted mb-3">Don</h6>
                    <div className="mb-3">
                      <div className="text-muted small">Montant</div>
                      <div className="fw-semibold">
                        {formatPrice(ui.data.montant)} FCFA
                      </div>
                    </div>
                    <div className="mb-3">
                      <div className="text-muted small">Référence</div>
                      <div className="fw-semibold">
                        <CopyableField value={ui.data.reference || "-"} />
                      </div>
                    </div>
                    <div className="mb-3">
                      <div className="text-muted small">Date</div>
                      <div>
                        {ui.data.created_at
                          ? format(
                              new Date(ui.data.created_at),
                              "dd/MM/yyyy HH:mm",
                            )
                          : "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted small mb-1">Message</div>
                      <div className="p-3 bg-body rounded border">
                        {ui.data.message || "Aucun message"}
                      </div>
                    </div>
                  </div>
                </div>

                {(() => {
                  const tx = getDonationTx(ui.data);
                  if (!tx) return null;
                  const meta = tx.metadata || {};
                  return (
                    <div className="card shadow-sm">
                      <div className="card-body">
                        <h6 className="text-muted mb-3">
                          Transaction &amp; Mobile Money
                        </h6>
                        <div className="border rounded p-3 bg-body">
                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
                            <div>
                              <div className="text-muted small">Statut</div>
                              <span className="fw-semibold">
                                {getStatusLabel(tx.status)}
                              </span>
                            </div>
                            <div>
                              <div className="text-muted small">Montant</div>
                              <div className="fw-semibold">
                                {formatPrice(tx.amount)} {tx.currency || "XOF"}
                              </div>
                            </div>
                            {meta.mobile_money_operator_label && (
                              <div>
                                <div className="text-muted small">
                                  Opérateur
                                </div>
                                <div className="fw-semibold">
                                  {meta.mobile_money_operator_label}
                                </div>
                              </div>
                            )}
                            {meta.payer_phone && (
                              <div>
                                <div className="text-muted small">
                                  Tél. émetteur
                                </div>
                                <CopyableField value={meta.payer_phone} />
                              </div>
                            )}
                            {meta.operator_reference && (
                              <div>
                                <div className="text-muted small">Réf. SMS</div>
                                <CopyableField
                                  value={meta.operator_reference}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </Modal.Body>
          <Modal.Footer>
            {ui.data &&
              (getDonationTx(ui.data)?.status === "pending" ? (
                <Button
                  variant="success"
                  onClick={() => setConfirmTarget(ui.data)}
                >
                  <i className="fas fa-check me-2"></i>
                  Valider le don &amp; Envoyer l&apos;email
                </Button>
              ) : (
                <Button
                  variant="outline-primary"
                  onClick={() => {
                    setResendEmail(ui.data.email || "");
                    setResendTarget(ui.data);
                  }}
                >
                  <i className="fas fa-paper-plane me-2"></i>
                  Envoyer / Renvoyer l&apos;email de confirmation
                </Button>
              ))}
            <Button variant="secondary" onClick={close}>
              Fermer
            </Button>
          </Modal.Footer>
        </Modal>

        <ConfirmPopup
          show={Boolean(confirmTarget)}
          onClose={() => setConfirmTarget(null)}
          onConfirm={handleConfirmDonation}
          title="Confirmer la réception du don (Tsedaka)"
          btnClass="success"
          confirmText="Confirmer & Envoyer l'email"
          body={
            <p className="mb-0">
              Confirmez-vous avoir bien reçu le don Mobile Money de{" "}
              <strong>{formatPrice(confirmTarget?.montant)} FCFA</strong> (réf.{" "}
              <code>{confirmTarget?.reference}</code>) ? Un email de
              confirmation et de remerciement sera automatiquement envoyé à{" "}
              <strong>{confirmTarget?.email}</strong>.
            </p>
          }
        />

        <ConfirmPopup
          show={Boolean(resendTarget)}
          onClose={() => setResendTarget(null)}
          onConfirm={handleSendConfirmationMail}
          title="Envoyer l'email de confirmation du don"
          btnClass="primary"
          confirmText="Envoyer l'email"
          body={
            <div>
              <p className="mb-2">
                Vérifiez ou ajustez l&apos;adresse email du donateur pour lui
                transmettre la confirmation de réception de son don :
              </p>
              <input
                type="email"
                className="form-control"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="email@donateur.com"
                required
              />
            </div>
          }
        />
      </div>
    </Layout>
  );
};

export default TsedakaList;
