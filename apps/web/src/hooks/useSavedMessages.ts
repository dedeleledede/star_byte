import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchSavedMessages, saveMessage, unsaveMessage, type SavedMessage } from "../api";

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
    const queryKey = ["saved-messages", userId];
    const saveMutation = useMutation({
        mutationFn: (message: SavedMessage) => saveMessage(message.threadId, message.id),
        onMutate: async (message) => {
            const needsRefresh = queryClient.getQueryData<SavedMessage[]>(queryKey) === undefined;
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData<SavedMessage[]>(queryKey, (current = []) =>
                current.some((item) => item.id === message.id) ? current : [message, ...current]);
            return { needsRefresh };
        },
        onSuccess: (_data, _message, context) => {
            if (context?.needsRefresh) void queryClient.invalidateQueries({ queryKey });
        },
        onError: (_error, message) => {
            queryClient.setQueryData<SavedMessage[]>(queryKey, (current = []) =>
                current.filter((item) => item.id !== message.id));
        }
    });
    const unsaveMutation = useMutation({
        mutationFn: (message: SavedMessage) => unsaveMessage(message.threadId, message.id),
        onMutate: async (message) => {
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData<SavedMessage[]>(queryKey, (current = []) =>
                current.filter((item) => item.id !== message.id));
        },
        onError: (_error, message) => {
            queryClient.setQueryData<SavedMessage[]>(queryKey, (current = []) =>
                current.some((item) => item.id === message.id) ? current :
                    [...current, message].sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
        }
    });

    function toggleSavedMessage(message: SavedMessage) {
        if (savedMessageIds.has(message.id)) unsaveMutation.mutate(message);
        else saveMutation.mutate(message);
    }

    return { savedMessagesQuery, savedMessageIds, saveMutation, unsaveMutation, toggleSavedMessage };
}
