import Database from "better-sqlite3";
import {mkdirSync} from "node:fs";
import {dirname} from "node:path";
import {randomUUID} from "node:crypto";

export interface SafeUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  statusText: string | null;
  isBioPublic: number;     // Novo
  isStatusPublic: number;  // Novo
  isAvatarPublic: number;  // Novo
  createdAt: string;
}

interface UserRecord extends SafeUser {
  passwordHash: string;
  isBioPublic: number;
  isStatusPublic: number;
  isAvatarPublic: number;
}

export interface ThreadRecord {
  id: string;
  kind: "text" | "whisper";
  title: string;
  slug: string | null;
  createdBy: string | null;
  isPrivate: number;
  roomId: string | null;
  createdAt: string;
}

export interface MessageRecord {
  id: string;
  threadId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  body: string;
  replyToMessageId: string | null;
  editedAt: string | null;
  createdAt: string;
  pinnedAt: string | null;
  pinnedByUserId: string | null;
}

export interface PinnedMessageRecord {
  pinId: string;
  messageId: string;
  threadId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  body: string;
  replyToMessageId: string | null;
  editedAt: string | null;
  createdAt: string;
  pinnedAt: string;
  pinnedByUserId: string;
  pinnedByUsername: string;
  pinnedByDisplayName: string;
}

export interface SearchMessageRecord extends MessageRecord {
  threadTitle: string;
  threadKind: "text" | "whisper";
  roomId: string | null;
  roomName: string | null;
}

export interface SavedMessageRecord extends Omit<SearchMessageRecord, "pinnedAt" | "pinnedByUserId"> {
  savedAt: string;
}

export interface MessageSearchFilters {
  query?: string;
  userId?: string;
  roomId?: string;
  threadId?: string;
  after?: string;
  before?: string;
  hasLink?: boolean;
  hasAttachment?: boolean;
  mentions?: string;
  limit: number;
  offset: number;
}

export interface ThreadMemberRecord {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface MentionNotificationRecord {
  id: string;
  threadId: string;
  messageId: string;
  mentionedByUserId: string;
  mentionedByUsername: string;
  mentionedByDisplayName: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface RoomRecord {
  id: string;
  name: string;
  slug: string | null;
  description: string;
  rules: string;
  welcomeMessage: string;
  onboardingSteps: string[];
  onboardingCompletedAt: string | null;
  hostUserId: string;
  roomPass: string | null;
  iconUrl: string | null;
  createdAt: string;
}

type RoomRow = Omit<RoomRecord, "onboardingSteps"> & { onboardingSteps: string };

function decodeRoom(row: RoomRow): RoomRecord {
  return { ...row, onboardingSteps: JSON.parse(row.onboardingSteps) as string[] };
}

export interface SessionRecord {
  id: string;
  userId: string;
  deviceName: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  revokedAt: string | null;
}

export class DatabaseService {
  private readonly db: Database.Database;

  constructor(filePath: string) {
    mkdirSync(dirname(filePath), { recursive: true });
    this.db = new Database(filePath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.function("has_mention", (body: string, username: string) => new RegExp(`(?:^|[^\\w])@${username}(?![\\w])`, "i").test(body) ? 1 : 0);
    this.db.function("has_link", (body: string) => /https?:\/\/\S+|starbyte:\/\/\d{4}-\d{4}/i.test(body) ? 1 : 0);
    this.db.function("has_attachment", (body: string) => /\/api\/uploads\/images\/[a-f0-9-]+\.(?:png|jpg|gif|webp)(?![\w])/i.test(body) ? 1 : 0);
  }

  init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        avatar_url TEXT,
        bio TEXT NOT NULL DEFAULT '',
        status_text TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS threads(
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('text', 'whisper')),
        title TEXT NOT NULL,
        slug TEXT UNIQUE,
        created_by TEXT,
        is_private INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS thread_members (
        thread_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        PRIMARY KEY (thread_id, user_id),
        FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        thread_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        body TEXT NOT NULL,
        reply_to_message_id TEXT,
        created_at TEXT NOT NULL,
        deleted_at TEXT,
        FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (reply_to_message_id) REFERENCES messages(id)
      );

      CREATE TABLE IF NOT EXISTS mention_notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        thread_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        mentioned_by_user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        read_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (thread_id) REFERENCES threads(id),
        FOREIGN KEY (message_id) REFERENCES messages(id),
        FOREIGN KEY (mentioned_by_user_id) REFERENCES users(id)
      );

      CREATE TABLE IF NOT EXISTS reactions (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        emoji TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(message_id, user_id, emoji)
      );

