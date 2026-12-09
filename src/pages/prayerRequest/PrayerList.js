import React, { useState, useEffect } from "react";
import { Table, Button, Modal } from "react-bootstrap";
import Layout from "../../components/Layout/Layout";
import HeaderWithFilter from "../../components/Layout/HeaderWithFilter";
import Loader from "../../components/Layout/Loader";
import ConfirmPopup from "../../components/Layout/ConfirmPopup";
import SearchBar from "../../components/Layout/SearchBar";
import { useFetchWithToken } from "../../hooks/useFetchWithToken";
import { format } from "date-fns";
import { useToast } from "../../context/ToastContext";
import { formatPrenom, getStatusLabel } from "../../utils/useful";
import CopyableField from "../../components/ui/CopyableField";
import { useCrudUI } from "../../hooks/useCrudUI";
import { PaymentProofLink } from "../../utils/paymentProof";

const PrayerList = () => {
  const { fetchWithToken } = useFetchWithToken();
  const { showToast } = useToast();
  const { ui, setUi, close, openDetails, openDelete } = useCrudUI();

  const [prayers, setPrayers] = useState([]);
  const [sortedPrayers, setSortedPrayers] = useState([]);
  const [sortOption, setSortOption] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [validateTarget, setValidateTarget] = useState(null);

  useEffect(() => {
    const fetchPrayers = async () => {
      setLoading(true);
      try {
        const response = await fetchWithToken(
          `${process.env.REACT_APP_API_BASE_URL}/prayer-requests`,
        );
        if (!response.ok)
          throw new Error("Erreur lors de la récupération des demandes.");
        const data = await response.json();
        setPrayers(data.data || []);
        setSortedPrayers(data.data || []);
      } catch (err) {
        showToast(
          "Impossible de charger les données : " + err.message,
          "danger",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchPrayers();
  }, [showToast, fetchWithToken]);

  const syncUpdatedPrayer = (updated) => {
    setPrayers((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p)),
    );
    setSortedPrayers((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p)),
    );
    if (ui.data?.id === updated.id) {
      setUi((prev) => ({ ...prev, data: updated }));
    }
  };

  const handleValidatePrayer = async () => {
    if (!validateTarget) return;
    try {
      const response = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/prayer-requests/${validateTarget.id}/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Échec de la validation.");
      }
      if (result.data) {
        syncUpdatedPrayer(result.data);
      }
      showToast(
        result.message || "Demande de prière validée et email envoyé !",
        "success",
      );
      setValidateTarget(null);
    } catch (err) {
      showToast(err.message || "Erreur lors de la validation.", "danger");
    }
  };

  const handleResendConfirmation = async (prayer) => {
    try {
      const response = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/prayer-requests/${prayer.id}/send-confirmation`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Échec de l'envoi.");
      }
      showToast(result.message || "Email renvoyé !", "success");
    } catch (err) {
      showToast(err.message || "Erreur lors du renvoi.", "danger");
    }
  };

  const filteredPrayers = sortedPrayers.filter((prayer) => {
    if (statusFilter === "validated" && !prayer.is_validated) return false;
    if (statusFilter === "pending" && prayer.is_validated) return false;

    return `${prayer.objet || ""} ${prayer.nom || ""} ${prayer.prenom || ""} ${prayer.email || ""}`
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
  });

  const handleDelete = async () => {
    if (!ui.data) return;
    try {
      const response = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/prayer-requests/${ui.data.id}`,
        { method: "DELETE" },
      );
      const result = await response.json();
      if (result.status === "deleted") {
        showToast("Demande supprimée !", "success");
        const updated = prayers.filter((p) => p.id !== ui.data.id);
        setPrayers(updated);
        setSortedPrayers(updated);
      } else {
        showToast("Échec de la suppression.", "danger");
      }
    } catch {
      showToast("Une erreur est survenue lors de la suppression.", "danger");
    } finally {
      close();
    }
  };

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
              placeholder="Rechercher une demande de prière..."
              onSearch={(query) => setSearchQuery(query)}
              delay={300}
            />
            <HeaderWithFilter
              title2="Demandes de Prière"
              main={prayers.length || null}
              filter={statusFilter}
              setFilter={setStatusFilter}
              filterOptions={[
                { label: "Tous les statuts", value: "" },
                { label: "En attente", value: "pending" },
                { label: "Validées", value: "validated" },
              ]}
              sortOption={sortOption}
              setSortOption={setSortOption}
              dataList={prayers}
              setSortedList={setSortedPrayers}
              dateField="created_at"
            />
            <Table hover responsive className="align-middle shadow-sm">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Demandeur</th>
                  <th>Objet</th>
                  <th>Montant</th>
                  <th>Statut</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPrayers.length > 0 ? (
                  filteredPrayers.map((prayer, index) => {
                    const tx = prayer.transactions?.[0];
                    const operatorLabel =
                      tx?.metadata?.mobile_money_operator_label;

                    return (
                      <tr key={prayer.id || index}>
                        <td className="fw-bold">{index + 1}</td>
                        <td>
                          <div className="fw-semibold">
                            <span className="text-capitalize">
                              {formatPrenom(prayer.prenom)}
                            </span>{" "}
                            {(prayer.nom || "").toUpperCase()}
                          </div>
                          <div className="text-muted small">{prayer.email}</div>
                        </td>
                        <td>{prayer.objet}</td>
                        <td>
                          <div className="fw-semibold">
                            {tx?.amount
                              ? `${parseFloat(tx.amount).toLocaleString("fr-FR")} ${tx.currency || "XOF"}`
                              : "-"}
                          </div>
                          {operatorLabel && (
                            <span className="badge bg-body-tertiary text-body border small">
                              {operatorLabel}
                            </span>
                          )}
                        </td>
                        <td>
                          {prayer.is_validated ? (
                            <span className="badge bg-success">Validée</span>
                          ) : (
                            <span className="badge bg-warning text-dark">
                              En attente
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="d-flex justify-content-center gap-2">
                            {!prayer.is_validated && (
                              <Button
                                variant="success"
                                size="sm"
                                onClick={() => setValidateTarget(prayer)}
                                title="Valider le paiement & Envoyer l'email de confirmation"
                              >
                                <i className="fas fa-check"></i>
                              </Button>
                            )}
                            <button
                              onClick={() => openDetails(prayer)}
                              className="btn btn-info btn-sm"
                              title="Détails"
                            >
                              <i className="fas fa-eye"></i>
                            </button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => openDelete(prayer)}
                              title="Supprimer"
                            >
                              <i className="fas fa-trash"></i>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="6" className="text-center text-muted py-4">
                      Aucune demande trouvée.
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
          </>
        )}
      </div>

      <Modal show={ui.mode === "details"} onHide={close} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>Détails de la Demande</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {ui.data && (
            <div className="container">
              <div className="card mb-4 shadow-sm">
                <div className="card-body">
                  <h6 className="text-muted mb-3">Utilisateur</h6>

                  <div className="d-flex flex-wrap gap-4">
                    <div>
                      <div className="text-muted small">Nom complet</div>
                      <div className="fw-semibold">
                        <span className="text-uppercase">{ui.data.nom}</span>{" "}
                        <span className="text-capitalize">
                          {ui.data.prenom}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="text-muted small">Email</div>
                      <div className="text-break">{ui.data.email}</div>
                    </div>
                    {ui.data.numero && (
                      <div>
                        <div className="text-muted small">Numéro</div>
                        <div className="text-break">
                          {ui.data.numero || "-"}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="card mb-4 shadow-sm">
                <div className="card-body">
                  <h6 className="text-muted mb-3">Demande</h6>

                  <div className="mb-3">
                    <div className="text-muted small">Objet</div>
                    <div className="fw-semibold">{ui.data.objet}</div>
                  </div>

                  <div>
                    <div className="text-muted small mb-1">Message</div>
                    <div className="p-3 bg-body rounded border">
                      {ui.data.message}
                    </div>
                  </div>
                </div>
              </div>

              <div className="card mb-4 shadow-sm">
                <div className="card-body">
                  <h6 className="text-muted mb-3">Statut</h6>

                  <div className="d-flex align-items-center gap-3 flex-wrap">
                    <div>
                      <div className="text-muted small">Validation</div>
                      {ui.data.is_validated ? (
                        <span className="badge bg-success">Validée</span>
                      ) : (
                        <span className="badge bg-warning text-dark">
                          En attente
                        </span>
                      )}
                    </div>

                    <div>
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
                  </div>
                </div>
              </div>

              {ui.data.transactions?.length > 0 && (
                <div className="card shadow-sm">
                  <div className="card-body">
                    <h6 className="text-muted mb-3">
                      Transaction &amp; Mobile Money
                    </h6>

                    {ui.data.transactions.map((t) => {
                      const meta = t.metadata || {};
                      return (
                        <div
                          key={t.id}
                          className="border rounded p-3 mb-2 bg-body"
                        >
                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
                            <div>
                              <div className="text-muted small">Référence</div>
                              <CopyableField value={t.reference} />
                            </div>

                            <div>
                              <div className="text-muted small">Montant</div>
                              <div className="fw-semibold">
                                {parseFloat(t.amount).toLocaleString("fr-FR")}{" "}
                                {t.currency || "XOF"}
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

                            <div>
                              <PaymentProofLink metadata={meta} />
                            </div>

                            <div>
                              <div className="text-muted small">Statut</div>
                              <span
                                className={`badge bg-${
                                  t.status === "success"
                                    ? "success"
                                    : t.status === "failed"
                                      ? "danger"
                                      : "warning text-dark"
                                }`}
                              >
                                {getStatusLabel(t.status)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          {ui.data &&
            (!ui.data.is_validated ? (
              <Button
                variant="success"
                onClick={() => setValidateTarget(ui.data)}
              >
                <i className="fas fa-check me-2"></i>
                Valider &amp; Envoyer l&apos;email
              </Button>
            ) : (
              <Button
                variant="outline-primary"
                onClick={() => handleResendConfirmation(ui.data)}
              >
                <i className="fas fa-paper-plane me-2"></i>
                Renvoyer l&apos;email de confirmation
              </Button>
            ))}
          <Button variant="secondary" onClick={close}>
            Fermer
          </Button>
        </Modal.Footer>
      </Modal>

      <ConfirmPopup
        show={Boolean(validateTarget)}
        onClose={() => setValidateTarget(null)}
        onConfirm={handleValidatePrayer}
        title="Valider la demande de prière"
        btnClass="success"
        confirmText="Valider & Envoyer l'email"
        body={
          <p className="mb-0">
            Confirmez-vous la réception du règlement Mobile Money pour la
            demande de prière <strong>{validateTarget?.objet}</strong> ? Un
            email de confirmation sera immédiatement transmis à{" "}
            <strong>{validateTarget?.email}</strong>.
          </p>
        }
      />

      <ConfirmPopup
        show={ui.mode === "delete"}
        onClose={close}
        onConfirm={handleDelete}
        title="Confirmer la suppression"
        body={
          <p>
            Voulez-vous vraiment supprimer la demande de prière{" "}
            <strong>{ui.data?.objet || "Inconnue"}</strong> ?
          </p>
        }
      />
    </Layout>
  );
};

export default PrayerList;
