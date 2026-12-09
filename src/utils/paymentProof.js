import React from "react";

export const resolveProofUrl = (metadata) => {
  if (!metadata) return null;

  if (
    metadata.payment_proof_path &&
    process.env.REACT_APP_API_BASE_URL_STORAGE
  ) {
    const base = process.env.REACT_APP_API_BASE_URL_STORAGE.replace(/\/$/, "");
    const cleanPath = String(metadata.payment_proof_path).replace(/^\//, "");
    return `${base}/${cleanPath}`;
  }

  return metadata.payment_proof_url || null;
};

export const PaymentProofLink = ({ metadata }) => {
  const url = resolveProofUrl(metadata);
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
    >
      <i className="fas fa-image"></i>
      <span>Voir la capture du dépôt</span>
    </a>
  );
};
