import type { RefObject, MouseEvent as ReactMouseEvent } from "react";
import type { Message, User } from "../api";
import { AvatarSquare } from "./Avatars";
import { extractUrls, MessageAttachment, MessageEmbed, renderMessageBody, UPLOADED_IMAGE_RE } from "./MessageContent";
import { PlainTextRenderer } from "../PlainTextRenderer";

function isGroupedWithPrevious(current: { userId: string; createdAt: string }, previous?: { userId: string; createdAt: string }) {
    if (!previous || previous.userId !== current.userId) return false;
    return new Date(current.createdAt).getTime() - new Date(previous.createdAt).getTime() < 10 * 60 * 1000;
}

interface MessageTimelineProps {
    messages: Message[];
    messagesRef: RefObject<HTMLElement | null>;
    onScrollPosition: (element: HTMLElement) => void;
    onMessageElement: (messageId: string, element: HTMLElement | null) => void;
    searchTargetMessageId?: string;
    currentUser?: User;
    editingMessageId: string | null;
    editingDraft: string;
    onEditingDraftChange: (value: string) => void;
    isSavingEdit: boolean;
    onSaveEdit: () => void;
    onCancelEdit: () => void;
    onScrollToMessage: (messageId: string) => void;
    onContextMenu: (menu: { message: Message; x: number; y: number }) => void;
    onOpenMoreMenu: (menu: { message: Message; x: number; y: number; trigger: HTMLButtonElement }) => void;
    openMenuMessageId: string | null;
    onChatIdentityClick: (userId: string, username: string, shiftKey: boolean) => void;
    onAuthorMouseUp: (event: ReactMouseEvent<HTMLElement>, userId: string, username: string) => void;
    validMentionUsernames: ReadonlySet<string>;
    onJoinRoomPass: (roomPass: string) => void;
    plainText: boolean;
    lowResourceMode: boolean;
    pinnedMessageIds: ReadonlySet<string>;
    savedMessageIds: ReadonlySet<string>;
    reactionCounts: (messageId: string) => { emoji: string; count: number; hasMine: boolean }[];
    onToggleReaction: (messageId: string, emoji: string) => void;
    onOpenReactionPicker: (messageId: string, anchor: HTMLButtonElement) => void;
}

