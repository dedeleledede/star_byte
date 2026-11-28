import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
    createRoom, joinRoom, deleteRoom, generateRoomPass, deleteRoomPass, updateRoom,
    type Room
} from "../api";

interface RoomManagementInput {
    rooms: Room[];
    onRoomOpened: (roomId: string) => void;
    onRoomDeleted: () => void;
}

export function useRoomManagement({ rooms, onRoomOpened, onRoomDeleted }: RoomManagementInput) {
    const queryClient = useQueryClient();
    const [roomName, setRoomName] = useState("");
    const [joinRoomPass, setJoinRoomPass] = useState("");
    const [roomOverlayOpen, setRoomOverlayOpen] = useState(false);
    const [roomPassPanelRoomId, setRoomPassPanelRoomId] = useState<string | null>(null);
    const [copiedRoomPass, setCopiedRoomPass] = useState(false);
    const [roomIconPanelRoomId, setRoomIconPanelRoomId] = useState<string | null>(null);
    const [roomIconDraft, setRoomIconDraft] = useState("");

    const roomPassPanelRoom = useMemo(
        () => rooms.find((room) => room.id === roomPassPanelRoomId) ?? null,
        [rooms, roomPassPanelRoomId]
    );

    const createRoomMutation = useMutation({
        mutationFn: () => createRoom({ name: roomName }),
        onSuccess: async (data) => {
            await queryClient.invalidateQueries({ queryKey: ["rooms"] });
            onRoomOpened(data.room.id);
            setRoomName("");
            setRoomOverlayOpen(false);
        }
    });

    const joinRoomMutation = useMutation({
        mutationFn: (input: { roomPass: string }) => joinRoom(input),
        onSuccess: async (data) => {
            await queryClient.invalidateQueries({ queryKey: ["rooms"] });
            onRoomOpened(data.room.id);
            setRoomOverlayOpen(false);
            setJoinRoomPass("");
        }
    });

    const generateRoomPassMutation = useMutation({
        mutationFn: (roomId: string) => generateRoomPass(roomId)
    });
    const deleteRoomPassMutation = useMutation({
        mutationFn: (roomId: string) => deleteRoomPass(roomId)
    });
    const deleteRoomMutation = useMutation({
        mutationFn: (roomId: string) => deleteRoom(roomId),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ["rooms"] });
            onRoomDeleted();
        }
    });
    const updateRoomIconMutation = useMutation({
        mutationFn: ({ roomId, iconUrl }: { roomId: string; iconUrl: string | null }) => updateRoom(roomId, { iconUrl }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ["rooms"] });
        }
    });

    return {
        roomName, setRoomName, joinRoomPass, setJoinRoomPass,
        roomOverlayOpen, setRoomOverlayOpen,
        roomPassPanelRoomId, setRoomPassPanelRoomId, roomPassPanelRoom,
        copiedRoomPass, setCopiedRoomPass,
        roomIconPanelRoomId, setRoomIconPanelRoomId,
        roomIconDraft, setRoomIconDraft,
        createRoomMutation, joinRoomMutation, generateRoomPassMutation,
        deleteRoomPassMutation, deleteRoomMutation, updateRoomIconMutation
    };
}
