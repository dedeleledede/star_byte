import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchSavedMessages, saveMessage, unsaveMessage } from "../api";

interface SavedTarget {
    threadId: string;
    messageId: string;
}

export function useSavedMessages(userId: string | undefined) {
    const queryClient = useQueryClient();
    const savedMessagesQuery = useQuery({
        queryKey: ["saved-messages", userId],
        queryFn: () => fetchSavedMessages().then((data) => data.messages),
        enabled: Boolean(userId),
        refetchOnWindowFocus: true
    });
    const savedMessageIds = useMemo(
        () => new Set((savedMessagesQuery.data ?? []).map((message) => message.id)),
        [savedMessagesQuery.data]
    );
    const saveMutation = useMutation({
        mutationFn: ({ threadId, messageId }: SavedTarget) => saveMessage(threadId, messageId),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["saved-messages", userId] })
    });
    const unsaveMutation = useMutation({
        mutationFn: ({ threadId, messageId }: SavedTarget) => unsaveMessage(threadId, messageId),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["saved-messages", userId] })
    });

    function toggleSavedMessage(target: SavedTarget) {
        if (savedMessageIds.has(target.messageId)) unsaveMutation.mutate(target);
        else saveMutation.mutate(target);
    }

    return { savedMessagesQuery, savedMessageIds, saveMutation, unsaveMutation, toggleSavedMessage };
}
