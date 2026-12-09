import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import Layout from "../../components/Layout/LayoutAdherent";
import CopyableField from "../../components/ui/CopyableField";

const PaymentSuccess = () => {
  const [searchParams] = useSearchParams();
  const isManual = searchParams.get("mode") === "manual";
  const reference = searchParams.get("ref");

  return (
    <Layout>
      <div
        className="d-flex align-items-center justify-content-center bg-body px-3"
        style={{
          minHeight: "85vh",
        }}
      >
        <div
          className="card shadow-sm p-4 p-md-5 text-center border"
          style={{ maxWidth: "520px", borderRadius: "15px" }}
        >
          <div className="mb-3">
            <i className="fas fa-check-circle fa-4x text-success"></i>
          </div>
          <h3 className="fw-bold mb-3">
            {isManual
              ? "Déclaration de paiement transmise !"
              : "Opération réussie !"}
          </h3>
          <p className="text-muted mb-4">
            {isManual
              ? "Merci ! L'administration a bien été notifiée de votre transfert Mobile Money. Dès validation de la réception, votre abonnement sera mis à jour et vous recevrez un email de confirmation."
              : "Le paiement a été traité avec succès. L'adhérent a été mis à jour et la transaction est enregistrée."}
          </p>

          {reference && (
            <div className="mb-4">
              <div className="text-muted small text-uppercase fw-bold mb-1">
                Référence à conserver
              </div>
              <CopyableField value={reference} />
            </div>
          )}

          <div className="d-grid gap-2">
            <Link to="/adherent/profil" className="btn btn-primary btn-lg">
              Retour à mon profil
            </Link>
            <Link
              to="/adherent/home"
              className="btn btn-link text-decoration-none"
            >
              Accueil
            </Link>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default PaymentSuccess;
