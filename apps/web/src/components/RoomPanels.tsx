import { useState } from "react";
import type { Room, RoomOnboardingInput, RoomUser } from "../api";
import { AvatarSquare } from "./Avatars";

interface RoomJoinPanelProps {
    roomName: string;
    onRoomNameChange: (value: string) => void;
    creating: boolean;
    createError: Error | null;
    onCreate: () => void;
    roomPass: string;
    onRoomPassChange: (value: string) => void;
    joining: boolean;
    joinError: Error | null;
    onJoin: () => void;
    onClose: () => void;
}

export function RoomJoinPanel({
    roomName, onRoomNameChange, creating, createError, onCreate,
    roomPass, onRoomPassChange, joining, joinError, onJoin, onClose
}: RoomJoinPanelProps) {
    return (
        <div className="overlay-backdrop" onClick={onClose}>
            <div className="overlay-panel room-overlay" onClick={(event) => event.stopPropagation()}>
                <div className="room-overlay-header">
                    <strong>Rooms</strong>
                    <button className="button" type="button" onClick={onClose}>Close</button>
                </div>
                <div className="room-overlay-grid">
                    <div className="stack">
                        <div className="section-title">Create / Join Room</div>
                        <input placeholder="Room name" value={roomName} onChange={(event) => onRoomNameChange(event.target.value)} />
                        <button className="button button-primary" type="button" onClick={onCreate} disabled={creating || !roomName.trim()}>
                            {creating ? "Creating..." : "Create Room"}
                        </button>
                        <input placeholder="starbyte://1234-1234" value={roomPass} onChange={(event) => onRoomPassChange(event.target.value)} />
                        <button className="button" type="button" onClick={onJoin} disabled={joining || !roomPass.trim()}>
                            {joining ? "Joining..." : "Join Room"}
                        </button>
                        {createError && <p className="error">{createError.message}</p>}
                        {joinError && <p className="error">{joinError.message}</p>}
                    </div>
                </div>
            </div>
        </div>
    );
}

interface RoomPassPanelProps {
    room: Room;
    copied: boolean;
    onClose: () => void;
    onGenerate: () => void;
    onCopy: () => void;
    onDelete: () => void;
}

