import { useLayoutEffect, useRef } from "react";
import type { Message } from "../api";

export interface RoomMenuState {
    type: "room" | "thread";
    id: string;
    x: number;
    y: number;
}

interface RoomContextMenuProps {
    menu: RoomMenuState;
    onRoomInfo: () => void;
    onEditRoom: () => void;
    canEditRoom: boolean;
    onRoomPass: () => void;
    onRoomIcon: () => void;
    onDeleteRoom: () => void;
    onDeleteThread: () => void;
}

export function RoomContextMenu({ menu, onRoomInfo, onEditRoom, canEditRoom, onRoomPass, onRoomIcon, onDeleteRoom, onDeleteThread }: RoomContextMenuProps) {
    return (
        <div className="context-menu" style={{ left: menu.x, top: menu.y }}>
            {menu.type === "room" ? (
                <>
                    <button type="button" className="context-menu-item" onClick={onRoomInfo}>Room Info</button>
                    {canEditRoom && <button type="button" className="context-menu-item" onClick={onEditRoom}>Edit Onboarding</button>}
                    {canEditRoom && <button type="button" className="context-menu-item" onClick={onRoomPass}>Room Pass</button>}
                    {canEditRoom && <button type="button" className="context-menu-item" onClick={onRoomIcon}>Change Room Icon</button>}
                    {canEditRoom && <button type="button" className="context-menu-item context-menu-item-danger" onClick={onDeleteRoom}>Delete Room</button>}
                </>
            ) : (
                <button type="button" className="context-menu-item context-menu-item-danger" onClick={onDeleteThread}>Delete Thread</button>
            )}
        </div>
    );
}

export interface MessageMenuState {
    message: Message;
    x: number;
    y: number;
    trigger?: HTMLButtonElement;
}

interface MessageContextMenuProps {
    menu: MessageMenuState;
    currentUserId?: string;
    onReply: () => void;
    onEdit: () => void;
    onDelete: () => void;
    canPin: boolean;
    isPinned: boolean;
    onTogglePin: () => void;
    isSaved: boolean;
    onToggleSave: () => void;
    onClose: () => void;
}

export function MessageContextMenu({ menu, currentUserId, onReply, onEdit, onDelete, canPin, isPinned, onTogglePin, isSaved, onToggleSave, onClose }: MessageContextMenuProps) {
    const menuRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const element = menuRef.current;
        if (!element) return;
        element.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - element.offsetWidth - 8))}px`;
        element.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - element.offsetHeight - 8))}px`;
    }, [menu]);

    return (
        <div ref={menuRef} className="context-menu" role="menu" aria-label="Message options"
            style={{ left: menu.x, top: menu.y }}
            onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Escape") {
                    onClose();
                    menu.trigger?.focus();
                    return;
                }
                if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
                const index = items.indexOf(document.activeElement as HTMLButtonElement);
                const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
                    : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
                items[nextIndex]?.focus();
            }}>
            <button type="button" role="menuitem" className="context-menu-item" onClick={onReply} autoFocus>Reply</button>
            <button type="button" role="menuitem" className="context-menu-item" onClick={onToggleSave}>
                {isSaved ? "Remove from Saved" : "Save Message"}
            </button>
            {canPin && <button type="button" role="menuitem" className="context-menu-item" onClick={onTogglePin}>
                {isPinned ? "Unpin Message" : "Pin Message"}
            </button>}
            {menu.message.userId === currentUserId && (
                <>
                    <button type="button" role="menuitem" className="context-menu-item" onClick={onEdit}>Edit Message</button>
                    <button type="button" role="menuitem" className="context-menu-item context-menu-item-danger" onClick={onDelete}>Delete Message</button>
                </>
            )}
        </div>
    );
}