      CREATE TABLE IF NOT EXISTS pinned_messages (
        id TEXT PRIMARY KEY,
        thread_id TEXT NOT NULL,
        message_id TEXT NOT NULL UNIQUE,
        pinned_by_user_id TEXT NOT NULL,
        pinned_at TEXT NOT NULL,
        FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE,
        FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
        FOREIGN KEY (pinned_by_user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_pinned_messages_thread_id ON pinned_messages(thread_id, pinned_at DESC);

      CREATE TABLE IF NOT EXISTS saved_messages (
        user_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        saved_at TEXT NOT NULL,
        PRIMARY KEY (user_id, message_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_saved_messages_user_id ON saved_messages(user_id, saved_at DESC);
      CREATE INDEX IF NOT EXISTS idx_saved_messages_message_id ON saved_messages(message_id);

      CREATE TABLE IF NOT EXISTS rooms (
       id TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       slug TEXT UNIQUE,
       description TEXT NOT NULL DEFAULT '',
       rules TEXT NOT NULL DEFAULT '',
       welcome_message TEXT NOT NULL DEFAULT '',
       onboarding_steps TEXT NOT NULL DEFAULT '[]',
       host_user_id TEXT NOT NULL,
       room_pass_hash TEXT NOT NULL,
       created_at TEXT NOT NULL,
       FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS room_members (
        room_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        onboarding_completed_at TEXT,
        PRIMARY KEY (room_id, user_id),
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        device_name TEXT NOT NULL,
        user_agent TEXT NOT NULL DEFAULT '',
        ip_address TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        last_active_at TEXT NOT NULL,
        revoked_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    `);

    // ensures
    const ensureUserProfileColumns = () => {
      const columns = this.db
          .prepare("PRAGMA table_info(users)")
          .all() as Array<{ name: string }>;

      const names = new Set(columns.map((column) => column.name));

      if (!names.has("avatar_url")) {
        this.db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT");
      }

      if (!names.has("bio")) {
        this.db.exec("ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''");
      }

      if (!names.has("status_text")) {
        this.db.exec("ALTER TABLE users ADD COLUMN status_text TEXT NOT NULL DEFAULT ''");
      }

      // Adicione estas três novas linhas aqui embaixo:
      if (!names.has("is_bio_public")) {
        this.db.exec("ALTER TABLE users ADD COLUMN is_bio_public INTEGER NOT NULL DEFAULT 1");
      }
      if (!names.has("is_status_public")) {
        this.db.exec("ALTER TABLE users ADD COLUMN is_status_public INTEGER NOT NULL DEFAULT 1");
      }
      if (!names.has("is_avatar_public")) {
        this.db.exec("ALTER TABLE users ADD COLUMN is_avatar_public INTEGER NOT NULL DEFAULT 1");
      }
    };

    const ensureThreadRoomColumns = () => {
      const columns = this.db
          .prepare("PRAGMA table_info(threads)")
          .all() as Array<{ name: string }>;

      const names = new Set(columns.map((column) => column.name));

      if (!names.has("room_id")) {
        this.db.exec("ALTER TABLE threads ADD COLUMN room_id TEXT");
      }

      if (!names.has("section_id")) {
        this.db.exec("ALTER TABLE threads ADD COLUMN section_id TEXT");
      }
    };

    const ensureRoomColumns = () => {
      const columns = this.db.prepare("PRAGMA table_info(rooms)").all() as Array<{ name: string }>;
      const names = new Set(columns.map((column) => column.name));

      if (!names.has("room_pass")) {
        this.db.exec("ALTER TABLE rooms ADD COLUMN room_pass TEXT");
      }

      if (!names.has("icon_url")) {
        this.db.exec("ALTER TABLE rooms ADD COLUMN icon_url TEXT");
      }
      if (!names.has("rules")) this.db.exec("ALTER TABLE rooms ADD COLUMN rules TEXT NOT NULL DEFAULT ''");
      if (!names.has("welcome_message")) this.db.exec("ALTER TABLE rooms ADD COLUMN welcome_message TEXT NOT NULL DEFAULT ''");
      if (!names.has("onboarding_steps")) this.db.exec("ALTER TABLE rooms ADD COLUMN onboarding_steps TEXT NOT NULL DEFAULT '[]'");

      const memberColumns = this.db.prepare("PRAGMA table_info(room_members)").all() as Array<{ name: string }>;
      if (!memberColumns.some((column) => column.name === "onboarding_completed_at")) {
        this.db.exec("ALTER TABLE room_members ADD COLUMN onboarding_completed_at TEXT");
        this.db.prepare("UPDATE room_members SET onboarding_completed_at = ?").run(new Date().toISOString());
      }

      this.db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rooms_room_pass
    ON rooms(room_pass)
    WHERE room_pass IS NOT NULL
  `);
    };

    const ensureMessageColumns = () => {
      const columns = this.db
          .prepare("PRAGMA table_info(messages)")
          .all() as Array<{ name: string }>;

      const names = new Set(columns.map((column) => column.name));

      if (!names.has("edited_at")) {
        this.db.exec("ALTER TABLE messages ADD COLUMN edited_at TEXT");
      }
    };

    ensureRoomColumns();
    ensureUserProfileColumns();
    ensureThreadRoomColumns();
    ensureMessageColumns();

    const existingGeneral = this.db.prepare(
      `SELECT id FROM threads WHERE slug = ?`
    ).get("general") as { id: string } | undefined;

    if (!existingGeneral) {
      this.db.prepare(`
        INSERT INTO threads (id, kind, title, slug, created_by, is_private, created_at)
        VALUES (?, 'text', 'General', 'general', NULL, 0, ?)
      `).run("general", new Date().toISOString());
    }
  }

  close() {
    this.db.close();
  }

  createUser(input: { username: string; displayName: string; passwordHash: string }) {
    const user: UserRecord = {
      id: randomUUID(),
      username: input.username,
      displayName: input.displayName,
      passwordHash: input.passwordHash,
      avatarUrl: null,
      bio: "",
      statusText: "",
      isBioPublic: 1,
      isStatusPublic: 1,
      isAvatarPublic: 1,
      createdAt: new Date().toISOString()
    };

    this.db.prepare(`
      INSERT INTO users (id, username, display_name, password_hash, avatar_url, bio, status_text, is_bio_public, is_status_public, is_avatar_public, created_at)
      VALUES (@id, @username, @displayName, @passwordHash, @avatarUrl, @bio, @statusText, @isBioPublic, @isStatusPublic, @isAvatarPublic, @createdAt)
    `).run(user);

    this.addMemberToThread("general", user.id, "member");

    return this.toSafeUser(user);
  }
  
  findUserByUsername(username: string) {
    return this.db.prepare(`
      SELECT
        id,
        username,
        display_name as displayName,
        password_hash as passwordHash,
        avatar_url as avatarUrl,
        bio,
        status_text as statusText,
        is_bio_public as isBioPublic,
        is_status_public as isStatusPublic,
        is_avatar_public as isAvatarPublic,
        created_at as createdAt
      FROM users
      WHERE username = ?
    `).get(username) as UserRecord | undefined;
  }

  findUserById(userId: string) {
    return this.db.prepare(`
      SELECT
        id,
        username,
        display_name as displayName,
        password_hash as passwordHash,
        avatar_url as avatarUrl,
        bio,
        status_text as statusText,
        is_bio_public as isBioPublic,
        is_status_public as isStatusPublic,
        is_avatar_public as isAvatarPublic,
        created_at as createdAt
      FROM users
      WHERE id = ?
    `).get(userId) as UserRecord | undefined;
  }

  getRoomById(roomId: string) {
    const row = this.db.prepare(`
      SELECT
        id,
        name,
        slug,
        description,
        rules,
        welcome_message as welcomeMessage,
        onboarding_steps as onboardingSteps,
        NULL as onboardingCompletedAt,
        host_user_id as hostUserId,
        room_pass as roomPass,
        icon_url as iconUrl,
        created_at as createdAt
      FROM rooms
      WHERE id = ?
    `).get(roomId) as RoomRow | undefined;
    return row ? decodeRoom(row) : undefined;
  }

  findRoomByRoomPass(roomPass: string) {
    const row = this.db.prepare(`
    SELECT
      id,
      name,
      slug,
      description,
      rules,
      welcome_message as welcomeMessage,
      onboarding_steps as onboardingSteps,
      NULL as onboardingCompletedAt,
      host_user_id as hostUserId,
      room_pass as roomPass,
      icon_url as iconUrl,
      created_at as createdAt
    FROM rooms
    WHERE room_pass = ?
  `).get(roomPass) as RoomRow | undefined;
    return row ? decodeRoom(row) : undefined;
  }

  updateRoomOnboarding(roomId: string, input: { description?: string; rules?: string; welcomeMessage?: string; onboardingSteps?: string[] }) {
    this.db.prepare(`
      UPDATE rooms SET
        description = COALESCE(@description, description),
        rules = COALESCE(@rules, rules),
        welcome_message = COALESCE(@welcomeMessage, welcome_message),
        onboarding_steps = COALESCE(@onboardingSteps, onboarding_steps)
      WHERE id = @roomId
    `).run({
      roomId,
      description: input.description ?? null,
      rules: input.rules ?? null,
      welcomeMessage: input.welcomeMessage ?? null,
      onboardingSteps: input.onboardingSteps ? JSON.stringify(input.onboardingSteps) : null
    });
  }

  completeRoomOnboarding(roomId: string, userId: string) {
    return this.db.prepare(`
      UPDATE room_members SET onboarding_completed_at = COALESCE(onboarding_completed_at, ?)
      WHERE room_id = ? AND user_id = ?
    `).run(new Date().toISOString(), roomId, userId).changes > 0;
  }

  setRoomPass(roomId: string, roomPass: string | null) {
    this.db.prepare(`
    UPDATE rooms
    SET room_pass = ?
    WHERE id = ?
  `).run(roomPass, roomId);
  }

  setRoomIcon(roomId: string, iconUrl: string | null) {
    this.db.prepare(`
    UPDATE rooms
    SET icon_url = ?
    WHERE id = ?
  `).run(iconUrl, roomId);
  }

  deleteRoom(roomId: string) {
    this.db.prepare(`DELETE FROM rooms WHERE id = ?`).run(roomId);
  }

  listThreadsForRoom(userId: string, roomId: string) {
    return this.db.prepare(`
      SELECT
        t.id,
        t.kind,
        t.title,
        t.slug,
        t.created_by as createdBy,
        t.is_private as isPrivate,
        t.room_id as roomId,
        t.created_at as createdAt
      FROM threads t
      INNER JOIN room_members rm ON rm.room_id = t.room_id
      WHERE rm.user_id = ? AND t.room_id = ? AND t.kind = 'text'
      ORDER BY t.title COLLATE NOCASE ASC
    `).all(userId, roomId) as ThreadRecord[];
  }

  createThread(input: { title: string; creatorId: string; roomId: string; memberIds?: string[] }) {
    const thread: ThreadRecord = {
      id: randomUUID(),
      kind: "text",
      title: input.title,
      slug: null,
      createdBy: input.creatorId,
      isPrivate: 0,
      roomId: input.roomId,
      createdAt: new Date().toISOString()
    };

    this.db.prepare(`
      INSERT INTO threads (id, kind, title, slug, created_by, is_private, room_id, created_at)
      VALUES (@id, @kind, @title, @slug, @createdBy, @isPrivate, @roomId, @createdAt)
    `).run(thread);

    return thread;
  }

  addMemberToThread(threadId: string, userId: string, role: string) {
    this.db.prepare(`
      INSERT OR IGNORE INTO thread_members (thread_id, user_id, role)
      VALUES (?, ?, ?)
    `).run(threadId, userId, role);
  }

  deleteThread(threadId: string) {
    this.db.prepare(`DELETE FROM threads WHERE id = ?`).run(threadId);
  }

  isMember(threadId: string, userId: string) {
    const row = this.db.prepare(`
      SELECT 1
      FROM thread_members
      WHERE thread_id = ? AND user_id = ?
    `).get(threadId, userId);

    return Boolean(row);
  }

  canAccessThread(threadId: string, userId: string) {
    const thread = this.getThreadById(threadId);
    if (!thread) return false;

    if (thread.kind === "text" && thread.roomId) {
      return this.isRoomMember(thread.roomId, userId);
    }

    return this.isMember(threadId, userId);
  }

  getRoomMemberRole(roomId: string, userId: string): string | null {
    const row = this.db.prepare(`
      SELECT role
      FROM room_members
      WHERE room_id = ? AND user_id = ?
    `).get(roomId, userId) as { role: string } | undefined;

    return row?.role ?? null;
  }

  getThreadMemberRole(threadId: string, userId: string): string | null {
    const row = this.db.prepare(`
      SELECT role
      FROM thread_members
      WHERE thread_id = ? AND user_id = ?
    `).get(threadId, userId) as { role: string } | undefined;

    return row?.role ?? null;
  }

  canPinInThread(threadId: string, userId: string): boolean {
    const thread = this.getThreadById(threadId);
    if (!thread) return false;
    if (!this.canAccessThread(threadId, userId)) return false;

    if (thread.kind === "whisper") {
      return true;
    }

    if (thread.roomId) {
      const room = this.getRoomById(thread.roomId);
      if (room?.hostUserId === userId) return true;
      if (thread.createdBy === userId) return true;
      const roomRole = this.getRoomMemberRole(thread.roomId, userId);
      return roomRole === "host" || roomRole === "admin" || roomRole === "moderator";
    }

    if (thread.createdBy === userId) return true;
    const threadRole = this.getThreadMemberRole(threadId, userId);
    return threadRole === "host" || threadRole === "admin" || threadRole === "moderator";
  }

  listMembersForThread(threadId: string) {
    const thread = this.getThreadById(threadId);
    if (!thread) return [];

    if (thread.kind === "text" && thread.roomId) {
      return this.db.prepare(`
      SELECT
        u.id,
        u.username,
        u.display_name as displayName,
        u.avatar_url as avatarUrl
      FROM room_members rm
      INNER JOIN users u ON u.id = rm.user_id
      WHERE rm.room_id = ?
      ORDER BY u.username COLLATE NOCASE ASC
    `).all(thread.roomId) as ThreadMemberRecord[];
    }

    return this.db.prepare(`
      SELECT
        u.id,
        u.username,
        u.display_name as displayName,
        u.avatar_url as avatarUrl
      FROM thread_members tm
      INNER JOIN users u ON u.id = tm.user_id
      WHERE tm.thread_id = ?
      ORDER BY u.username COLLATE NOCASE ASC
    `).all(threadId) as ThreadMemberRecord[];
  }

  createMentionNotifications(input: {
    threadId: string;
    messageId: string;
    mentionedByUserId: string;
    mentionedUserIds: string[];
  }) {
    const insert = this.db.prepare(`
      INSERT INTO mention_notifications (
        id,
        user_id,
        thread_id,
        message_id,
        mentioned_by_user_id,
        created_at,
        read_at
      ) VALUES (?, ?, ?, ?, ?, ?, NULL)
    `);

    const now = new Date().toISOString();

    const transaction = this.db.transaction((userIds: string[]) => {
      for (const userId of userIds) {
        insert.run(
            randomUUID(),
            userId,
            input.threadId,
            input.messageId,
            input.mentionedByUserId,
            now
        );
      }
    });

    transaction(input.mentionedUserIds);
  }

  listMentionNotificationsForUser(userId: string) {
    return this.db.prepare(`
      SELECT
        mn.id,
        mn.thread_id as threadId,
        mn.message_id as messageId,
        mn.mentioned_by_user_id as mentionedByUserId,
        u.username as mentionedByUsername,
        u.display_name as mentionedByDisplayName,
        m.body,
        mn.created_at as createdAt,
        mn.read_at as readAt
      FROM mention_notifications mn
      INNER JOIN messages m ON m.id = mn.message_id
      INNER JOIN users u ON u.id = mn.mentioned_by_user_id
      WHERE mn.user_id = ?
      ORDER BY mn.created_at DESC
      LIMIT 50
    `).all(userId) as MentionNotificationRecord[];
  }

  markMentionNotificationsRead(input: { userId: string; threadId: string }) {
    this.db.prepare(`
      UPDATE mention_notifications
      SET read_at = ?
      WHERE user_id = ? AND thread_id = ? AND read_at IS NULL
    `).run(
        new Date().toISOString(),
        input.userId,
        input.threadId
    );
  }

  createMessage(input: { threadId: string; userId: string; body: string; replyToMessageId?: string | null }) {
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO messages (id, thread_id, user_id, body, reply_to_message_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, input.threadId, input.userId, input.body, input.replyToMessageId ?? null, createdAt);

    return this.getMessageById(id)!;
  }

  updateMessage(input: { messageId: string; body: string }) {
    const editedAt = new Date().toISOString();

    this.db.prepare(`
    UPDATE messages
    SET body = ?, edited_at = ?
    WHERE id = ? AND deleted_at IS NULL
  `).run(input.body, editedAt, input.messageId);

    return this.getMessageById(input.messageId);
  }

  deleteMessage(messageId: string) {
    this.db.prepare("DELETE FROM saved_messages WHERE message_id = ?").run(messageId);
    this.db.prepare(`
      DELETE FROM pinned_messages
      WHERE message_id = ?
    `).run(messageId);

    this.db.prepare(`
    UPDATE messages
    SET deleted_at = ?
    WHERE id = ? AND deleted_at IS NULL
  `).run(new Date().toISOString(), messageId);
  }

  saveMessage(userId: string, messageId: string) {
    this.db.prepare(`
      INSERT OR IGNORE INTO saved_messages (user_id, message_id, saved_at)
      VALUES (?, ?, ?)
    `).run(userId, messageId, new Date().toISOString());
  }

  unsaveMessage(userId: string, messageId: string) {
    this.db.prepare("DELETE FROM saved_messages WHERE user_id = ? AND message_id = ?")
      .run(userId, messageId);
  }

  listSavedMessages(userId: string) {
    return this.db.prepare(`
      SELECT m.id, m.thread_id as threadId, m.user_id as userId,
        author.username, author.display_name as displayName, author.avatar_url as avatarUrl,
        m.body, m.reply_to_message_id as replyToMessageId,
        m.edited_at as editedAt, m.created_at as createdAt,
        t.title as threadTitle, t.kind as threadKind, t.room_id as roomId,
        r.name as roomName, sm.saved_at as savedAt
      FROM saved_messages sm
      JOIN messages m ON m.id = sm.message_id
      JOIN users author ON author.id = m.user_id
      JOIN threads t ON t.id = m.thread_id
      LEFT JOIN rooms r ON r.id = t.room_id
      WHERE sm.user_id = @userId AND m.deleted_at IS NULL
        AND ((t.kind = 'text' AND t.room_id IS NOT NULL AND EXISTS
          (SELECT 1 FROM room_members rm WHERE rm.room_id = t.room_id AND rm.user_id = @userId))
          OR (t.kind = 'whisper' AND EXISTS
          (SELECT 1 FROM thread_members tm WHERE tm.thread_id = t.id AND tm.user_id = @userId))
          OR (t.kind = 'text' AND t.room_id IS NULL AND EXISTS
          (SELECT 1 FROM thread_members tm WHERE tm.thread_id = t.id AND tm.user_id = @userId)))
      ORDER BY sm.saved_at DESC, m.rowid DESC
    `).all({ userId }) as SavedMessageRecord[];
  }

  deleteMentionNotificationsForMessage(messageId: string) {
    this.db.prepare(`
    DELETE FROM mention_notifications
    WHERE message_id = ?
  `).run(messageId);
  }

  // Pinned messages
  pinMessage(input: { threadId: string; messageId: string; pinnedByUserId: string }) {
    const existing = this.getPinnedMessage(input.messageId);
    if (existing) {
      return { pin: existing, created: false };
    }

    const id = randomUUID();
    const pinnedAt = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO pinned_messages (id, thread_id, message_id, pinned_by_user_id, pinned_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, input.threadId, input.messageId, input.pinnedByUserId, pinnedAt);

    return { pin: this.getPinnedMessage(input.messageId)!, created: true };
  }

  unpinMessage(threadId: string, messageId: string) {
    const result = this.db.prepare(`
      DELETE FROM pinned_messages
      WHERE thread_id = ? AND message_id = ?
    `).run(threadId, messageId);

    return result.changes > 0;
  }

  getPinnedMessage(messageId: string) {
    return this.db.prepare(`
      SELECT
        pm.id as pinId,
        pm.message_id as messageId,
        pm.thread_id as threadId,
        m.user_id as userId,
        author.username,
        author.display_name as displayName,
        author.avatar_url as avatarUrl,
        m.body,
        m.reply_to_message_id as replyToMessageId,
        m.edited_at as editedAt,
        m.created_at as createdAt,
        pm.pinned_at as pinnedAt,
        pm.pinned_by_user_id as pinnedByUserId,
        pinner.username as pinnedByUsername,
        pinner.display_name as pinnedByDisplayName
      FROM pinned_messages pm
      INNER JOIN messages m ON m.id = pm.message_id
      INNER JOIN users author ON author.id = m.user_id
      INNER JOIN users pinner ON pinner.id = pm.pinned_by_user_id
      WHERE pm.message_id = ? AND m.deleted_at IS NULL
    `).get(messageId) as PinnedMessageRecord | undefined;
  }

  listPinnedMessages(threadId: string) {
    return this.db.prepare(`
      SELECT
        pm.id as pinId,
        pm.message_id as messageId,
        pm.thread_id as threadId,
        m.user_id as userId,
        author.username,
        author.display_name as displayName,
        author.avatar_url as avatarUrl,
        m.body,
        m.reply_to_message_id as replyToMessageId,
        m.edited_at as editedAt,
        m.created_at as createdAt,
        pm.pinned_at as pinnedAt,
        pm.pinned_by_user_id as pinnedByUserId,
        pinner.username as pinnedByUsername,
        pinner.display_name as pinnedByDisplayName
      FROM pinned_messages pm
      INNER JOIN messages m ON m.id = pm.message_id
      INNER JOIN users author ON author.id = m.user_id
      INNER JOIN users pinner ON pinner.id = pm.pinned_by_user_id
      WHERE pm.thread_id = ? AND m.deleted_at IS NULL
      ORDER BY pm.pinned_at DESC
    `).all(threadId) as PinnedMessageRecord[];
  }

  // Reactions
  addReaction(input: { messageId: string; userId: string; emoji: string }) {
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    try {
      this.db.prepare(`
      INSERT INTO reactions (id, message_id, user_id, emoji, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, input.messageId, input.userId, input.emoji, createdAt);
    }
    catch (error) {
      // Unique constraint violation - reaction already exists
      if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
        return null;
      }
      throw error;
    }

    return this.getReactionById(id);
  }

  removeReaction(input: { messageId: string; userId: string; emoji: string }) {
    this.db.prepare(`
    DELETE FROM reactions
    WHERE message_id = ? AND user_id = ? AND emoji = ?
  `).run(input.messageId, input.userId, input.emoji);
  }

  getReactionById(reactionId: string) {
    return this.db.prepare(`
    SELECT
      r.id,
      r.message_id as messageId,
      r.user_id as userId,
      r.emoji,
      r.created_at as createdAt,
      u.username,
      u.display_name as displayName,
      u.avatar_url as avatarUrl
    FROM reactions r
    INNER JOIN users u ON u.id = r.user_id
    WHERE r.id = ?
  `).get(reactionId);
  }

  getReactionsForMessage(messageId: string) {
    return this.db.prepare(`
    SELECT
      r.id,
      r.message_id as messageId,
      r.user_id as userId,
      r.emoji,
      r.created_at as createdAt,
      u.username,
      u.display_name as displayName,
      u.avatar_url as avatarUrl
    FROM reactions r
    INNER JOIN users u ON u.id = r.user_id
    WHERE r.message_id = ?
    ORDER BY r.created_at ASC
  `).all(messageId);
  }

  getReactionsForMessages(messageIds: string[]) {
    if (messageIds.length === 0)
      return [];
    const placeholders = messageIds.map(() => '?').join(',');
    return this.db.prepare(`
    SELECT
      r.id,
      r.message_id as messageId,
      r.user_id as userId,
      r.emoji,
      r.created_at as createdAt,
      u.username,
      u.display_name as displayName,
      u.avatar_url as avatarUrl
    FROM reactions r
    INNER JOIN users u ON u.id = r.user_id
    WHERE r.message_id IN (${placeholders})
    ORDER BY r.created_at ASC
  `).all(...messageIds);
  }

  getMessageById(messageId: string) {
    return this.db.prepare(`
      SELECT
        m.id,
        m.thread_id as threadId,
        m.user_id as userId,
        u.username,
        u.display_name as displayName,
        u.avatar_url as avatarUrl,
        m.body,
        m.reply_to_message_id as replyToMessageId,
        m.edited_at as editedAt,
        m.created_at as createdAt,
        pm.pinned_at as pinnedAt,
        pm.pinned_by_user_id as pinnedByUserId
      FROM messages m
      INNER JOIN users u ON u.id = m.user_id
      LEFT JOIN pinned_messages pm ON pm.message_id = m.id
      WHERE m.id = ? AND m.deleted_at IS NULL
    `).get(messageId) as MessageRecord | undefined;
  }

  listMessages(threadId: string, limit = 50) {
    return this.db.prepare(`
      SELECT
        m.id,
        m.thread_id as threadId,
        m.user_id as userId,
        u.username,
        u.display_name as displayName,
        u.avatar_url as avatarUrl,
        m.body,
        m.reply_to_message_id as replyToMessageId,
        m.edited_at as editedAt,
        m.created_at as createdAt,
        pm.pinned_at as pinnedAt,
        pm.pinned_by_user_id as pinnedByUserId
      FROM messages m
      INNER JOIN users u ON u.id = m.user_id
      LEFT JOIN pinned_messages pm ON pm.message_id = m.id
      WHERE m.thread_id = ? AND m.deleted_at IS NULL
      ORDER BY m.created_at DESC
      LIMIT ?
    `).all(threadId, limit) as MessageRecord[];
  }

  listMessagesThrough(threadId: string, messageId: string) {
    const target = this.getMessageById(messageId);
    if (!target || target.threadId !== threadId) return null;
    return this.db.prepare(`
      WITH older AS (
        SELECT rowid FROM messages
        WHERE thread_id = @threadId AND deleted_at IS NULL
          AND (created_at < @createdAt OR (created_at = @createdAt AND rowid <= (SELECT rowid FROM messages WHERE id = @messageId)))
        ORDER BY created_at DESC, rowid DESC LIMIT 50
      )
      SELECT m.id, m.thread_id as threadId, m.user_id as userId,
        u.username, u.display_name as displayName, u.avatar_url as avatarUrl,
        m.body, m.reply_to_message_id as replyToMessageId,
        m.edited_at as editedAt, m.created_at as createdAt,
        pm.pinned_at as pinnedAt, pm.pinned_by_user_id as pinnedByUserId
      FROM messages m JOIN users u ON u.id = m.user_id
      LEFT JOIN pinned_messages pm ON pm.message_id = m.id
      WHERE m.thread_id = @threadId AND m.deleted_at IS NULL
        AND (m.rowid IN (SELECT rowid FROM older)
          OR m.created_at > @createdAt
          OR (m.created_at = @createdAt AND m.rowid > (SELECT rowid FROM messages WHERE id = @messageId)))
      ORDER BY m.created_at DESC, m.rowid DESC
    `).all({ threadId, createdAt: target.createdAt, messageId }) as MessageRecord[];
  }

  searchMessages(viewerId: string, filters: MessageSearchFilters) {
    const clauses = [
      "m.deleted_at IS NULL",
      `((t.kind = 'text' AND t.room_id IS NOT NULL AND EXISTS
        (SELECT 1 FROM room_members rm WHERE rm.room_id = t.room_id AND rm.user_id = @viewerId))
        OR (t.kind = 'whisper' AND EXISTS
        (SELECT 1 FROM thread_members tm WHERE tm.thread_id = t.id AND tm.user_id = @viewerId))
        OR (t.kind = 'text' AND t.room_id IS NULL AND EXISTS
        (SELECT 1 FROM thread_members tm WHERE tm.thread_id = t.id AND tm.user_id = @viewerId)))`
    ];
    const params: Record<string, string | number> = { viewerId, limit: filters.limit, offset: filters.offset };
    if (filters.query) {
      clauses.push("m.body LIKE @query ESCAPE '\\' COLLATE NOCASE");
      params.query = `%${filters.query.replace(/[\\%_]/g, "\\$&")}%`;
    }
    if (filters.userId) { clauses.push("m.user_id = @userId"); params.userId = filters.userId; }
    if (filters.roomId) { clauses.push("t.room_id = @roomId"); params.roomId = filters.roomId; }
    if (filters.threadId) { clauses.push("t.id = @threadId"); params.threadId = filters.threadId; }
    if (filters.after) { clauses.push("m.created_at >= @after"); params.after = filters.after; }
    if (filters.before) { clauses.push("m.created_at < @before"); params.before = filters.before; }
    if (filters.hasLink) clauses.push("has_link(m.body) = 1");
    if (filters.hasAttachment) clauses.push("has_attachment(m.body) = 1");
    if (filters.mentions) { clauses.push("has_mention(m.body, @mentions) = 1"); params.mentions = filters.mentions; }
    return this.db.prepare(`
      SELECT m.id, m.thread_id as threadId, m.user_id as userId,
        u.username, u.display_name as displayName, u.avatar_url as avatarUrl,
        m.body, m.reply_to_message_id as replyToMessageId,
        m.edited_at as editedAt, m.created_at as createdAt,
        t.title as threadTitle, t.kind as threadKind,
        t.room_id as roomId, r.name as roomName
      FROM messages m JOIN users u ON u.id = m.user_id
      JOIN threads t ON t.id = m.thread_id
      LEFT JOIN rooms r ON r.id = t.room_id
      WHERE ${clauses.join(" AND ")}
      ORDER BY m.created_at DESC, m.rowid DESC LIMIT @limit OFFSET @offset
    `).all(params) as SearchMessageRecord[];
  }

  listUsers() {
    return this.db.prepare(`
      SELECT
        id,
        username,
        display_name as displayName,
        avatar_url as avatarUrl,
        bio,
        status_text as statusText,
        created_at as createdAt
      FROM users
      ORDER BY username ASC
    `).all() as SafeUser[];
  }

  createRoom(input: {
    name: string;
    slug?: string | null;
    description?: string;
    hostUserId: string;
  }) {
    const room: RoomRecord & { roomPassHash: string } = {
      id: randomUUID(),
      name: input.name,
      slug: input.slug ?? null,
      description: input.description ?? "",
      rules: "",
      welcomeMessage: "",
      onboardingSteps: [],
      onboardingCompletedAt: null,
      hostUserId: input.hostUserId,
      roomPass: null,
      iconUrl: null,
      roomPassHash: "",
      createdAt: new Date().toISOString()
    };

    this.db.prepare(`
      INSERT INTO rooms (id, name, slug, description, host_user_id, room_pass_hash, room_pass, icon_url, created_at)
      VALUES (@id, @name, @slug, @description, @hostUserId, @roomPassHash, @roomPass, @iconUrl, @createdAt)
    `).run(room);

    this.addMemberToRoom(room.id, room.hostUserId, "host");
    this.completeRoomOnboarding(room.id, room.hostUserId);

    return { ...this.getRoomById(room.id)!, onboardingCompletedAt: new Date().toISOString() } satisfies RoomRecord;
  }

  addMemberToRoom(roomId: string, userId: string, role: string) {
    const result = this.db.prepare(`
      INSERT OR IGNORE INTO room_members (room_id, user_id, role)
      VALUES (?, ?, ?)
    `).run(roomId, userId, role);

    return result.changes > 0;
  }

  isRoomMember(roomId: string, userId: string) {
    const row = this.db.prepare(`
      SELECT 1
      FROM room_members
      WHERE room_id = ? AND user_id = ?
    `).get(roomId, userId);

    return Boolean(row);
  }

  listRoomsForUser(userId: string) {
    const rows = this.db.prepare(`
      SELECT
        r.id,
        r.name,
        r.slug,
        r.description,
        r.rules,
        r.welcome_message as welcomeMessage,
        r.onboarding_steps as onboardingSteps,
        rm.onboarding_completed_at as onboardingCompletedAt,
        r.host_user_id as hostUserId,
        r.room_pass as roomPass,
        r.icon_url as iconUrl,
        r.created_at as createdAt
      FROM rooms r
             INNER JOIN room_members rm ON rm.room_id = r.id
      WHERE rm.user_id = ?
      ORDER BY r.name COLLATE NOCASE ASC
    `).all(userId) as RoomRow[];
    return rows.map(decodeRoom);
  }

  listUsersForRoom(roomId: string) {
    return this.db.prepare(`
      SELECT
        u.id,
        u.username,
        u.display_name as displayName,
        u.avatar_url as avatarUrl,
        u.bio,
        u.status_text as statusText,
        u.created_at as createdAt
      FROM room_members rm
      INNER JOIN users u ON u.id = rm.user_id
      WHERE rm.room_id = ?
      ORDER BY u.username COLLATE NOCASE ASC
    `).all(roomId) as SafeUser[];
  }

  getThreadById(threadId: string) {
    return this.db.prepare(`
    SELECT
      id,
      kind,
      title,
      slug,
      created_by as createdBy,
      is_private as isPrivate,
      room_id as roomId,
      created_at as createdAt
    FROM threads
    WHERE id = ?
  `).get(threadId) as ThreadRecord | undefined;
  }

  updateUserProfile(input: {
    userId: string;
    displayName: string;
    avatarUrl: string | null;
    bio: string;
    statusText: string;
    isBioPublic: number;
    isStatusPublic: number;
    isAvatarPublic: number;
  }) {
    this.db.prepare(`
      UPDATE users
      SET display_name = @displayName,
          avatar_url = @avatarUrl,
          bio = @bio,
          status_text = @statusText,
          is_bio_public = @isBioPublic,
          is_status_public = @isStatusPublic,
          is_avatar_public = @isAvatarPublic
      WHERE id = @userId
    `).run(input);

    return this.findUserById(input.userId);
  }

  listWhispersForUser(userId: string) {
    return this.db.prepare(`
    SELECT
      t.id,
      t.kind,
      COALESCE(other_user.display_name, other_user.username) as title,
      t.slug,
      t.created_by as createdBy,
      t.is_private as isPrivate,
      t.room_id as roomId,
      t.created_at as createdAt
    FROM threads t
    INNER JOIN thread_members self_member
      ON self_member.thread_id = t.id AND self_member.user_id = ?
    INNER JOIN thread_members other_member
      ON other_member.thread_id = t.id AND other_member.user_id <> ?
    INNER JOIN users other_user
      ON other_user.id = other_member.user_id
    WHERE t.kind = 'whisper'
    ORDER BY t.created_at DESC
  `).all(userId, userId) as ThreadRecord[];
  }

  findWhisperBetweenUsers(userAId: string, userBId: string) {
    return this.db.prepare(`
    SELECT
      t.id,
      t.kind,
      t.title,
      t.slug,
      t.created_by as createdBy,
      t.is_private as isPrivate,
      t.room_id as roomId,
      t.created_at as createdAt
    FROM threads t
    INNER JOIN thread_members a
      ON a.thread_id = t.id AND a.user_id = ?
    INNER JOIN thread_members b
      ON b.thread_id = t.id AND b.user_id = ?
    WHERE t.kind = 'whisper'
    LIMIT 1
  `).get(userAId, userBId) as ThreadRecord | undefined;
  }

  createWhisper(input: { creatorId: string; targetUserId: string }) {
    const target = this.findUserById(input.targetUserId);
    const thread: ThreadRecord = {
      id: randomUUID(),
      kind: "whisper",
      title: target?.displayName ?? target?.username ?? "Whisper",
      slug: null,
      createdBy: input.creatorId,
      isPrivate: 1,
      roomId: null,
      createdAt: new Date().toISOString()
    };

    this.db.prepare(`
    INSERT INTO threads (id, kind, title, slug, created_by, is_private, room_id, created_at)
    VALUES (@id, @kind, @title, @slug, @createdBy, @isPrivate, @roomId, @createdAt)
  `).run(thread);

    this.addMemberToThread(thread.id, input.creatorId, "member");
    this.addMemberToThread(thread.id, input.targetUserId, "member");

    return thread;
  }

  createSession(input: {
    userId: string;
    deviceName: string;
    userAgent: string;
    ipAddress: string;
  }) {
    const now = new Date().toISOString();
    const session: SessionRecord = {
      id: randomUUID(),
      userId: input.userId,
      deviceName: input.deviceName,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      createdAt: now,
      lastActiveAt: now,
      revokedAt: null
    };

    this.db.prepare(`
      INSERT INTO sessions (id, user_id, device_name, user_agent, ip_address, created_at, last_active_at, revoked_at)
      VALUES (@id, @userId, @deviceName, @userAgent, @ipAddress, @createdAt, @lastActiveAt, @revokedAt)
    `).run(session);

    return session;
  }

  findSessionById(sessionId: string) {
    return this.db.prepare(`
      SELECT
        id,
        user_id as userId,
        device_name as deviceName,
        user_agent as userAgent,
        ip_address as ipAddress,
        created_at as createdAt,
        last_active_at as lastActiveAt,
        revoked_at as revokedAt
      FROM sessions
      WHERE id = ?
    `).get(sessionId) as SessionRecord | undefined;
  }

  findActiveSessionById(sessionId: string) {
    return this.db.prepare(`
      SELECT
        id,
        user_id as userId,
        device_name as deviceName,
        user_agent as userAgent,
        ip_address as ipAddress,
        created_at as createdAt,
        last_active_at as lastActiveAt,
        revoked_at as revokedAt
      FROM sessions
      WHERE id = ? AND revoked_at IS NULL
    `).get(sessionId) as SessionRecord | undefined;
  }

  listActiveSessionsForUser(userId: string) {
    return this.db.prepare(`
      SELECT
        id,
        user_id as userId,
        device_name as deviceName,
        user_agent as userAgent,
        ip_address as ipAddress,
        created_at as createdAt,
        last_active_at as lastActiveAt,
        revoked_at as revokedAt
      FROM sessions
      WHERE user_id = ? AND revoked_at IS NULL
      ORDER BY last_active_at DESC, created_at DESC
    `).all(userId) as SessionRecord[];
  }

  touchSession(sessionId: string, metadata?: { ipAddress?: string; userAgent?: string; deviceName?: string }) {
    const now = new Date().toISOString();
    if (metadata && (metadata.ipAddress !== undefined || metadata.userAgent !== undefined || metadata.deviceName !== undefined)) {
      this.db.prepare(`
        UPDATE sessions
        SET last_active_at = ?,
            ip_address = COALESCE(?, ip_address),
            user_agent = COALESCE(?, user_agent),
            device_name = COALESCE(?, device_name)
        WHERE id = ? AND revoked_at IS NULL
      `).run(
        now,
        metadata.ipAddress ?? null,
        metadata.userAgent ?? null,
        metadata.deviceName ?? null,
        sessionId
      );
      return;
    }

    this.db.prepare(`
      UPDATE sessions
      SET last_active_at = ?
      WHERE id = ? AND revoked_at IS NULL
    `).run(now, sessionId);
  }

  touchSessionIfStale(session: SessionRecord, metadata?: { ipAddress?: string }, thresholdMs = 30000) {
    const lastActiveMs = Date.parse(session.lastActiveAt);
    const ipChanged = metadata?.ipAddress !== undefined && metadata.ipAddress !== "" && metadata.ipAddress !== session.ipAddress;
    if (Number.isNaN(lastActiveMs) || Date.now() - lastActiveMs >= thresholdMs || ipChanged) {
      this.touchSession(session.id, ipChanged ? { ipAddress: metadata?.ipAddress } : undefined);
    }
  }

  revokeSession(sessionId: string, userId: string) {
    const now = new Date().toISOString();
    const result = this.db.prepare(`
      UPDATE sessions
      SET revoked_at = ?
      WHERE id = ? AND user_id = ? AND revoked_at IS NULL
    `).run(now, sessionId, userId);

    return result.changes > 0;
  }

  revokeAllSessionsForUser(userId: string, exceptSessionId?: string) {
    const now = new Date().toISOString();
    const rows = exceptSessionId
      ? (this.db.prepare(`
          SELECT id FROM sessions
          WHERE user_id = ? AND revoked_at IS NULL AND id <> ?
        `).all(userId, exceptSessionId) as Array<{ id: string }>)
      : (this.db.prepare(`
          SELECT id FROM sessions
          WHERE user_id = ? AND revoked_at IS NULL
        `).all(userId) as Array<{ id: string }>);

    if (rows.length === 0) return [];

    if (exceptSessionId) {
      this.db.prepare(`
        UPDATE sessions
        SET revoked_at = ?
        WHERE user_id = ? AND revoked_at IS NULL AND id <> ?
      `).run(now, userId, exceptSessionId);
    } else {
      this.db.prepare(`
        UPDATE sessions
        SET revoked_at = ?
        WHERE user_id = ? AND revoked_at IS NULL
      `).run(now, userId);
    }

    return rows.map((row) => row.id);
  }

  private toSafeUser(user: UserRecord): SafeUser {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      statusText: user.statusText,
      isBioPublic: user.isBioPublic ?? 1,
      isStatusPublic: user.isStatusPublic ?? 1,
      isAvatarPublic: user.isAvatarPublic ?? 1,
      createdAt: user.createdAt
    };
  }
}