export function RoomPassPanel({ room, copied, onClose, onGenerate, onCopy, onDelete }: RoomPassPanelProps) {
    return (
        <div className="overlay-backdrop" onClick={onClose}>
            <div className="overlay-panel room-overlay room-pass-panel" onClick={(event) => event.stopPropagation()}>
                <div className="room-overlay-header">
                    <strong>Room Pass</strong>
                    <button className="button" type="button" onClick={onClose}>Close</button>
                </div>
                <div className="stack">
                    <div className="muted">{room.name}</div>
                    <input readOnly value={room.roomPass ? `starbyte://${room.roomPass}` : ""} placeholder="No room pass yet" />
                    <div className="profile-actions">
                        <button className="button button-primary" type="button" onClick={onGenerate}>
                            {room.roomPass ? "Regenerate" : "Generate"}
                        </button>
                        <button className="button" type="button" disabled={!room.roomPass} onClick={onCopy}>
                            {copied ? "Copied" : "Copy link"}
                        </button>
                        <button className="button" type="button" disabled={!room.roomPass} onClick={onDelete}>
                            Delete
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

interface RoomIconPanelProps {
    draft: string;
    onDraftChange: (value: string) => void;
    onClose: () => void;
    onSave: () => void;
    onRemove: () => void;
}

export function RoomIconPanel({ draft, onDraftChange, onClose, onSave, onRemove }: RoomIconPanelProps) {
    return (
        <div className="overlay-backdrop" onClick={onClose}>
            <div className="overlay-panel room-overlay room-pass-panel" onClick={(event) => event.stopPropagation()}>
                <div className="room-overlay-header">
                    <strong>Room Icon</strong>
                    <button className="button" type="button" onClick={onClose}>Close</button>
                </div>
                <div className="stack">
                    <input placeholder="Image URL" value={draft} onChange={(event) => onDraftChange(event.target.value)} />
                    <div className="profile-actions">
                        <button className="button button-primary" type="button" onClick={onSave}>Save</button>
                        <button className="button" type="button" onClick={onRemove}>Remove</button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function RoomOnboardingPanel({ room, pending, completing, error, onClose, onContinue, onEdit }: {
    room: Room;
    pending: boolean;
    completing: boolean;
    error: Error | null;
    onClose?: () => void;
    onContinue?: () => void;
    onEdit?: () => void;
}) {
    return <div className="overlay-backdrop" onClick={() => { if (!pending) onClose?.(); }}>
        <div className="overlay-panel room-overlay room-onboarding-panel" role="dialog" aria-modal="true"
            aria-label={`${room.name} room information`} onClick={(event) => event.stopPropagation()}>
            <div className="room-overlay-header">
                <strong>{pending ? `Welcome to ${room.name}` : room.name}</strong>
                {!pending && <button className="button" type="button" onClick={onClose}>Close</button>}
            </div>
            {room.welcomeMessage && <section className="onboarding-section">
                <h3>Welcome</h3><p>{room.welcomeMessage}</p>
            </section>}
            {room.description && <section className="onboarding-section">
                <h3>About this room</h3><p>{room.description}</p>
            </section>}
            {room.rules && <section className="onboarding-section">
                <h3>Rules</h3><p>{room.rules}</p>
            </section>}
            {room.onboardingSteps.length > 0 && <section className="onboarding-section">
                <h3>Getting started</h3>
                <ol>{room.onboardingSteps.map((step, index) => <li key={index}>{step}</li>)}</ol>
            </section>}
            {!room.welcomeMessage && !room.description && !room.rules && room.onboardingSteps.length === 0 &&
                <p className="muted">No room information has been added yet.</p>}
            {error && <p className="error">{error.message}</p>}
            <div className="profile-actions">
                {pending && <button className="button button-primary" type="button" disabled={completing} onClick={onContinue}>
                    {completing ? "Continuing..." : "Continue to room"}
                </button>}
                {!pending && onEdit && <button className="button" type="button" onClick={onEdit}>Edit onboarding</button>}
            </div>
        </div>
    </div>;
}

export function RoomOnboardingEditor({ room, saving, error, onClose, onSave }: {
    room: Room;
    saving: boolean;
    error: Error | null;
    onClose: () => void;
    onSave: (input: RoomOnboardingInput) => void;
}) {
    const [description, setDescription] = useState(room.description);
    const [rules, setRules] = useState(room.rules);
    const [welcomeMessage, setWelcomeMessage] = useState(room.welcomeMessage);
    const [steps, setSteps] = useState(room.onboardingSteps);
    return <div className="overlay-backdrop" onClick={onClose}>
        <div className="overlay-panel room-overlay room-onboarding-panel" role="dialog" aria-modal="true"
            aria-label={`Edit ${room.name} onboarding`} onClick={(event) => event.stopPropagation()}>
            <div className="room-overlay-header">
                <strong>Edit {room.name} onboarding</strong>
                <button className="button" type="button" onClick={onClose}>Close</button>
            </div>
            <label className="stack"><span>Description</span>
                <textarea value={description} maxLength={500} rows={2} onChange={(event) => setDescription(event.target.value)} />
            </label>
            <label className="stack"><span>Welcome message</span>
                <textarea value={welcomeMessage} maxLength={1000} rows={3} onChange={(event) => setWelcomeMessage(event.target.value)} />
            </label>
            <label className="stack"><span>Rules</span>
                <textarea value={rules} maxLength={4000} rows={4} onChange={(event) => setRules(event.target.value)} />
            </label>
            <div className="stack">
                <strong>Optional steps</strong>
                {steps.map((step, index) => <div className="onboarding-step-edit" key={index}>
                    <input aria-label={`Step ${index + 1}`} maxLength={200} value={step}
                        onChange={(event) => setSteps((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} />
                    <button type="button" className="button" aria-label={`Remove step ${index + 1}`}
                        onClick={() => setSteps((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
                </div>)}
                {steps.length < 8 && <button type="button" className="button" onClick={() => setSteps((current) => [...current, ""])}>Add step</button>}
            </div>
            {error && <p className="error">{error.message}</p>}
            <button type="button" className="button button-primary" disabled={saving}
                onClick={() => onSave({ description: description.trim(), rules: rules.trim(),
                    welcomeMessage: welcomeMessage.trim(), onboardingSteps: steps.map((step) => step.trim()).filter(Boolean) })}>
                {saving ? "Saving..." : "Save onboarding"}
            </button>
        </div>
    </div>;
}

interface UserProfilePanelProps {
    user: RoomUser;
    currentUserId?: string;
    opening: boolean;
    error: Error | null;
    onClose: () => void;
    onMessage: () => void;
}

export function UserProfilePanel({ user, currentUserId, opening, error, onClose, onMessage }: UserProfilePanelProps) {
    return (
        <div className="overlay-backdrop" onClick={onClose}>
            <div className="overlay-panel room-overlay" onClick={(event) => event.stopPropagation()}>
                <div className="room-overlay-header">
                    <strong>User Profile</strong>
                    <button className="button" type="button" onClick={onClose}>Close</button>
                </div>
                <div className="stack">
                    <div className="profile-screen-top">
                        <AvatarSquare displayName={user.displayName} avatarUrl={user.avatarUrl} size="lg" />
                        <div className="profile-screen-copy">
                            <strong>{user.displayName}</strong>
                            <div className="muted">@{user.username}</div>
                            {user.statusText && <div className="muted">{user.statusText}</div>}
                        </div>
                    </div>
                    {user.bio && (
                        <div className="stack">
                            <span className="muted">Bio</span>
                            <div>{user.bio}</div>
                        </div>
                    )}
                    <button className="button button-primary" type="button" disabled={opening || user.id === currentUserId} onClick={onMessage}>
                        {opening ? "Opening..." : "Message"}
                    </button>
                    {error && <p className="error">{error.message}</p>}
                </div>
            </div>
        </div>
    );
}
