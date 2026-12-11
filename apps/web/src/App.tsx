import {
    SyntheticEvent,
    useMemo,
    useState,
    useEffect,
    useRef,
    type MouseEvent as ReactMouseEvent
} from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
    fetchMe,
    fetchUsers,
    fetchMessages,
    fetchWhispers,
    fetchThreadMembers,
    fetchMentionNotifications,

    markMentionNotificationsRead,
    setToken,
    getToken,
    logoutCurrentSession,

    createWhisper,
    createTextThread,
    completeRoomOnboarding,
    updateRoom,

    type Message,
    type SearchMessage,
    type Thread,
    type RoomUser, type RoomOnboardingInput, fetchRooms, fetchRoomUsers, deleteThread,
    User
} from "./api";
import { useSocket } from "./hooks/useSocket";
import { useThreadDrafts } from "./hooks/useThreadDrafts";
import { useProfileEditor } from "./hooks/useProfileEditor";
import { useMentions } from "./hooks/useMentions";
import { useConversationSelection } from "./hooks/useConversationSelection";
import { useRoomManagement } from "./hooks/useRoomManagement";
import { useMessageSearch } from "./hooks/useMessageSearch";
import { useMessageEditing } from "./hooks/useMessageEditing";
import { useMessageComposerActions } from "./hooks/useMessageComposerActions";
import { useMessageInteractions } from "./hooks/useMessageInteractions";
import { useSavedMessages } from "./hooks/useSavedMessages";
import { PwaPrompt } from "./components/PwaPrompt";
import { ProfileScreen } from "./components/ProfileScreen";
import { ConversationSidebar } from "./components/ConversationSidebar";
import { AuthScreen } from "./components/AuthScreen";
import { SearchOverlay } from "./components/SearchOverlay";
import { RoomUsersPanel } from "./components/RoomUsersPanel";
import { MessageContextMenu, RoomContextMenu, type MessageMenuState } from "./components/ContextMenus";
import { DesktopFrame } from "./components/DesktopFrame";
import { MessageTimeline } from "./components/MessageTimeline";
import { LowResourceContext } from "./components/Avatars";
import { MessageComposer } from "./components/MessageComposer";
import { EmojiPicker } from "./components/EmojiPicker";
import { PinnedMessagesPanel } from "./components/PinnedMessagesPanel";
import { SavedMessagesPanel } from "./components/SavedMessagesPanel";
import { SessionsScreen } from "./components/SessionsScreen";
import { RoomIconPanel, RoomJoinPanel, RoomOnboardingEditor, RoomOnboardingPanel, RoomPassPanel, UserProfilePanel } from "./components/RoomPanels";