export function MessageTimeline({
    messages, messagesRef, onScrollPosition, onMessageElement, searchTargetMessageId,
    currentUser, editingMessageId, editingDraft, onEditingDraftChange, isSavingEdit,
    onSaveEdit, onCancelEdit, onScrollToMessage, onContextMenu,
    onOpenMoreMenu, openMenuMessageId,
    onChatIdentityClick, onAuthorMouseUp, validMentionUsernames, onJoinRoomPass,
    plainText, lowResourceMode, pinnedMessageIds, savedMessageIds,
    reactionCounts, onToggleReaction, onOpenReactionPicker
}: MessageTimelineProps) {
    const messagesById = new Map(messages.map((message) => [message.id, message]));

    return (
        <section className="messages" ref={messagesRef} onScroll={(event) => onScrollPosition(event.currentTarget)}>
            {messages.map((message, index) => {
                const grouped = !plainText && isGroupedWithPrevious(message, messages[index - 1]);
                const isEditing = editingMessageId === message.id;
                const repliedTo = message.replyToMessageId ? messagesById.get(message.replyToMessageId) : null;
                const isPinned = pinnedMessageIds.has(message.id) || Boolean(message.pinnedAt);
                const isSaved = savedMessageIds.has(message.id);
                const reactions = reactionCounts(message.id);

                const content = isEditing ? (
                    <div className="message-edit-inline">
                        <input
                            value={editingDraft}
                            onChange={(event) => onEditingDraftChange(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && editingDraft.trim() && !isSavingEdit) {
                                    event.preventDefault();
                                    onSaveEdit();
                                }
                                if (event.key === "Escape") {
                                    event.preventDefault();
                                    onCancelEdit();
                                }
                            }}
                            autoFocus
                        />
                        <div className="message-inline-actions message-inline-actions-visible">
                            <button type="button" className="button button-primary" onClick={onSaveEdit} disabled={isSavingEdit || !editingDraft.trim()}>
                                {isSavingEdit ? "Saving..." : "Save"}
                            </button>
                            <button type="button" className="button" onClick={onCancelEdit} disabled={isSavingEdit}>
                                Cancel
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        {message.replyToMessageId && (
                            <button
                                type="button"
                                className="message-reply-reference"
                                onClick={() => repliedTo && onScrollToMessage(repliedTo.id)}
                                disabled={!repliedTo}
                            >
                                {repliedTo
                                    ? `Replying to @${repliedTo.username}: ${repliedTo.body.slice(0, 80)}`
                                    : "Original message unavailable"}
                            </button>
                        )}
                        {isPinned && <span className="pinned-badge pinned-badge-inline">Pinned</span>}
                        {isSaved && <span className="pinned-badge pinned-badge-inline saved-badge">Saved</span>}
                        {plainText ? <PlainTextRenderer content={message.body} sender={message.displayName}
                            timestamp={new Date(message.createdAt).toLocaleTimeString()} /> :
                            <span>{renderMessageBody(message.body, currentUser?.username, onJoinRoomPass, validMentionUsernames)}</span>}
                        {!plainText && !lowResourceMode && extractUrls(message.body).map((url) => (
                            UPLOADED_IMAGE_RE.test(url)
                                ? <MessageAttachment key={url} url={url} />
                                : <MessageEmbed key={url} url={url} onJoinRoomPass={onJoinRoomPass} />
                        ))}
                    </>
                );

                const actions = isEditing ? (
                    <div className="message-actions-placeholder" />
                ) : (
                    <div className="message-actions">
                        <button type="button" className="message-inline-action"
                            onClick={(event) => onOpenReactionPicker(message.id, event.currentTarget)}>React</button>
                        <button type="button" className="message-inline-action message-more-action"
                            aria-label="More message options" aria-haspopup="menu"
                            aria-expanded={openMenuMessageId === message.id}
                            onClick={(event) => {
                                event.stopPropagation();
                                const rect = event.currentTarget.getBoundingClientRect();
                                onOpenMoreMenu({ message, x: rect.left, y: rect.bottom + 4, trigger: event.currentTarget });
                            }}>···</button>
                    </div>
                );

                const messageText = (
                    <div className={grouped ? "message-text message-text-grouped" : "message-text"}>
                        <span className="message-prefix">&gt;</span>
                        <div className="stack message-content">{content}</div>
                        {!isEditing && reactions.length > 0 && <div className="message-reactions"><div className="reaction-bar">
                            {reactions.map(({ emoji, count, hasMine }) =>
                                <button key={emoji} type="button" className={`reaction-button ${hasMine ? "reaction-button-active" : ""}`}
                                    onClick={() => onToggleReaction(message.id, emoji)}
                                    aria-label={`${emoji}: ${count} reaction${count === 1 ? "" : "s"}`}
                                    aria-pressed={hasMine}>
                                    <span className="reaction-emoji">{emoji}</span><span className="reaction-count">{count}</span>
                                </button>)}
                            <button type="button" className="reaction-add-button" aria-label="Add reaction"
                                onClick={(event) => onOpenReactionPicker(message.id, event.currentTarget)}>+</button>
                        </div></div>}
                        {actions}
                    </div>
                );

                return (
                    <article
                        key={message.id}
                        ref={(element) => onMessageElement(message.id, element)}
                        className={[
                            "message-line",
                            grouped ? "message-line-grouped" : "",
                            isPinned ? "message-line-pinned" : "",
                            searchTargetMessageId === message.id ? "message-line-search-target" : ""
                        ].filter(Boolean).join(" ")}
                        onContextMenu={(event) => {
                            event.preventDefault();
                            onContextMenu({ message, x: event.clientX, y: event.clientY });
                        }}
                    >
                        {plainText || grouped ? messageText : (
                            <div className="message-main">
                                <button
                                    type="button"
                                    className="avatar-button"
                                    onClick={(event) => onChatIdentityClick(message.userId, message.username, event.shiftKey)}
                                >
                                    <AvatarSquare displayName={message.displayName} avatarUrl={message.avatarUrl} size="sm" />
                                </button>
                                <div className="message-body-block">
                                    <div className="message-meta">
                                        <span
                                            className="message-author-text"
                                            onMouseUp={(event) => onAuthorMouseUp(event, message.userId, message.username)}
                                        >
                                            <strong>{message.displayName}</strong>
                                            <span className="muted">@{message.username}</span>
                                        </span>
                                        <span className="muted">{new Date(message.createdAt).toLocaleTimeString()}</span>
                                    </div>
                                    {messageText}
                                </div>
                            </div>
                        )}
                    </article>
                );
            })}
        </section>
    );
}
