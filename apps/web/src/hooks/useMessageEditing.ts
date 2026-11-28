import { useEffect, useState, type RefObject } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteMessage, updateMessage, type Message, type Thread } from "../api";

export function useMessageEditing(
    activeThread: Thread | null,
    messageRefs: RefObject<Record<string, HTMLElement | null>>,
    onDeleted: (messageId: string) => void
) {
    const queryClient = useQueryClient();
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [editingDraft, setEditingDraft] = useState("");

    function cancelEditingMessage() {
        setEditingMessageId(null);
        setEditingDraft("");
    }

    function startEditingMessage(message: Message) {
        setEditingMessageId(message.id);
        setEditingDraft(message.body);
        requestAnimationFrame(() => {
            messageRefs.current[message.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
    }

    const updateMessageMutation = useMutation({
        mutationFn: ({ threadId, messageId, body }: { threadId: string; messageId: string; body: string }) =>
            updateMessage(threadId, messageId, { body }),
        onSuccess: async (data, variables) => {
            if (activeThread?.id === variables.threadId && editingMessageId === variables.messageId) {
                cancelEditingMessage();
            }
            queryClient.setQueryData<Message[]>(["messages", variables.threadId], (current) => {
                const list = current ?? [];
                return list.map((item) => item.id === data.message.id ? data.message : item);
            });
            await queryClient.invalidateQueries({ queryKey: ["messages", variables.threadId] });
        }
    });

    function saveEdit() {
        if (!activeThread || !editingMessageId) return;
        updateMessageMutation.mutate({
            threadId: activeThread.id,
            messageId: editingMessageId,
            body: editingDraft.trim()
        });
    }

    const deleteMessageMutation = useMutation({
        mutationFn: ({ threadId, messageId }: { threadId: string; messageId: string }) => deleteMessage(threadId, messageId),
        onSuccess: async (_, variables) => {
            if (activeThread?.id === variables.threadId && editingMessageId === variables.messageId) {
                cancelEditingMessage();
            }
            onDeleted(variables.messageId);
            await queryClient.invalidateQueries({ queryKey: ["messages", variables.threadId] });
        }
    });

    useEffect(() => {
        cancelEditingMessage();
    }, [activeThread?.id]);

    return {
        editingMessageId, editingDraft, setEditingDraft,
        startEditingMessage, cancelEditingMessage, saveEdit,
        updateMessageMutation, deleteMessageMutation
    };
}
