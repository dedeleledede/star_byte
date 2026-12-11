import type { SavedMessage } from "../api";
import { AvatarSquare } from "./Avatars";

export function SavedMessagesPanel({ messages, loading, error, onClose, onJump, onRemove }: {
    messages: SavedMessage[];
    loading: boolean;
    error: Error | null;
    onClose: () => void;
    onJump: (message: SavedMessage) => void;
    onRemove: (message: SavedMessage) => void;
}) {
    return <div className="overlay-backdrop" onClick={onClose}>
        <div className="overlay-panel room-overlay pinned-panel" role="dialog" aria-modal="true"
            aria-label="Saved messages" onClick={(event) => event.stopPropagation()}>
            <div className="room-overlay-header">
                <strong>Saved Messages ({messages.length})</strong>
                <button className="button" type="button" onClick={onClose}>Close</button>
            </div>
            {error && <p className="error">{error.message}</p>}
            {loading ? <div className="muted">Loading saved messages…</div> : messages.length === 0 ?
                <div className="muted">No saved messages yet. Open a message menu to save one privately.</div> :
                <div className="pinned-list">{messages.map((message) => <div key={message.id} className="pinned-card">
                    <div className="pinned-card-header">
                        <div className="pinned-card-author">
                            <AvatarSquare displayName={message.displayName} avatarUrl={message.avatarUrl} size="sm" />
                            <div><strong>{message.displayName}</strong> <span className="muted">@{message.username}</span>
                                <div className="muted pinned-card-meta">
                                    {message.roomName ? `${message.roomName} · ` : ""}{message.threadTitle} · {new Date(message.createdAt).toLocaleString()}
                                </div>
                            </div>
                        </div>
                        <div className="pinned-card-actions">
                            <button type="button" className="button" onClick={() => onJump(message)}>Jump</button>
                            <button type="button" className="button button-danger" onClick={() => onRemove(message)}>Remove</button>
                        </div>
                    </div>
                    <div className="pinned-card-body">{message.body}</div>
                </div>)}</div>}
        </div>
    </div>;
}
