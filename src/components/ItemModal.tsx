import { useEffect, useState } from "react";
import { Eye, EyeOff, FileText, Globe, Sparkles, X } from "lucide-react";
import type {
  CreateItemRequest,
  UpdateItemRequest,
  VaultItemDetail,
} from "../types";
import { api, formatApiError } from "../api";

interface ItemModalProps {
  mode: "create" | "edit";
  initialItem?: VaultItemDetail | null;
  existingGroups: string[];
  defaultGroup?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function ItemModal({
  mode,
  initialItem,
  existingGroups,
  defaultGroup = "",
  onClose,
  onSaved,
}: ItemModalProps) {
  const [isSecureNote, setIsSecureNote] = useState(
    initialItem?.isSecureNote ?? false,
  );
  const [name, setName] = useState(initialItem?.name ?? "");
  const [group, setGroup] = useState(initialItem?.group ?? defaultGroup);
  const [url, setUrl] = useState(initialItem?.url ?? "https://");
  const [username, setUsername] = useState(initialItem?.username ?? "");
  const [password, setPassword] = useState(initialItem?.password ?? "");
  const [note, setNote] = useState(initialItem?.note ?? "");
  const [showPassword, setShowPassword] = useState(mode === "create");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleGenerateInline() {
    try {
      const gen = await api.generatePassword({
        length: 20,
        uppercase: true,
        lowercase: true,
        digits: true,
        symbols: true,
        avoidAmbiguous: true,
      });
      setPassword(gen.password);
      setShowPassword(true);
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Le nom de l'élément est obligatoire.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (mode === "create") {
        const req: CreateItemRequest = {
          name: name.trim(),
          group: group.trim(),
          username: isSecureNote ? "" : username,
          password: isSecureNote ? "" : password,
          url: isSecureNote ? "http://sn" : url.trim(),
          note,
          isSecureNote,
        };
        await api.createItem(req);
      } else if (initialItem) {
        const req: UpdateItemRequest = {
          name: name.trim(),
          group: group.trim(),
          username,
          password,
          url: url.trim(),
          note,
        };
        await api.updateItem(initialItem.id, req);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            {mode === "create"
              ? "Nouvel élément dans le coffre"
              : `Modifier « ${initialItem?.name ?? ""} »`}
          </h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>

        {mode === "create" && (
          <div className="segmented-type">
            <button
              type="button"
              className={!isSecureNote ? "active" : ""}
              onClick={() => setIsSecureNote(false)}
            >
              <Globe size={15} /> Mot de passe
            </button>
            <button
              type="button"
              className={isSecureNote ? "active" : ""}
              onClick={() => setIsSecureNote(true)}
            >
              <FileText size={15} /> Note sécurisée
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-grid-2">
            <label className="field-group">
              <span>Nom *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isSecureNote ? "Ex: Carte bancaire" : "Ex: GitHub"}
                autoFocus
              />
            </label>

            <label className="field-group">
              <span>Dossier</span>
              <input
                type="text"
                list="vault-groups-list"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                placeholder="Ex: Travail, Perso, Finance"
              />
              <datalist id="vault-groups-list">
                {existingGroups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </label>
          </div>

          {!isSecureNote && (
            <>
              <label className="field-group">
                <span>URL du site</span>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://exemple.com"
                />
              </label>

              <label className="field-group">
                <span>Identifiant / E-mail</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="alice@exemple.com"
                />
              </label>

              <label className="field-group">
                <span>Mot de passe</span>
                <div className="input-with-action">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Saisir ou générer un mot de passe"
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void handleGenerateInline()}
                    title="Générer un mot de passe fort"
                  >
                    <Sparkles size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    title="Afficher / masquer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            </>
          )}

          <label className="field-group">
            <span>Notes</span>
            <textarea
              rows={isSecureNote ? 7 : 4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Notes privées, codes de secours..."
            />
          </label>

          {error && <div className="error-banner">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving
                ? "Enregistrement & synchro..."
                : mode === "create"
                  ? "Créer dans LastPass"
                  : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
