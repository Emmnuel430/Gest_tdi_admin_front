import { useState, useEffect, useCallback } from "react";
import { useFetchWithToken } from "./useFetchWithToken";

export const useAdherents = (showToast) => {
  const { fetchWithToken } = useFetchWithToken();
  const [adherents, setAdherents] = useState([]);
  const [sortedAdherents, setSortedAdherents] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchAdherents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/adherents`,
      );
      if (!res.ok) throw new Error("Erreur API");
      const data = await res.json();

      setAdherents(data);
      setSortedAdherents(data);
    } catch (err) {
      showToast("Erreur chargement : " + err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast, fetchWithToken]);

  useEffect(() => {
    fetchAdherents();
  }, [fetchAdherents]);

  const deleteAdherent = async (id) => {
    try {
      const res = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/adherents/${id}`,
        { method: "DELETE" },
      );

      const result = await res.json();

      if (result.status === "deleted") {
        setAdherents((prev) => prev.filter((a) => a.id !== id));
        setSortedAdherents((prev) => prev.filter((a) => a.id !== id));
        showToast("Supprimé avec succès", "success");
      } else {
        throw new Error();
      }
    } catch {
      showToast("Erreur suppression", "error");
    }
  };

  const handleToggleValidate = async (adherent) => {
    try {
      const res = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/adherents/${adherent.id}/toggle-validate`,
        { method: "PATCH" },
      );

      const data = await res.json();

      if (res.ok) {
        showToast(data.message, "success");

        setAdherents((prev) =>
          prev.map((a) =>
            a.id === adherent.id ? { ...a, is_active: !a.is_active } : a,
          ),
        );
        setSortedAdherents((prev) =>
          prev.map((a) =>
            a.id === adherent.id ? { ...a, is_active: !a.is_active } : a,
          ),
        );
      }
    } catch {
      showToast("Erreur lors de la validation", "error");
    }
  };

  const confirmAdherentPayment = async (adherentId, transactionId = null) => {
    try {
      const res = await fetchWithToken(
        `${process.env.REACT_APP_API_BASE_URL}/adherents/${adherentId}/confirm-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            transactionId ? { transaction_id: transactionId } : {},
          ),
        },
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Erreur lors de la validation");
      }

      if (data.data) {
        setAdherents((prev) =>
          prev.map((a) => (a.id === adherentId ? data.data : a)),
        );
        setSortedAdherents((prev) =>
          prev.map((a) => (a.id === adherentId ? data.data : a)),
        );
      }

      showToast(
        data.message || "Paiement validé et email envoyé à l'adhérent !",
        "success",
      );
      return data.data;
    } catch (err) {
      showToast(err.message || "Erreur lors de la validation", "danger");
      return null;
    }
  };

  return {
    adherents,
    sortedAdherents,
    setSortedAdherents,
    loading,
    deleteAdherent,
    handleToggleValidate,
    confirmAdherentPayment,
  };
};
