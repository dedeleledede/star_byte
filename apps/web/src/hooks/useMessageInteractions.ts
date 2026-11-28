import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    addReaction, fetchPinnedMessages, fetchReactionsForMessages,
    pinMessage, removeReaction, unpinMessage,
    type Message, type PinnedMessage, type Reaction, type Room, type Thread
} from "../api";

export function useMessageInteractions(
    thread: Thread | null,
    room: Room | null,
    userId: string | undefined,
    messages: Message[]
) {
    const queryClient = useQueryClient();
    const threadId = thread?.id;
    const pinnedMessagesQuery = useQuery({
        queryKey: ["pinned-messages", threadId],
        queryFn: () => fetchPinnedMessages(threadId!).then((data) => data.pins),
        enabled: Boolean(threadId),
        refetchInterval: 5000,
        refetchOnWindowFocus: true
    });
    const pinnedMessageIds = useMemo(
        () => new Set((pinnedMessagesQuery.data ?? []).map((pin) => pin.messageId)),
        [pinnedMessagesQuery.data]
    );
    const messageIds = useMemo(() => messages.map((message) => message.id), [messages]);
    const reactionsBatchQuery = useQuery({
        queryKey: ["reactions-batch", threadId, messageIds],
        queryFn: () => fetchReactionsForMessages(threadId!, messageIds).then((data) => data.reactions),
        enabled: Boolean(threadId && messageIds.length),
        refetchInterval: 2000,
        refetchOnWindowFocus: true
    });
    const reactionsByMessageId = useMemo(() => {
        const map = new Map<string, Reaction[]>();
        for (const reaction of reactionsBatchQuery.data ?? []) {
            const current = map.get(reaction.messageId) ?? [];
            current.push(reaction);
            map.set(reaction.messageId, current);
        }
        return map;
    }, [reactionsBatchQuery.data]);

    const addReactionMutation = useMutation({
        mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) => addReaction(threadId!, messageId, emoji),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reactions-batch", threadId] })
    });
    const removeReactionMutation = useMutation({
        mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) => removeReaction(threadId!, messageId, emoji),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reactions-batch", threadId] })
    });
    const pinMessageMutation = useMutation({
        mutationFn: (messageId: string) => pinMessage(threadId!, messageId),
        onSuccess: (data, messageId) => {
            queryClient.setQueryData<Message[]>(["messages", threadId], (current) =>
                current?.map((item) => item.id === messageId
                    ? { ...item, pinnedAt: data.pin.pinnedAt, pinnedByUserId: data.pin.pinnedByUserId }
                    : item));
            queryClient.setQueryData<PinnedMessage[]>(["pinned-messages", threadId], (current = []) =>
                current.some((item) => item.messageId === messageId) ? current : [data.pin, ...current]);
            void queryClient.invalidateQueries({ queryKey: ["pinned-messages", threadId] });
        }
    });
    const unpinMessageMutation = useMutation({
        mutationFn: (messageId: string) => unpinMessage(threadId!, messageId),
        onSuccess: (_data, messageId) => {
            queryClient.setQueryData<Message[]>(["messages", threadId], (current) =>
                current?.map((item) => item.id === messageId
                    ? { ...item, pinnedAt: null, pinnedByUserId: null } : item));
            queryClient.setQueryData<PinnedMessage[]>(["pinned-messages", threadId], (current = []) =>
                current.filter((item) => item.messageId !== messageId));
            void queryClient.invalidateQueries({ queryKey: ["pinned-messages", threadId] });
        }
    });

    const canPin = Boolean(userId && thread && (thread.kind === "whisper" ||
        (room?.id === thread.roomId && room.hostUserId === userId) || thread.createdBy === userId));
    function togglePin(messageId: string) {
        if (!threadId || !canPin) return;
        if (pinnedMessageIds.has(messageId) || messages.some((m) => m.id === messageId && m.pinnedAt)) {
            unpinMessageMutation.mutate(messageId);
        } else {
            pinMessageMutation.mutate(messageId);
        }
    }
    function toggleReaction(messageId: string, emoji: string) {
        if (!threadId || !userId) return;
        const mine = (reactionsByMessageId.get(messageId) ?? []).some((reaction) =>
            reaction.userId === userId && reaction.emoji === emoji);
        if (mine) removeReactionMutation.mutate({ messageId, emoji });
        else addReactionMutation.mutate({ messageId, emoji });
    }
    function reactionCounts(messageId: string) {
        const counts = new Map<string, { emoji: string; count: number; hasMine: boolean }>();
        for (const reaction of reactionsByMessageId.get(messageId) ?? []) {
            const entry = counts.get(reaction.emoji) ?? { emoji: reaction.emoji, count: 0, hasMine: false };
            entry.count++;
            entry.hasMine ||= reaction.userId === userId;
            counts.set(reaction.emoji, entry);
        }
        return [...counts.values()].sort((a, b) => b.count - a.count);
    }
    return {
        pinnedMessagesQuery, pinnedMessageIds, canPin, togglePin,
        pinMessageMutation, unpinMessageMutation, toggleReaction, reactionCounts
    };
}
