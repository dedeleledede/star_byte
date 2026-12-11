import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

export const savedMessageRoutes: FastifyPluginAsync = async (app) => {
  app.get("/saved-messages", { preHandler: app.authenticate }, async (request) => ({
    messages: app.db.listSavedMessages(request.currentUser!.id)
  }));

  const paramsSchema = z.object({ threadId: z.string().uuid(), messageId: z.string().uuid() });

  app.post("/threads/:threadId/messages/:messageId/save", { preHandler: app.authenticate }, async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "invalid params" });

    const { threadId, messageId } = params.data;
    if (!app.db.getThreadById(threadId)) return reply.code(404).send({ error: "thread not found" });
    const userId = request.currentUser!.id;
    if (!app.db.canAccessThread(threadId, userId)) return reply.code(403).send({ error: "forbidden" });
    const message = app.db.getMessageById(messageId);
    if (!message || message.threadId !== threadId) return reply.code(404).send({ error: "message not found" });

    app.db.saveMessage(userId, messageId);
    return { ok: true as const };
  });

  app.delete("/threads/:threadId/messages/:messageId/save", { preHandler: app.authenticate }, async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "invalid params" });

    const { threadId, messageId } = params.data;
    if (!app.db.getThreadById(threadId)) return reply.code(404).send({ error: "thread not found" });
    const userId = request.currentUser!.id;
    if (!app.db.canAccessThread(threadId, userId)) return reply.code(403).send({ error: "forbidden" });
    const message = app.db.getMessageById(messageId);
    if (!message || message.threadId !== threadId) return reply.code(404).send({ error: "message not found" });

    app.db.unsaveMessage(userId, messageId);
    return { ok: true as const };
  });
};