const IS_TAURI = "__TAURI_INTERNALS__" in window;
function ThreadShell({ onLogout, theme, onThemeChange }: { onLogout: () => void; theme: string; onThemeChange: (theme: string) => void; }) {
    const queryClient = useQueryClient();

    const [accountMenuOpen, setAccountMenuOpen] = useState(false);
    const [screen, setScreen] = useState<"thread" | "profile" | "sessions">("thread");
    const [lowResourceMode, setLowResourceMode] = useState(() => localStorage.getItem("starbyte.lowResourceMode") === "true");
    const [plainText, setPlainText] = useState(() => localStorage.getItem("starbyte.plainText") === "true");
    const [pinnedPanelOpen, setPinnedPanelOpen] = useState(false);
    const [savedPanelOpen, setSavedPanelOpen] = useState(false);
    const [roomInfoRoomId, setRoomInfoRoomId] = useState<string | null>(null);
    const [editingOnboardingRoomId, setEditingOnboardingRoomId] = useState<string | null>(null);
    const [pendingOnboardingRoomId, setPendingOnboardingRoomId] = useState<string | null>(null);
    const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
    const [reactionPicker, setReactionPicker] = useState<{ messageId: string; anchor: HTMLButtonElement } | null>(null);

    const [selectedUserProfile, setSelectedUserProfile] = useState<RoomUser | null>(null);

    const {
        searchOpen, setSearchOpen,
        searchFilters, setSearchFilters,
        searchContext, submittedSearch, setSubmittedSearch,
        searchTarget, setSearchTarget, searchThread, setSearchThread,
        searchQuery, openSearch: openMessageSearch
    } = useMessageSearch();
    const [roomContextMenu, setRoomContextMenu] = useState<null | { type: "room" | "thread"; id: string; x: number; y: number; }>(null);
    const [messageContextMenu, setMessageContextMenu] = useState<MessageMenuState | null>(null);

    const [newThreadTitle, setNewThreadTitle] = useState("");
    const [roomTooltip, setRoomTooltip] = useState<null | { text: string; x: number; y: number; }>(null);


    const composerRef = useRef<HTMLInputElement | null>(null);
    const emojiButtonRef = useRef<HTMLButtonElement | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const messagesRef = useRef<HTMLElement | null>(null);
    const messageRefs = useRef<Record<string, HTMLElement | null>>({});
    const scrolledSearchTargetRef = useRef<typeof searchTarget>(null);
    const stickToBottomRef = useRef(true);

    const meQuery = useQuery({queryKey: ["me"], queryFn: fetchMe});
    const { savedMessagesQuery, savedMessageIds, saveMutation, unsaveMutation, toggleSavedMessage } =
        useSavedMessages(meQuery.data?.user.id);
    const {
        profileDisplayName, setProfileDisplayName,
        profileAvatarUrl, setProfileAvatarUrl,
        profileBio, setProfileBio,
        profileStatusText, setProfileStatusText,
        isBioPublic, setIsBioPublic,
        isStatusPublic, setIsStatusPublic,
        isAvatarPublic, setIsAvatarPublic,
        avatarUploadProgress, cancelAvatarUpload,
        updateProfileMutation, uploadProfileImageMutation
    } = useProfileEditor(meQuery.data?.user, () => setScreen("thread"));

    const roomsQuery = useQuery({queryKey: ["rooms"], queryFn: () => fetchRooms().then((data) => data.rooms)});

    const whispersQuery = useQuery({
        queryKey: ["whispers"],
        queryFn: () => fetchWhispers().then((data) => data.threads),
        enabled: Boolean(meQuery.data?.user)
    });

    const usersQuery = useQuery({
        queryKey: ["users"],
        queryFn: () => fetchUsers().then((data) => data.users),
        enabled: Boolean(meQuery.data?.user)
    });

    const rooms = roomsQuery.data ?? [];
    const roomInfoRoom = rooms.find((room) => room.id === roomInfoRoomId);
    const editingOnboardingRoom = rooms.find((room) => room.id === editingOnboardingRoomId);
    const pendingOnboardingRoom = rooms.find((room) => room.id === pendingOnboardingRoomId);

    const whispers = whispersQuery.data ?? [];
    const {
        sidebarMode, setSidebarMode,
        activeRoomId, setActiveRoomId,
        setSelectedThreadByRoom, setActiveWhisperId,
        activeRoom, threadsQuery, roomThreads, activeThread
    } = useConversationSelection({ rooms, whispers, searchThread, searchTarget });
    const {
        roomName, setRoomName, joinRoomPass, setJoinRoomPass,
        roomOverlayOpen, setRoomOverlayOpen,
        setRoomPassPanelRoomId, roomPassPanelRoom,
        copiedRoomPass, setCopiedRoomPass,
        roomIconPanelRoomId, setRoomIconPanelRoomId,
        roomIconDraft, setRoomIconDraft,
        createRoomMutation, joinRoomMutation, generateRoomPassMutation,
        deleteRoomPassMutation, deleteRoomMutation, updateRoomIconMutation
    } = useRoomManagement({
        rooms,
        onRoomOpened: openRoom,
        onRoomDeleted: () => setActiveRoomId(null)
    });

    const roomUsersQuery = useQuery({
        queryKey: ["room-users", activeRoom?.id],
        queryFn: () => fetchRoomUsers(activeRoom!.id).then((data) => data.users),
        enabled: Boolean(activeRoom?.id)
    });

    const threadMembersQuery = useQuery({
        queryKey: ["thread-members", activeThread?.id],
        queryFn: () => fetchThreadMembers(activeThread!.id).then((data) => data.members),
        enabled: Boolean(activeThread?.id)
    });

    const focusedMessageId = searchTarget && activeThread?.id === searchTarget.threadId
        ? searchTarget.messageId
        : null;

    const messagesQuery = useQuery({
        queryKey: ["messages", activeThread?.id, focusedMessageId],
        queryFn: () => fetchMessages(activeThread!.id, focusedMessageId ?? undefined).then((data) => data.messages),
        enabled: Boolean(activeThread?.id),
        refetchInterval: 2000,
        refetchOnWindowFocus: true
    });
    const {
        pinnedMessagesQuery, pinnedMessageIds, canPin, togglePin,
        pinMessageMutation, unpinMessageMutation, toggleReaction, reactionCounts
    } = useMessageInteractions(activeThread, activeRoom, meQuery.data?.user.id, messagesQuery.data ?? []);

    const mentionNotificationsQuery = useQuery({
        queryKey: ["mention-notifications"],
        queryFn: () => fetchMentionNotifications().then((data) => data.notifications),
        enabled: Boolean(meQuery.data?.user),
        refetchInterval: 5000
    });

    const unreadMentionCount = (mentionNotificationsQuery.data ?? []).filter((item) => !item.readAt).length;

    const usersById = useMemo(() => {
        const entries = (usersQuery.data ?? []).map((user) => [user.id, user] as const);
        return new Map(entries);
    }, [usersQuery.data]);


    useSocket(Boolean(meQuery.data?.user));
    const userId = meQuery.data?.user.id;
    const threadId = activeThread?.id;
    const { draft, setDraft, setDraftForThread } = useThreadDrafts(userId, threadId);
    const {
        mentionOpen, mentionSuggestions,
        selectedMentionIndex, setSelectedMentionIndex,
        updateMentionState, insertMention, insertMentionAtCursor, resetMentions
    } = useMentions(draft, setDraft, composerRef, threadMembersQuery.data ?? [], threadId);
    const {
        editingMessageId, editingDraft, setEditingDraft,
        startEditingMessage, cancelEditingMessage, saveEdit,
        updateMessageMutation, deleteMessageMutation
    } = useMessageEditing(activeThread, messageRefs, (messageId) => {
        setMessageContextMenu((current) => current?.message.id === messageId ? null : current);
    });
    const {
        replyingToMessage, setReplyingToMessage,
        chatUploadProgress, cancelChatUpload,
        uploadChatImageMutation, sendMutation,
        handleSend, startReplyingToMessage
    } = useMessageComposerActions(
        activeThread, draft, setDraftForThread, resetMentions, composerRef,
        () => setMessageContextMenu(null)
    );

    function isNearBottom(element: HTMLElement) {
        return element.scrollHeight - element.scrollTop - element.clientHeight < 48;
    }

    // mutations

    const createWhisperMutation = useMutation({
        mutationFn: async (targetUserId: string) => createWhisper({ targetUserId }),
        onSuccess: async (data) => {
            await queryClient.invalidateQueries({ queryKey: ["whispers"] });
            openWhisper(data.thread.id);
            setSelectedUserProfile(null);
        }
    });

    const createThreadMutation = useMutation({
        mutationFn: async (title: string) => {
            if (!activeRoomId) throw new Error("Escolha uma Room antes de criar uma Thread.");
            return createTextThread({ title, roomId: activeRoomId });
        },
        onSuccess: async (data) => {
            await queryClient.invalidateQueries({ queryKey: ["threads", activeRoomId] });
            if (activeRoomId) {
                openRoomThread(activeRoomId, data.thread.id);
            }
        }
    });

    const updateOnboardingMutation = useMutation({
        mutationFn: ({ roomId, input }: { roomId: string; input: RoomOnboardingInput }) => updateRoom(roomId, input),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ["rooms"] });
            setEditingOnboardingRoomId(null);
        }
    });

    const completeOnboardingMutation = useMutation({
        mutationFn: (roomId: string) => completeRoomOnboarding(roomId),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ["rooms"] });
            setPendingOnboardingRoomId(null);
        }
    });

    const deleteThreadMutation = useMutation({
        mutationFn: async (threadId: string) => deleteThread(threadId),
        onSuccess: async (_data, deletedThreadId) => {
            setDraftForThread(deletedThreadId, "");
            await queryClient.invalidateQueries({ queryKey: ["threads", activeRoomId] });

            if (sidebarMode === "threads" && activeRoomId) {
                setSelectedThreadByRoom((prev) => {
                    const next = { ...prev };
                    delete next[activeRoomId];
                    return next;
                });
            } else if (sidebarMode === "whispers") {
                setActiveWhisperId(null);
            }
        }
    });

    // memos

    const validMentionUsernames = useMemo(() => {
        return new Set((threadMembersQuery.data ?? []).map((member) => member.username.toLowerCase()));
    }, [threadMembersQuery.data]);

    const sidePanelUsers = useMemo(() => {
        if (!activeThread) return [] as User[];

        if (sidebarMode === "whispers") {
            return (threadMembersQuery.data ?? []).map((member) => {
                const fullUser = usersById.get(member.id);
                return {
                    id: member.id,
                    username: member.username,
                    displayName: member.displayName,
                    avatarUrl: member.avatarUrl,
                    bio: fullUser?.bio ?? "",
                    statusText: fullUser?.statusText ?? "",
                    createdAt: fullUser?.createdAt ?? "",
                    isBioPublic: fullUser?.isBioPublic ?? 1,
                    isStatusPublic: fullUser?.isStatusPublic ?? 1,
                    isAvatarPublic: fullUser?.isAvatarPublic ?? 1
                } satisfies User;
            });
        }

        return (roomUsersQuery.data ?? []).map((user) => ({
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            bio: user.bio ?? "",
            statusText: user.statusText ?? "",
            createdAt: user.createdAt,
            isBioPublic: user.isBioPublic ?? 1,
            isStatusPublic: user.isStatusPublic ?? 1,
            isAvatarPublic: user.isAvatarPublic ?? 1
        } satisfies User));
    }, [activeThread, sidebarMode, threadMembersQuery.data, usersById, roomUsersQuery.data]);

    // effects

    useEffect(() => {
        if (pendingOnboardingRoomId) {
            if (!rooms.some((room) => room.id === pendingOnboardingRoomId && room.onboardingCompletedAt === null)) {
                setPendingOnboardingRoomId(null);
            }
            return;
        }
        const pending = rooms.find((room) => room.onboardingCompletedAt === null &&
            Boolean(room.description || room.rules || room.welcomeMessage || room.onboardingSteps.length));
        if (pending) setPendingOnboardingRoomId(pending.id);
    }, [rooms, pendingOnboardingRoomId]);

    useEffect(() => {
        localStorage.setItem("starbyte.lowResourceMode", String(lowResourceMode));
        localStorage.setItem("starbyte.plainText", String(plainText));
    }, [lowResourceMode, plainText]);

    useEffect(() => {
    const element = messagesRef.current;
    if (!element) return;

    if (stickToBottomRef.current) {
      requestAnimationFrame(() => {
        element.scrollTop = element.scrollHeight;
      });
    }
    }, [messagesQuery.data, activeThread?.id]);

    useEffect(() => {
        if (!searchTarget) {
            scrolledSearchTargetRef.current = null;
            return;
        }
        if (searchTarget?.threadId !== activeThread?.id || !messagesQuery.data?.some((message) => message.id === searchTarget.messageId)) return;
        if (scrolledSearchTargetRef.current === searchTarget) return;
        scrolledSearchTargetRef.current = searchTarget;
        requestAnimationFrame(() => messageRefs.current[searchTarget.messageId]?.scrollIntoView({ block: "center" }));
    }, [searchTarget, activeThread?.id, messagesQuery.data]);

    useEffect(() => {
        if (!activeThread?.id) return;

        markMentionNotificationsRead(activeThread.id)
            .then(() => {
                void queryClient.invalidateQueries({ queryKey: ["mention-notifications"] });
            })
            .catch(() => {});
    }, [activeThread?.id, queryClient]);

    useEffect(() => {
        setPinnedPanelOpen(false);
        setReactionPicker(null);
        setEmojiPickerOpen(false);
    }, [activeThread?.id]);

    useEffect(() => {
        function closeMenus() {
            setRoomContextMenu(null);
            setMessageContextMenu(null);
        }

        window.addEventListener("click", closeMenus);
        return () => window.removeEventListener("click", closeMenus);
    }, []);

    useEffect(() => {
        function isEditableTarget(target: EventTarget | null) {
            if (!(target instanceof HTMLElement)) return false;

            const tag = target.tagName.toLowerCase();
            return (
                tag === "input" ||
                tag === "textarea" ||
                tag === "select" ||
                target.isContentEditable
            );
        }

        function handleGlobalTyping(event: KeyboardEvent) {
            if (screen !== "thread") return;
            if (!activeThread) return;
            if (roomOverlayOpen) return;
            if (selectedUserProfile) return;
            if (accountMenuOpen) return;

            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.key.length !== 1) return;
            if (isEditableTarget(event.target)) return;

            const composer = composerRef.current;
            if (!composer) return;

            event.preventDefault();
            composer.focus();

            setDraft((current) => current + event.key);
        }

        window.addEventListener("keydown", handleGlobalTyping);
        return () => window.removeEventListener("keydown", handleGlobalTyping);
    }, [screen, activeThread, roomOverlayOpen, selectedUserProfile, accountMenuOpen]);

    useEffect(() => {
        function handleSearchShortcut(event: KeyboardEvent) {
            if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "f") return;
            if (screen !== "thread" || !activeThread || roomOverlayOpen) return;
            event.preventDefault();
            if (searchOpen) searchInputRef.current?.focus();
            else openSearch();
        }
        window.addEventListener("keydown", handleSearchShortcut);
        return () => window.removeEventListener("keydown", handleSearchShortcut);
    }, [screen, activeThread, activeRoom, roomOverlayOpen, searchOpen]);

    useEffect(() => {
        function handleKeyboardNavigation(event: KeyboardEvent) {
            if (!event.altKey || event.metaKey || event.shiftKey) return;
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            if (screen !== "thread") return;
            if (roomOverlayOpen || roomPassPanelRoom || roomIconPanelRoomId) return;
            if (selectedUserProfile || accountMenuOpen || roomContextMenu || messageContextMenu) return;
            if (editingMessageId) return;

            const direction = event.key === "ArrowUp" ? -1 : 1;

            if (event.ctrlKey) {
                if (rooms.length < 2) return;

                const currentIndex = rooms.findIndex((room) => room.id === activeRoom?.id);
                const nextIndex = currentIndex + direction;
                const nextRoom = rooms[nextIndex];
                if (!nextRoom) return;

                event.preventDefault();
                openRoom(nextRoom.id);
                return;
            }

            const conversations = sidebarMode === "threads" ? roomThreads : whispers;
            if (conversations.length < 2) return;

            const currentIndex = conversations.findIndex((thread) => thread.id === activeThread?.id);
            const nextIndex = currentIndex + direction;
            const nextConversation = conversations[nextIndex];
            if (!nextConversation) return;

            event.preventDefault();

            if (sidebarMode === "threads" && activeRoom) {
                openRoomThread(activeRoom.id, nextConversation.id);
            } else {
                openWhisper(nextConversation.id);
            }
        }

        window.addEventListener("keydown", handleKeyboardNavigation);
        return () => window.removeEventListener("keydown", handleKeyboardNavigation);
    }, [
        screen, roomOverlayOpen, roomPassPanelRoom,
        roomIconPanelRoomId, selectedUserProfile,
        accountMenuOpen, roomContextMenu,
        messageContextMenu, editingMessageId,
        rooms, activeRoom, sidebarMode,
        roomThreads, whispers, activeThread
    ]);

    useEffect(() => {
        function isEditableTarget(target: EventTarget | null) {
            if (!(target instanceof HTMLElement)) return false;

            const tag = target.tagName.toLowerCase();
            return (
                tag === "input" ||
                tag === "textarea" ||
                tag === "select" ||
                target.isContentEditable
            );
        }

        function handleArrowUpEdit(event: KeyboardEvent) {
            if (event.key !== "ArrowUp") return;
            if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            if (screen !== "thread") return;
            if (!activeThread) return;
            if (roomOverlayOpen) return;
            if (selectedUserProfile) return;
            if (accountMenuOpen) return;
            if (mentionOpen) return;
            if (editingMessageId) return;
            if (draft.trim()) return;

            const targetIsComposer = event.target === composerRef.current;
            if (isEditableTarget(event.target) && !targetIsComposer) return;

            const latest = findLatestOwnMessage();
            if (!latest) return;

            event.preventDefault();
            startEditingMessage(latest);
        }

        window.addEventListener("keydown", handleArrowUpEdit);
        return () => window.removeEventListener("keydown", handleArrowUpEdit);
    }, [
        screen, activeThread,
        roomOverlayOpen, selectedUserProfile,
        accountMenuOpen, mentionOpen,
        editingMessageId, draft,
        messagesQuery.data, meQuery.data?.user.id
    ]);

    // functions

    function findLatestOwnMessage() {
        const myUserId = meQuery.data?.user.id;
        if (!myUserId) return null;

        const list = messagesQuery.data ?? [];
        for (let index = list.length - 1; index >= 0; index -= 1) {
            if (list[index].userId === myUserId) {
                return list[index];
            }
        }

        return null;
    }

    function forceLocalLogout() {
        setToken(null);
        queryClient.clear();
        onLogout();
    }

    function logout() {
        void logoutCurrentSession().catch(() => {});
        forceLocalLogout();
    }

    function insertEmoji(emoji: string) {
        const input = composerRef.current;
        const start = input?.selectionStart ?? draft.length;
        const end = input?.selectionEnd ?? start;
        const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
        setDraft(next);
        requestAnimationFrame(() => {
            input?.focus();
            input?.setSelectionRange(start + emoji.length, start + emoji.length);
        });
    }

    function handleProfileSave(event: SyntheticEvent) {
        event.preventDefault();
        updateProfileMutation.mutate();
    }

    function handleCreateThread() {
        if (!activeRoomId) return;

        const trimmed = newThreadTitle.trim();
        if (!trimmed) return;

        createThreadMutation.mutate(trimmed, {
            onSuccess: () => {
                setNewThreadTitle("");
            }
        });
    }

    function canDeleteRoomThread(thread: Thread) {
        const currentUserId = meQuery.data?.user.id;
        return Boolean(
            currentUserId &&
            activeRoom &&
            (activeRoom.hostUserId === currentUserId || thread.createdBy === currentUserId)
        );
    }

    function openRoom(roomId: string) {
        setScreen("thread");
        setSelectedUserProfile(null);
        setSearchTarget(null);
        setSearchThread(null);
        setSidebarMode("threads");
        setActiveRoomId(roomId);
    }

    function openRoomThread(roomId: string, threadId: string) {
        openRoom(roomId);
        setSelectedThreadByRoom((prev) => ({
            ...prev,
            [roomId]: threadId
        }));
    }

    function openWhisper(threadId: string) {
        setScreen("thread");
        setSelectedUserProfile(null);
        setSearchTarget(null);
        setSearchThread(null);
        setSidebarMode("whispers");
        setActiveWhisperId(threadId);
    }

    function openSearchResult(result: SearchMessage) {
        if (result.roomId) openRoomThread(result.roomId, result.threadId);
        else if (result.threadKind === "whisper") openWhisper(result.threadId);
        else {
            setSidebarMode("threads");
            setSearchThread({ id: result.threadId, title: result.threadTitle, kind: "text", roomId: null,
                slug: null, createdBy: null, isPrivate: 0, createdAt: result.createdAt });
        }
        setSearchTarget({ threadId: result.threadId, messageId: result.id });
        setScreen("thread");
        setSearchOpen(false);
    }

    function openSearch() {
        openMessageSearch(activeThread, activeRoom);
    }

    function openSavedMessages() {
        setSavedPanelOpen(true);
        void savedMessagesQuery.refetch();
    }

    function openUserProfileFromId(userId: string) {
        const user = usersById.get(userId);
        if (!user) return;
        createWhisperMutation.reset();
        setSelectedUserProfile(user);
    }

    function handleChatIdentityClick(userId: string, username: string, shiftKey: boolean) {
        if (shiftKey) {
            insertMentionAtCursor(username);
            return;
        }

        openUserProfileFromId(userId);
    }

    function handleAuthorMouseUp(
        event: ReactMouseEvent<HTMLElement>,
        userId: string,
        username: string
    ) {
        const selection = window.getSelection()?.toString() ?? "";

        if (selection.length > 0) {
            return;
        }

        handleChatIdentityClick(userId, username, event.shiftKey);
    }

    function scrollToMessage(messageId: string) {
        messageRefs.current[messageId]?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    async function joinFromRoomPass(roomPass: string) {
        const data = await joinRoomMutation.mutateAsync({ roomPass });
        await queryClient.invalidateQueries({ queryKey: ["rooms"] });
        openRoom(data.room.id);
    }

    if (meQuery.isLoading) {
        return <div className="centered">Loading…</div>;
    }

    return (
        <LowResourceContext.Provider value={lowResourceMode}>
        <div className={`shell shell-rooms ${lowResourceMode ? "low-resource-mode" : ""} ${plainText ? "text-mode" : ""}`}>
            {roomOverlayOpen && (
                <RoomJoinPanel
                    roomName={roomName}
                    onRoomNameChange={(value) => { setRoomName(value); createRoomMutation.reset(); }}
                    creating={createRoomMutation.isPending}
                    createError={createRoomMutation.error}
                    onCreate={() => createRoomMutation.mutate()}
                    roomPass={joinRoomPass}
                    onRoomPassChange={(value) => { setJoinRoomPass(value); joinRoomMutation.reset(); }}
                    joining={joinRoomMutation.isPending}
                    joinError={joinRoomMutation.error}
                    onJoin={() => joinRoomMutation.mutate({ roomPass: joinRoomPass })}
                    onClose={() => setRoomOverlayOpen(false)}
                />
            )}
            {searchOpen && (
                <SearchOverlay
                    context={searchContext}
                    filters={searchFilters}
                    setFilters={setSearchFilters}
                    users={sidePanelUsers}
                    threads={roomThreads}
                    inputRef={searchInputRef}
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!searchContext) return;
                        setSubmittedSearch({
                            ...searchFilters,
                            roomId: searchContext.roomId,
                            threadId: searchContext.roomId ? searchFilters.threadId : searchContext.threadId,
                            q: searchFilters.q?.trim()
                        });
                    }}
                    onClose={() => setSearchOpen(false)}
                    pending={searchQuery.isPending && submittedSearch !== null}
                    hasResults={Boolean(searchQuery.data)}
                    error={searchQuery.isError ? searchQuery.error : null}
                    results={searchQuery.data?.pages.flatMap((page) => page.messages) ?? []}
                    hasNextPage={Boolean(searchQuery.hasNextPage)}
                    fetchingNextPage={searchQuery.isFetchingNextPage}
                    onFetchNextPage={() => void searchQuery.fetchNextPage()}
                    onOpenResult={openSearchResult}
                />
            )}
            <ConversationSidebar
                user={meQuery.data?.user}
                theme={theme}
                onThemeChange={onThemeChange}
                plainText={plainText}
                onPlainTextChange={setPlainText}
                lowResourceMode={lowResourceMode}
                onLowResourceModeChange={setLowResourceMode}
                accountMenuOpen={accountMenuOpen}
                onToggleAccountMenu={() => setAccountMenuOpen((value) => !value)}
                onEditProfile={() => { setScreen("profile"); setAccountMenuOpen(false); }}
                onOpenSessions={() => { setScreen("sessions"); setAccountMenuOpen(false); }}
                onOpenSavedMessages={() => { openSavedMessages(); setAccountMenuOpen(false); }}
                savedMessageCount={(savedMessagesQuery.data ?? []).length}
                onLogout={() => { setAccountMenuOpen(false); logout(); }}
                onToggleMode={() => { setScreen("thread"); setSidebarMode((value) => value === "threads" ? "whispers" : "threads"); }}
                unreadMentionCount={unreadMentionCount}
                rooms={rooms}
                activeRoom={activeRoom}
                onOpenRoom={openRoom}
                onRoomContextMenu={setRoomContextMenu}
                onRoomTooltip={setRoomTooltip}
                onOpenRoomOverlay={() => setRoomOverlayOpen(true)}
                sidebarMode={sidebarMode}
                threadsLoading={threadsQuery.isFetching}
                roomThreads={roomThreads}
                activeThreadId={activeThread?.id}
                onOpenRoomThread={openRoomThread}
                canDeleteRoomThread={canDeleteRoomThread}
                newThreadTitle={newThreadTitle}
                onNewThreadTitleChange={(title) => setNewThreadTitle(title)}
                onResetCreateThread={() => createThreadMutation.reset()}
                createThreadPending={createThreadMutation.isPending}
                onCreateThread={handleCreateThread}
                createThreadError={createThreadMutation.error}
                deleteThreadError={deleteThreadMutation.error}
                whispersLoading={whispersQuery.isFetching}
                whispers={whispers}
                onOpenWhisper={openWhisper}
            />

            {screen === "profile" ? (
                <ProfileScreen
                    user={meQuery.data!.user}
                    displayName={profileDisplayName}
                    setDisplayName={setProfileDisplayName}
                    avatarUrl={profileAvatarUrl}
                    setAvatarUrl={setProfileAvatarUrl}
                    bio={profileBio}
                    setBio={setProfileBio}
                    statusText={profileStatusText}
                    setStatusText={setProfileStatusText}
                    isBioPublic={isBioPublic}
                    setIsBioPublic={setIsBioPublic}
                    isStatusPublic={isStatusPublic}
                    setIsStatusPublic={setIsStatusPublic}
                    isAvatarPublic={isAvatarPublic}
                    setIsAvatarPublic={setIsAvatarPublic}
                    onAvatarUpload={(file) => uploadProfileImageMutation.mutate(file)}
                    isUploadingAvatar={uploadProfileImageMutation.isPending}
                    uploadProgress={avatarUploadProgress}
                    onCancelUpload={cancelAvatarUpload}
                    onBack={() => setScreen("thread")}
                    onSave={handleProfileSave}
                    isSaving={updateProfileMutation.isPending}
                    error={updateProfileMutation.error ? (updateProfileMutation.error as Error).message : undefined}
                    uploadError={uploadProfileImageMutation.error ? (uploadProfileImageMutation.error as Error).message : undefined}
                />
            ) : screen === "sessions" ? (
                <SessionsScreen onBack={() => setScreen("thread")} onForceLogout={forceLocalLogout} />
            ) : (
                <main className="thread-panel">
                    {!activeThread ? (
                        <>
                            <header className="thread-header">
                                <h2>No thread selected</h2>
                                <p className="muted">pick a room thread or create one</p>
                            </header>

                            <section className="messages">
                                <div className="centered" style={{ minHeight: "100%", padding: "32px" }}>
                                    <div className="stack" style={{ maxWidth: "420px", textAlign: "center" }}>
                                        <strong>No threads available</strong>
                                        <p className="muted">
                                            This room does not have any threads yet.
                                        </p>
                                        <button
                                            className="button button-primary"
                                            type="button"
                                            onClick={() => createThreadMutation.mutate("general")}
                                            disabled={!activeRoom || createThreadMutation.isPending}
                                        >
                                            {createThreadMutation.isPending ? "Creating..." : "Create first thread"}
                                        </button>
                                    </div>
                                </div>
                            </section>
                        </>
                    ) : (
                        <>
                            <header className="thread-header chat-header">
                                <div className="chat-header-copy">
                                    <h2>
                                        {activeThread.kind === "whisper"
                                            ? activeThread.title
                                            : activeThread.roomId ? `${activeThread.title} · ${activeRoom?.name ?? "No room"}` : activeThread.title}
                                    </h2>
                                    <p className="muted">
                                        {activeThread.kind === "whisper"
                                            ? "private whisper"
                                            : !activeThread.roomId ? "thread" : activeRoom
                                                ? `room: ${activeRoom.name}`
                                                : "pick a room thread or create one"}
                                    </p>
                                </div>
                                <div className="thread-header-actions">
                                    {activeThread.roomId && activeRoom?.id === activeThread.roomId &&
                                        <button className="button pinned-header-button" type="button"
                                            onClick={() => setRoomInfoRoomId(activeRoom.id)}>Room info</button>}
                                    <button className="button search-compact-button" type="button" onClick={openSearch}>Search</button>
                                    <button className={`button pinned-header-button ${pinnedPanelOpen ? "button-primary" : ""}`}
                                        type="button" onClick={() => setPinnedPanelOpen((value) => !value)}>
                                        Pinned ({(pinnedMessagesQuery.data ?? []).length})
                                    </button>
                                    <button className={`button pinned-header-button ${savedPanelOpen ? "button-primary" : ""}`}
                                        type="button" onClick={() => savedPanelOpen ? setSavedPanelOpen(false) : openSavedMessages()}>
                                        Saved ({(savedMessagesQuery.data ?? []).length})
                                    </button>
                                </div>
                            </header>

                            <MessageTimeline
                                messages={messagesQuery.data ?? []}
                                messagesRef={messagesRef}
                                onScrollPosition={(element) => { stickToBottomRef.current = isNearBottom(element); }}
                                onMessageElement={(messageId, element) => { messageRefs.current[messageId] = element; }}
                                searchTargetMessageId={searchTarget?.messageId}
                                currentUser={meQuery.data?.user}
                                editingMessageId={editingMessageId}
                                editingDraft={editingDraft}
                                onEditingDraftChange={setEditingDraft}
                                isSavingEdit={updateMessageMutation.isPending}
                                onSaveEdit={saveEdit}
                                onCancelEdit={cancelEditingMessage}
                                onScrollToMessage={scrollToMessage}
                                onContextMenu={setMessageContextMenu}
                                onOpenMoreMenu={(menu) => setMessageContextMenu((current) =>
                                    current?.message.id === menu.message.id ? null : menu)}
                                openMenuMessageId={messageContextMenu?.message.id ?? null}
                                onChatIdentityClick={handleChatIdentityClick}
                                onAuthorMouseUp={handleAuthorMouseUp}
                                validMentionUsernames={validMentionUsernames}
                                onJoinRoomPass={joinFromRoomPass}
                                plainText={plainText}
                                lowResourceMode={lowResourceMode}
                                pinnedMessageIds={pinnedMessageIds}
                                savedMessageIds={savedMessageIds}
                                reactionCounts={reactionCounts}
                                onToggleReaction={toggleReaction}
                                onOpenReactionPicker={(messageId, anchor) => setReactionPicker({ messageId, anchor })}
                            />

                            <MessageComposer
                                composerRef={composerRef}
                                draft={draft}
                                onDraftChange={(value, caret) => { setDraft(value); updateMentionState(value, caret); }}
                                onSend={handleSend}
                                canSend={Boolean(activeThread)}
                                sending={sendMutation.isPending}
                                sendError={sendMutation.error}
                                replyingToMessage={replyingToMessage}
                                onCancelReply={() => setReplyingToMessage(null)}
                                mentionOpen={mentionOpen}
                                mentionSuggestions={mentionSuggestions}
                                selectedMentionIndex={selectedMentionIndex}
                                setSelectedMentionIndex={setSelectedMentionIndex}
                                onCloseMention={resetMentions}
                                onInsertMention={insertMention}
                                uploading={uploadChatImageMutation.isPending}
                                uploadError={uploadChatImageMutation.error}
                                onUpload={(file) => { if (activeThread) uploadChatImageMutation.mutate({ file, threadId: activeThread.id }); }}
                                uploadProgress={chatUploadProgress}
                                onCancelUpload={cancelChatUpload}
                                emojiButtonRef={emojiButtonRef}
                                onToggleEmojiPicker={() => setEmojiPickerOpen((value) => !value)}
                            />
                        </>
                    )}
                </main>
            )}
            {activeThread && (
                <RoomUsersPanel
                    thread={activeThread}
                    room={activeRoom}
                    users={sidePanelUsers}
                    sidebarMode={sidebarMode}
                    showSearch={screen === "thread"}
                    onSearch={openSearch}
                    onOpenUser={(user) => {
                        createWhisperMutation.reset();
                        setSelectedUserProfile(user);
                    }}
                />
            )}

            {roomTooltip && (
                <div
                    className="floating-tooltip" style={{ left: roomTooltip.x, top: roomTooltip.y }}
                >
                    {roomTooltip.text}
                </div>
            )}

            {roomContextMenu && (
                <RoomContextMenu
                    menu={roomContextMenu}
                    canEditRoom={rooms.some((room) => room.id === roomContextMenu.id && room.hostUserId === meQuery.data?.user.id)}
                    onRoomInfo={() => { setRoomInfoRoomId(roomContextMenu.id); setRoomContextMenu(null); }}
                    onEditRoom={() => {
                        updateOnboardingMutation.reset();
                        setEditingOnboardingRoomId(roomContextMenu.id);
                        setRoomContextMenu(null);
                    }}
                    onRoomPass={() => {
                        setRoomPassPanelRoomId(roomContextMenu.id);
                        setCopiedRoomPass(false);
                        setRoomContextMenu(null);
                    }}
                    onRoomIcon={() => {
                        const room = rooms.find((item) => item.id === roomContextMenu.id);
                        setRoomIconPanelRoomId(roomContextMenu.id);
                        setRoomIconDraft(room?.iconUrl ?? "");
                        setRoomContextMenu(null);
                    }}
                    onDeleteRoom={async () => {
                        await deleteRoomMutation.mutateAsync(roomContextMenu.id);
                        setRoomContextMenu(null);
                    }}
                    onDeleteThread={async () => {
                        await deleteThreadMutation.mutateAsync(roomContextMenu.id);
                        setRoomContextMenu(null);
                    }}
                />
            )}

            {messageContextMenu && (
                <MessageContextMenu
                    menu={messageContextMenu}
                    currentUserId={meQuery.data?.user.id}
                    onReply={() => startReplyingToMessage(messageContextMenu.message)}
                    canPin={canPin}
                    isPinned={pinnedMessageIds.has(messageContextMenu.message.id) || Boolean(messageContextMenu.message.pinnedAt)}
                    isSaved={savedMessageIds.has(messageContextMenu.message.id)}
                    onToggleSave={() => {
                        if (!activeThread) return;
                        const saved = savedMessagesQuery.data?.find((item) => item.id === messageContextMenu.message.id);
                        toggleSavedMessage(saved ?? {
                            ...messageContextMenu.message,
                            threadTitle: activeThread.title,
                            threadKind: activeThread.kind,
                            roomId: activeThread.roomId,
                            roomName: activeThread.roomId === activeRoom?.id ? activeRoom.name : null,
                            savedAt: new Date().toISOString()
                        });
                        setMessageContextMenu(null);
                    }}
                    onTogglePin={() => { togglePin(messageContextMenu.message.id); setMessageContextMenu(null); }}
                    onEdit={() => {
                        startEditingMessage(messageContextMenu.message);
                        setMessageContextMenu(null);
                    }}
                    onDelete={async () => {
                        if (!activeThread) return;
                        await deleteMessageMutation.mutateAsync({
                            threadId: activeThread.id,
                            messageId: messageContextMenu.message.id
                        });
                    }}
                    onClose={() => setMessageContextMenu(null)}
                />
            )}

            {roomPassPanelRoom && (
                <RoomPassPanel
                    room={roomPassPanelRoom}
                    copied={copiedRoomPass}
                    onClose={() => setRoomPassPanelRoomId(null)}
                    onGenerate={async () => {
                        await generateRoomPassMutation.mutateAsync(roomPassPanelRoom.id);
                        setCopiedRoomPass(false);
                        await queryClient.invalidateQueries({ queryKey: ["rooms"] });
                    }}
                    onCopy={async () => {
                        if (!roomPassPanelRoom.roomPass) return;
                        await navigator.clipboard.writeText(`starbyte://${roomPassPanelRoom.roomPass}`);
                        setCopiedRoomPass(true);
                    }}
                    onDelete={async () => {
                        await deleteRoomPassMutation.mutateAsync(roomPassPanelRoom.id);
                        setCopiedRoomPass(false);
                        await queryClient.invalidateQueries({ queryKey: ["rooms"] });
                    }}
                />
            )}

            {selectedUserProfile && (
                <UserProfilePanel
                    user={selectedUserProfile}
                    currentUserId={meQuery.data?.user.id}
                    opening={createWhisperMutation.isPending}
                    error={createWhisperMutation.error}
                    onClose={() => setSelectedUserProfile(null)}
                    onMessage={() => createWhisperMutation.mutate(selectedUserProfile.id)}
                />
            )}

            {roomIconPanelRoomId && (
                <RoomIconPanel
                    draft={roomIconDraft}
                    onDraftChange={setRoomIconDraft}
                    onClose={() => setRoomIconPanelRoomId(null)}
                    onSave={async () => {
                        await updateRoomIconMutation.mutateAsync({
                            roomId: roomIconPanelRoomId,
                            iconUrl: roomIconDraft.trim() || null
                        });
                        setRoomIconPanelRoomId(null);
                    }}
                    onRemove={async () => {
                        await updateRoomIconMutation.mutateAsync({ roomId: roomIconPanelRoomId, iconUrl: null });
                        setRoomIconDraft("");
                        setRoomIconPanelRoomId(null);
                    }}
                />
            )}

            {roomInfoRoom && !pendingOnboardingRoom && <RoomOnboardingPanel
                room={roomInfoRoom}
                pending={false}
                completing={false}
                error={null}
                onClose={() => setRoomInfoRoomId(null)}
                onEdit={roomInfoRoom.hostUserId === meQuery.data?.user.id ? () => {
                    setEditingOnboardingRoomId(roomInfoRoom.id);
                    setRoomInfoRoomId(null);
                    updateOnboardingMutation.reset();
                } : undefined}
            />}

            {editingOnboardingRoom && <RoomOnboardingEditor key={editingOnboardingRoom.id}
                room={editingOnboardingRoom}
                saving={updateOnboardingMutation.isPending}
                error={updateOnboardingMutation.error}
                onClose={() => setEditingOnboardingRoomId(null)}
                onSave={(input) => updateOnboardingMutation.mutate({ roomId: editingOnboardingRoom.id, input })}
            />}

            {pendingOnboardingRoom && <RoomOnboardingPanel
                room={pendingOnboardingRoom}
                pending
                completing={completeOnboardingMutation.isPending}
                error={completeOnboardingMutation.error}
                onContinue={() => completeOnboardingMutation.mutate(pendingOnboardingRoom.id)}
            />}

            {pinnedPanelOpen && activeThread && <PinnedMessagesPanel
                pins={pinnedMessagesQuery.data ?? []}
                loading={pinnedMessagesQuery.isLoading}
                error={(pinMessageMutation.error || unpinMessageMutation.error) as Error | null}
                canPin={canPin}
                onClose={() => setPinnedPanelOpen(false)}
                onJump={(messageId) => { setPinnedPanelOpen(false); requestAnimationFrame(() => scrollToMessage(messageId)); }}
                onUnpin={(messageId) => unpinMessageMutation.mutate(messageId)}
                canJump={(messageId) => (messagesQuery.data ?? []).some((message) => message.id === messageId)}
                currentUsername={meQuery.data?.user.username}
                onJoinRoomPass={joinFromRoomPass}
                validMentionUsernames={validMentionUsernames}
            />}
            {savedPanelOpen && <SavedMessagesPanel
                messages={savedMessagesQuery.data ?? []}
                loading={savedMessagesQuery.isLoading}
                error={(savedMessagesQuery.error || saveMutation.error || unsaveMutation.error) as Error | null}
                onClose={() => setSavedPanelOpen(false)}
                onJump={(message) => { openSearchResult(message); setSavedPanelOpen(false); }}
                onRemove={(message) => unsaveMutation.mutate(message)}
            />}
            <EmojiPicker isOpen={emojiPickerOpen} onClose={() => setEmojiPickerOpen(false)}
                onEmojiSelect={insertEmoji} anchorElement={emojiButtonRef.current} />
            <EmojiPicker isOpen={Boolean(reactionPicker)} onClose={() => setReactionPicker(null)}
                onEmojiSelect={(emoji) => { if (reactionPicker) toggleReaction(reactionPicker.messageId, emoji); setReactionPicker(null); }}
                anchorElement={reactionPicker?.anchor ?? null} />

            {!IS_TAURI && <PwaPrompt />}
        </div>
        </LowResourceContext.Provider>
    );
}

export default function App() {
    const [hasToken, setHasToken] = useState(Boolean(getToken()));
    const [theme, setTheme] = useState(localStorage.getItem("starbyte.theme") ?? "dark");

    function changeTheme(nextTheme: string) {
        setTheme(nextTheme);
        localStorage.setItem("starbyte.theme", nextTheme);
    }

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", theme);
    }, [theme]);

    useEffect(() => {
        function handleAuthInvalid() {
            setHasToken(false);
        }

        window.addEventListener("starbyte-auth-invalid", handleAuthInvalid);
        return () => window.removeEventListener("starbyte-auth-invalid", handleAuthInvalid);
    }, []);

    const content = hasToken ? (
        <ThreadShell
            onLogout={() => setHasToken(false)}
            theme={theme}
            onThemeChange={changeTheme}
        />
    ) : (
        <AuthScreen onAuthenticated={() => setHasToken(true)} />
    );

    if (!IS_TAURI) return content;

    return <DesktopFrame>{content}</DesktopFrame>;
}
