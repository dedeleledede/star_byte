import type { PinnedMessage } from "../api";
import { AvatarSquare } from "./Avatars";
import { renderMessageBody } from "./MessageContent";

export function PinnedMessagesPanel({ pins, loading, error, canPin, onClose, onJump, onUnpin, canJump, currentUsername, onJoinRoomPass, validMentionUsernames }: {
    pins: PinnedMessage[];
    loading: boolean;
    error: Error | null;
    canPin: boolean;
    onClose: () => void;
    onJump: (messageId: string) => void;
    onUnpin: (messageId: string) => void;
    canJump: (messageId: string) => boolean;
    currentUsername?: string;
    onJoinRoomPass: (roomPass: string) => void;
    validMentionUsernames: ReadonlySet<string>;
}) {
    return <div className="overlay-backdrop" onClick={onClose}>
        <div className="overlay-panel room-overlay pinned-panel" onClick={(event) => event.stopPropagation()}>
            <div className="room-overlay-header">
                <strong>Pinned Messages ({pins.length})</strong>
                <button className="button" type="button" onClick={onClose}>Close</button>
            </div>
            {error && <p className="error">{error.message}</p>}
            {loading ? <div className="muted">Loading pinned messages…</div> : pins.length === 0 ?
                <div className="muted">No pinned messages in this thread yet.{canPin ? " Hover or right-click a message to pin it." : ""}</div> :
                <div className="pinned-list">{pins.map((pin) => <div key={pin.pinId} className="pinned-card">
                    <div className="pinned-card-header">
                        <div className="pinned-card-author">
                            <AvatarSquare displayName={pin.displayName} avatarUrl={pin.avatarUrl} size="sm" />
                            <div><strong>{pin.displayName}</strong> <span className="muted">@{pin.username}</span>
                                <div className="muted pinned-card-meta">{new Date(pin.createdAt).toLocaleString()} · Pinned by @{pin.pinnedByUsername}</div>
                            </div>
                        </div>
                        <div className="pinned-card-actions">
                            <button type="button" className="button" disabled={!canJump(pin.messageId)}
                                onClick={() => onJump(pin.messageId)}>Jump</button>
                            {canPin && <button type="button" className="button button-danger" onClick={() => onUnpin(pin.messageId)}>Unpin</button>}
                        </div>
                    </div>
                    <div className="pinned-card-body">{renderMessageBody(pin.body, currentUsername, onJoinRoomPass, validMentionUsernames)}</div>
                </div>)}</div>}
        </div>
    </div>;
}
