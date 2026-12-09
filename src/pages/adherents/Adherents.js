import { useState } from "react";
import { Modal, Button } from "react-bootstrap";

import Layout from "../../components/Layout/Layout";
import Loader from "../../components/Layout/Loader";
import SearchBar from "../../components/Layout/SearchBar";
import HeaderWithFilter from "../../components/Layout/HeaderWithFilter";
import ConfirmPopup from "../../components/Layout/ConfirmPopup";

import AdhModalComponent from "../../components/adherents/AdhModalComponent";

import { useToast } from "../../context/ToastContext";
import { useCrudUI } from "../../hooks/useCrudUI";
import { useAdherents } from "../../hooks/useAdherents";
import AdherentsTable, {
  getPendingAdherentTx,
} from "../../components/adherents/AdherentsTable";
import { useFetchWithToken } from "../../hooks/useFetchWithToken";

const AdherentsPage = () => {
  const { fetchWithToken } = useFetchWithToken();
  const { showToast } = useToast();

  const {
    adherents,
    sortedAdherents,
    setSortedAdherents,
    loading,
    handleToggleValidate,
    confirmAdherentPayment,
  } = useAdherents(showToast);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [paymentConfirmTarget, setPaymentConfirmTarget] = useState(null);

  const { ui, setUi, close, openDetails, openToggle } = useCrudUI();

  const [sortOption, setSortOption] = useState("");

  // 🔍 filtre (les paiements en attente ou actifs remontent facilement)
  const filtered = [...sortedAdherents]
    .sort((a, b) => {
      const aPending = getPendingAdherentTx(a) ? 1 : 0;
      const bPending = getPendingAdherentTx(b) ? 1 : 0;
      if (bPending !== aPending) return bPending - aPending;
      return b.is_active - a.is_active;
    })
    .filter((a) =>
      `${a.nom} ${a.prenom} ${a.email}`
        .toLowerCase()
        .includes(searchQuery.toLowerCase()),
    );

  const handleToggle = async () => {
    if (!ui.data) return;
    await handleToggleValidate(ui.data);
    close();
  };

  const handleConfirmPayment = async () => {
    if (!paymentConfirmTarget) return;
    const { adherent, transaction } = paymentConfirmTarget;
    const updated = await confirmAdherentPayment(
      adherent.id,
      transaction?.id || null,
    );
    if (updated && ui.data?.id === updated.id) {
      setUi((prev) => ({ ...prev, data: updated }));
    }
    setPaymentConfirmTarget(null);
  };

  const handleShowDetails = async (adherent) => {
    setLoadingProfile(true);
    openDetails(adherent);

    try {
      const response = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/adherents/${adherent.id}`,
      );

      if (!response.ok) throw new Error("Erreur profil");

      const data = await response.json();
      const fullData = data.data;

      setUi((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          ...fullData,
          profile: fullData.profile,
        },
      }));
    } catch (err) {
      console.error("Erreur lors du chargement du profil:", err);
    } finally {
      setLoadingProfile(false);
    }
  };

  return (
    <Layout>
      <div className="container mt-2">
        {loading ? (
          <div
            className="d-flex justify-content-center"
            style={{ height: "80vh" }}
          >
            <Loader />
          </div>
        ) : (
          <>
            <SearchBar
              placeholder="Rechercher par : nom, prenom, email"
              onSearch={(query) => setSearchQuery(query)}
              delay={300}
            />

            <HeaderWithFilter
              title="Adhérents"
              main={adherents.length}
              dataList={adherents}
              sortOption={sortOption}
              setSortOption={setSortOption}
              setSortedList={setSortedAdherents}
              alphaField="nom"
              dateField="created_at"
            />

            <AdherentsTable
              adherents={filtered}
              onShowDetails={handleShowDetails}
              onToggleValidate={openToggle}
              onConfirmPayment={(adherent, transaction) =>
                setPaymentConfirmTarget({ adherent, transaction })
              }
            />
          </>
        )}
      </div>

      {/* DETAILS */}
      <Modal show={ui.mode === "details"} onHide={close} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>Détails de l&apos;adhérent</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {ui.data && (
            <AdhModalComponent
              selectedAdherent={ui.data}
              loading={loadingProfile}
              onConfirmPayment={(adherent, transaction) =>
                setPaymentConfirmTarget({ adherent, transaction })
              }
            />
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={close}>Fermer</Button>
        </Modal.Footer>
      </Modal>

      {/* Validation paiement Mobile Money Adhérent */}
      <ConfirmPopup
        show={Boolean(paymentConfirmTarget)}
        onClose={() => setPaymentConfirmTarget(null)}
        onConfirm={handleConfirmPayment}
        title="Valider le paiement Mobile Money de l'adhérent"
        btnClass="success"
        confirmText="Valider & Envoyer l'email"
        body={
          <p className="mb-0">
            Confirmez-vous la réception du règlement Mobile Money de{" "}
            <strong>
              {paymentConfirmTarget?.adherent?.prenom}{" "}
              {paymentConfirmTarget?.adherent?.nom}
            </strong>{" "}
            (réf. <code>{paymentConfirmTarget?.transaction?.reference}</code>) ?
            Cela activera/mettra à jour son abonnement et lui enverra
            automatiquement son email de confirmation.
          </p>
        }
      />

      {/* handleToggle */}
      <ConfirmPopup
        show={ui.mode === "toggle"}
        onClose={close}
        onConfirm={handleToggle}
        title={ui.data?.is_active ? "Désactivation" : "Activation"}
        btnClass={ui.data?.is_active ? "danger" : "success"}
        body={
          <p>
            {ui.data?.is_active ? "Désactiver" : "Activer"} le compte de{" "}
            <strong>
              {ui.data?.nom} {ui.data?.prenom}
            </strong>{" "}
            ?
          </p>
        }
      />
    </Layout>
  );
};

export default AdherentsPage;
