import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { AlertTriangle, Calendar, Code2, Heart, Mail, Shield, X } from "lucide-react";

interface AboutModalProps {
  onClose: () => void;
}

export function AboutModal({ onClose }: AboutModalProps) {
  const [version, setVersion] = useState("0.1.0");

  useEffect(() => {
    void getVersion()
      .then((v) => setVersion(v))
      .catch(() => {});
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card about-modal" onClick={(e) => e.stopPropagation()}>
        <div className="about-close-row">
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="about-hero">
          <div className="brand-badge">
            <Shield size={28} strokeWidth={2.2} />
          </div>
          <h2>LastPass Vault</h2>
          <div className="about-version">Version {version}</div>
        </div>

        <div className="about-meta-card">
          <div className="about-meta-row">
            <Code2 size={15} />
            <div>
              <strong>Philippe BAQUÉ</strong>
              <span>Architecte de développement</span>
            </div>
          </div>
          <div className="about-meta-row">
            <Mail size={15} />
            <a href="mailto:philippe@baque.fr" className="about-mail selectable">
              philippe@baque.fr
            </a>
          </div>
          <div className="about-meta-row">
            <Calendar size={15} />
            <span>Créée le 25 novembre 2026</span>
          </div>
        </div>

        <div className="about-story">
          <p>
            <Heart size={15} className="about-heart" fill="currentColor" /> Créée
            avec amour ❤️ par un développeur indépendant (architecte de
            développement), avec l'aide de l'IA de Google, pour pallier le
            manque d'ergonomie de l'application macOS proposée par LastPass.
          </p>
          <p className="about-independence">
            Projet indépendant : son auteur n'est ni membre, ni affilié, ni
            mandaté par la société LastPass.
          </p>
        </div>

        <div className="about-disclaimer">
          <div className="about-disclaimer-title">
            <AlertTriangle size={15} />
            <span>Avertissement & non-responsabilité</span>
          </div>
          <p>
            Cette application est fournie « en l'état », sans aucune garantie
            expresse ou implicite quant à son fonctionnement, sa sécurité ou
            l'intégrité des données. Avant toute utilisation sur un coffre réel,
            vérifiez son comportement, évaluez les conséquences possibles et
            conservez une sauvegarde à jour de vos identifiants — sinon, ne
            l'utilisez pas.
          </p>
          <p>
            L'utilisation se fait sous l'entière et exclusive responsabilité de
            l'usager. Le développeur décline toute responsabilité en cas de
            dysfonctionnement, mauvais usage, perte, altération ou divulgation de
            données, ou de tout préjudice direct ou indirect lié à cette
            application.
          </p>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-primary" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
