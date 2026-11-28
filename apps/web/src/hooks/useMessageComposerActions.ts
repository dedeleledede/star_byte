import { useEffect, useRef, useState, type RefObject, type SyntheticEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sendMessage, uploadImage, type Message, type Thread } from "../api";

type SetDraftForThread = (threadId: string, value: string | ((current: string) => string)) => void;

export function useMessageComposerActions(
    activeThread: Thread | null,
    draft: string,
    setDraftForThread: SetDraftForThread,
    resetMentions: () => void,
    composerRef: RefObject<HTMLInputElement | null>,
    onReplyStarted: () => void
) {
    const queryClient = useQueryClient();
    const [replyingToMessage, setReplyingToMessage] = useState<Message | null>(null);
    const [chatUploadProgress, setChatUploadProgress] = useState(0);
    const chatUploadTask = useRef<ReturnType<typeof uploadImage> | null>(null);

    const uploadChatImageMutation = useMutation({
        mutationFn: async ({ file }: { file: File; threadId: string }) => {
            setChatUploadProgress(0);
            const task = uploadImage(file, setChatUploadProgress);
            chatUploadTask.current = task;
            try {
                return await task;
            } finally {
                chatUploadTask.current = null;
            }
        },
        onSuccess: (data, variables) => {
            setDraftForThread(variables.threadId, (current) => current.trim() ? `${current.trim()} ${data.url}` : data.url);
            if (activeThread?.id === variables.threadId) requestAnimationFrame(() => composerRef.current?.focus());
        }
    });

    const sendMutation = useMutation({
        mutationFn: ({ threadId, body, replyToMessageId }: { threadId: string; body: string; replyToMessageId: string | null }) =>
            sendMessage(threadId, { body, replyToMessageId }),
        onSuccess: async (data, variables) => {
            setDraftForThread(variables.threadId, (current) => current.trim() === variables.body ? "" : current);
            if (activeThread?.id === variables.threadId) {
                resetMentions();
                if (replyingToMessage?.id === variables.replyToMessageId) setReplyingToMessage(null);
            }
            queryClient.setQueryData<Message[]>(["messages", variables.threadId], (current) => {
                const list = current ?? [];
                return list.some((message) => message.id === data.message.id) ? list : [...list, data.message];
            });
            await queryClient.invalidateQueries({ queryKey: ["messages", variables.threadId] });
        }
    });

    function handleSend(event: SyntheticEvent) {
        event.preventDefault();
        if (!activeThread || !draft.trim()) return;
        sendMutation.mutate({ threadId: activeThread.id, body: draft.trim(), replyToMessageId: replyingToMessage?.id ?? null });
    }

    function startReplyingToMessage(message: Message) {
        setReplyingToMessage(message);
        onReplyStarted();
        requestAnimationFrame(() => composerRef.current?.focus());
    }

    useEffect(() => {
        setReplyingToMessage(null);
    }, [activeThread?.id]);

    return {
        replyingToMessage, setReplyingToMessage,
        chatUploadProgress,
        cancelChatUpload: () => chatUploadTask.current?.abort(),
        uploadChatImageMutation, sendMutation,
        handleSend, startReplyingToMessage
    };
}
