import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { searchMessages, type MessageSearchFilters, type Room, type Thread } from "../api";

export function useMessageSearch() {
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchFilters, setSearchFilters] = useState<MessageSearchFilters>({});
    const [searchContext, setSearchContext] = useState<{ roomId?: string; threadId?: string; label: string } | null>(null);
    const [submittedSearch, setSubmittedSearch] = useState<MessageSearchFilters | null>(null);
    const [searchTarget, setSearchTarget] = useState<{ threadId: string; messageId: string } | null>(null);
    const [searchThread, setSearchThread] = useState<Thread | null>(null);

    const searchQuery = useInfiniteQuery({
        queryKey: ["message-search", submittedSearch],
        queryFn: ({ pageParam }) => searchMessages(submittedSearch!, pageParam),
        initialPageParam: 0,
        getNextPageParam: (lastPage, pages) => lastPage.hasMore ? pages.length * 50 : undefined,
        enabled: searchOpen && submittedSearch !== null
    });

    function openSearch(thread: Thread | null, room: Room | null) {
        if (!thread) return;
        const context = thread.kind === "whisper" || !thread.roomId
            ? { threadId: thread.id, label: thread.title }
            : { roomId: thread.roomId, label: room?.name ?? "Room" };
        setSearchContext(context);
        setSearchFilters({});
        setSubmittedSearch(null);
        setSearchOpen(true);
    }

    return {
        searchOpen, setSearchOpen,
        searchFilters, setSearchFilters,
        searchContext, submittedSearch, setSubmittedSearch,
        searchTarget, setSearchTarget,
        searchThread, setSearchThread,
        searchQuery, openSearch
    };
}
