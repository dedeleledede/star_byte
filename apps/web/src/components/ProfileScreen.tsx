import type { SyntheticEvent } from "react";
import { AvatarSquare } from "./Avatars";

export function ProfileScreen({
    user, displayName, setDisplayName,
    avatarUrl, setAvatarUrl,
    bio, setBio, statusText, setStatusText,
    isBioPublic, setIsBioPublic,
    isStatusPublic, setIsStatusPublic,
    isAvatarPublic, setIsAvatarPublic,
    onAvatarUpload, isUploadingAvatar,
    uploadProgress, onCancelUpload,
    onBack, onSave, isSaving, error, uploadError
}: {
    user: {
        username: string;
        displayName: string;
        avatarUrl?: string | null;
        bio?: string | null;
        statusText?: string | null;
        isBioPublic?: number;
        isStatusPublic?: number;
        isAvatarPublic?: number;
    };
    displayName: string;
    setDisplayName: (value: string) => void;
    avatarUrl: string;
    setAvatarUrl: (value: string) => void;
    bio: string;
    setBio: (value: string) => void;
    statusText: string;
    setStatusText: (value: string) => void;
    isBioPublic: boolean;
    setIsBioPublic: (value: boolean) => void;
    isStatusPublic: boolean;
    setIsStatusPublic: (value: boolean) => void;
    isAvatarPublic: boolean;
    setIsAvatarPublic: (value: boolean) => void;
    onAvatarUpload: (file: File) => void;
    isUploadingAvatar: boolean;
    uploadProgress: number;
    onCancelUpload: () => void;
    onBack: () => void;
    onSave: (event: SyntheticEvent) => void;
    isSaving: boolean;
    error?: string;
    uploadError?: string;
}) {
    return (
        <main className="thread-panel">
            <header className="thread-header">
                <h2>Profile</h2>
                <p className="muted">account settings</p>
            </header>

            <section className="profile-screen">
                <div className="profile-screen-top">
                    <AvatarSquare
                        displayName={displayName || user.displayName}
                        avatarUrl={avatarUrl || user.avatarUrl}
                        size="lg"
                    />

                    <div className="profile-screen-copy">
                        <strong>{user.username}</strong>
                        <div className="muted">@{user.username}</div>
                    </div>
                </div>

                <form className="profile-form" onSubmit={onSave}>
                    <label className="stack">
                        <span>Display name</span>
                        <input
                            value={displayName}
                            onChange={(event) => setDisplayName(event.target.value)}
                        />
                    </label>

                    <label className="stack">
                        <span>Avatar URL</span>
                        <input
                            value={avatarUrl}
                            onChange={(event) => setAvatarUrl(event.target.value)}
                        />
                    </label>

                    <label className="button upload-button">
                        {isUploadingAvatar ? `Uploading... ${uploadProgress}%` : "Upload profile image"}
                        <input
                            className="file-input"
                            type="file"
                            accept="image/png,image/jpeg,image/gif,image/webp"
                            disabled={isUploadingAvatar}
                            onChange={(event) => {
                                const file = event.target.files?.[0];
                                if (file) onAvatarUpload(file);
                                event.target.value = "";
                            }}
                        />
                    </label>

                    {isUploadingAvatar && (
                        <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "8px" }}>
                            <progress value={uploadProgress} max="100" style={{ width: "100%" }} />
                            <button type="button" className="button" onClick={onCancelUpload}>
                                Cancel
                            </button>
                        </div>
                    )}

                    <label className="stack">
                        <span>Status</span>
                        <input
                            value={statusText}
                            onChange={(event) => setStatusText(event.target.value)}
                        />
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.9rem" }}>
                        <input
                            type="checkbox"
                            checked={isStatusPublic}
                            onChange={(e) => setIsStatusPublic(e.target.checked)}
                        />
                        <span>Make status public</span>
                    </label>

                    <label className="stack">
                        <span>Bio</span>
                        <textarea
                            value={bio}
                            onChange={(event) => setBio(event.target.value)}
                            rows={6}
                        />
                    </label>

                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.9rem" }}>
                            <input
                                type="checkbox"
                                checked={isBioPublic}
                                onChange={(e) => setIsBioPublic(e.target.checked)}
                            />
                            <span>Make bio public</span>
                        </label>

                        <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.9rem" }}>
                            <input
                                type="checkbox"
                                checked={isAvatarPublic}
                                onChange={(e) => setIsAvatarPublic(e.target.checked)}
                            />
                            <span>Make avatar public</span>
                        </label>
                    </div>

                    {(error || uploadError) && <p className="error">{error ?? uploadError}</p>}

                    <div className="profile-actions">
                        <button type="button" className="button" onClick={onBack}>
                            Back
                        </button>
                        <button className="button button-primary" disabled={isSaving}>
                            {isSaving ? "Saving..." : "Save profile"}
                        </button>
                    </div>
                </form>
            </section>
        </main>
    );
}
