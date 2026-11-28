import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchThreads, type Room, type Thread } from "../api";

interface SelectionInput {
    rooms: Room[];
    whispers: Thread[];
    searchThread: Thread | null;
    searchTarget: { threadId: string; messageId: string } | null;
}

export function useConversationSelection({ rooms, whispers, searchThread, searchTarget }: SelectionInput) {
    const [sidebarMode, setSidebarMode] = useState<"threads" | "whispers">("threads");
    const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
    const [selectedThreadByRoom, setSelectedThreadByRoom] = useState<Record<string, string>>({});
    const [activeWhisperId, setActiveWhisperId] = useState<string | null>(null);

    const activeRoom = useMemo(
        () => rooms.find((room) => room.id === activeRoomId) ?? rooms[0] ?? null,
        [activeRoomId, rooms]
    );

    const threadsQuery = useQuery({
        queryKey: ["threads", activeRoomId],
        queryFn: () => fetchThreads(activeRoomId!).then((data) => data.threads),
        enabled: Boolean(activeRoomId),
        refetchInterval: 2000,
        refetchOnWindowFocus: true
    });
    const roomThreads = threadsQuery.data ?? [];
    const activeRoomThreadId = activeRoom?.id ? selectedThreadByRoom[activeRoom.id] ?? null : null;

    const activeThread = useMemo(() => {
        if (searchThread && searchTarget?.threadId === searchThread.id) return searchThread;
        if (sidebarMode === "threads") {
            return roomThreads.find((thread) => thread.id === activeRoomThreadId) ?? roomThreads[0] ?? null;
        }
        return whispers.find((thread) => thread.id === activeWhisperId) ?? whispers[0] ?? null;
    }, [sidebarMode, roomThreads, whispers, activeRoomThreadId, activeWhisperId, searchThread, searchTarget]);

    useEffect(() => {
        if (!activeRoomId && rooms.length > 0) setActiveRoomId(rooms[0].id);
    }, [rooms, activeRoomId]);

    useEffect(() => {
        if (sidebarMode !== "threads" || !activeRoom?.id || roomThreads.length === 0) return;
        const current = selectedThreadByRoom[activeRoom.id];
        if (current && roomThreads.some((thread) => thread.id === current)) return;
        setSelectedThreadByRoom((previous) => ({ ...previous, [activeRoom.id]: roomThreads[0].id }));
    }, [sidebarMode, activeRoom?.id, roomThreads, selectedThreadByRoom]);

    useEffect(() => {
        if (sidebarMode !== "whispers" || whispers.length === 0) return;
        if (activeWhisperId && whispers.some((thread) => thread.id === activeWhisperId)) return;
        setActiveWhisperId(whispers[0].id);
    }, [sidebarMode, whispers, activeWhisperId]);

    return {
        sidebarMode, setSidebarMode,
        activeRoomId, setActiveRoomId,
        setSelectedThreadByRoom, setActiveWhisperId,
        activeRoom, threadsQuery, roomThreads, activeThread
    };
}
