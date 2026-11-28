import { useEffect, useState, type RefObject } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteMessage, updateMessage, type Message, type Thread } from "../api";

export function useMessageEditing(
    activeThread: Thread | null,
    messageRefs: RefObject<Record<string, HTMLElement | null>>,
    onDeleted: () => void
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
        mutationFn: async () => {
            if (!activeThread || !editingMessageId) throw new Error("Pick a message first");
            return updateMessage(activeThread.id, editingMessageId, { body: editingDraft.trim() });
        },
        onSuccess: async (data) => {
            if (!activeThread) return;
            cancelEditingMessage();
            queryClient.setQueryData<Message[]>(["messages", activeThread.id], (current) => {
                const list = current ?? [];
                return list.map((item) => item.id === data.message.id ? data.message : item);
            });
            await queryClient.invalidateQueries({ queryKey: ["messages", activeThread.id] });
        }
    });

    const deleteMessageMutation = useMutation({
        mutationFn: ({ threadId, messageId }: { threadId: string; messageId: string }) => deleteMessage(threadId, messageId),
        onSuccess: async (_, variables) => {
            if (!activeThread) return;
            if (editingMessageId === variables.messageId) cancelEditingMessage();
            onDeleted();
            await queryClient.invalidateQueries({ queryKey: ["messages", activeThread.id] });
        }
    });

    useEffect(() => {
        cancelEditingMessage();
    }, [activeThread?.id]);

    return {
        editingMessageId, editingDraft, setEditingDraft,
        startEditingMessage, cancelEditingMessage,
        updateMessageMutation, deleteMessageMutation
    };
}
