import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateMe, uploadImage, type User } from "../api";

export function useProfileEditor(user: User | undefined, onSaved: () => void) {
    const queryClient = useQueryClient();
    const [profileDisplayName, setProfileDisplayName] = useState("");
    const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
    const [profileBio, setProfileBio] = useState("");
    const [profileStatusText, setProfileStatusText] = useState("");
    const [isBioPublic, setIsBioPublic] = useState(true);
    const [isStatusPublic, setIsStatusPublic] = useState(true);
    const [isAvatarPublic, setIsAvatarPublic] = useState(true);
    const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
    const avatarUploadTask = useRef<ReturnType<typeof uploadImage> | null>(null);

    const updateProfileMutation = useMutation({
        mutationFn: async () => {
            return updateMe({
                displayName: profileDisplayName,
                avatarUrl: profileAvatarUrl,
                bio: profileBio,
                statusText: profileStatusText,
                isBioPublic,
                isStatusPublic,
                isAvatarPublic
            });
        },
        onSuccess: async (data) => {
            queryClient.setQueryData(["me"], data);
            setProfileDisplayName(data.user.displayName);
            setProfileAvatarUrl(data.user.avatarUrl ?? "");
            setProfileBio(data.user.bio ?? "");
            setProfileStatusText(data.user.statusText ?? "");
            setIsBioPublic(data.user.isBioPublic === 1);
            setIsStatusPublic(data.user.isStatusPublic === 1);
            setIsAvatarPublic(data.user.isAvatarPublic === 1);
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["users"] }),
                queryClient.invalidateQueries({ queryKey: ["room-users"] }),
                queryClient.invalidateQueries({ queryKey: ["thread-members"] }),
                queryClient.invalidateQueries({ queryKey: ["messages"] }),
                queryClient.invalidateQueries({ queryKey: ["mention-notifications"] }),
                queryClient.invalidateQueries({ queryKey: ["whispers"] })
            ]);
            onSaved();
        }
    });

    const uploadProfileImageMutation = useMutation({
        mutationFn: async (file: File) => {
            setAvatarUploadProgress(0);
            const task = uploadImage(file, setAvatarUploadProgress);
            avatarUploadTask.current = task;
            try {
                return await task;
            } finally {
                avatarUploadTask.current = null;
            }
        },
        onSuccess: (data) => {
            setProfileAvatarUrl(data.url);
        }
    });

    useEffect(() => {
        if (!user) return;

        setProfileDisplayName(user.displayName ?? "");
        setProfileAvatarUrl(user.avatarUrl ?? "");
        setProfileBio(user.bio ?? "");
        setProfileStatusText(user.statusText ?? "");
        setIsBioPublic(user.isBioPublic === 1);
        setIsStatusPublic(user.isStatusPublic === 1);
        setIsAvatarPublic(user.isAvatarPublic === 1);
    }, [user]);

    return {
        profileDisplayName, setProfileDisplayName,
        profileAvatarUrl, setProfileAvatarUrl,
        profileBio, setProfileBio,
        profileStatusText, setProfileStatusText,
        isBioPublic, setIsBioPublic,
        isStatusPublic, setIsStatusPublic,
        isAvatarPublic, setIsAvatarPublic,
        avatarUploadProgress,
        cancelAvatarUpload: () => avatarUploadTask.current?.abort(),
        updateProfileMutation, uploadProfileImageMutation
    };
}
