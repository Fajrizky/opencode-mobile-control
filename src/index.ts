import { Plugin } from "@opencode/plugin"

export default Plugin.define({
  id: "mobile-control",
  async setup(ctx) {
    await ctx.command.transform((editor) => {
      const mk = (name: string, description: string, fn: (sid: string) => Promise<void>) =>
        editor.add({
          name,
          description,
          execute: async ({ sessionID }: any) => {
            try { await fn(sessionID) } catch (e: any) {
              await ctx.session.synthetic({ sessionID, text: `mobile-control error: ${e?.message ?? e}` })
            }
          },
        })

      mk("mc", "Mobile control help", async (sid) => {
        await ctx.session.synthetic({
          sessionID: sid,
          text: [
            "Mobile Control ready.",
            "Slash commands: /mc, /interrupt, /compact, /approve, /deny",
            "Tool: mobile_control (AI-assisted control).",
            "Overlay: install web/opencode-mobile-overlay.user.js (Tampermonkey/Kiwi).",
          ].join("\n"),
        })
      })

      mk("interrupt", "Interrupt current session (mobile quick action)", async (sid) => {
        await ctx.session.interrupt({ sessionID: sid })
        await ctx.session.synthetic({ sessionID: sid, text: "Interrupted." })
      })

      mk("compact", "Compact current session (mobile quick action)", async (sid) => {
        await ctx.session.compact({ sessionID: sid })
        await ctx.session.synthetic({ sessionID: sid, text: "Compacted." })
      })

      mk("approve", "Approve first pending permission (once)", async (sid) => {
        const res: any = await ctx.permission.list({ sessionID: sid })
        const list = res?.data ?? res ?? []
        if (!Array.isArray(list) || list.length === 0) {
          await ctx.session.synthetic({ sessionID: sid, text: "No pending permissions." })
          return
        }
        await ctx.permission.reply({ sessionID: sid, requestID: list[0].id, decision: "once" })
        await ctx.session.synthetic({ sessionID: sid, text: `Approved ${list[0].id}` })
      })

      mk("deny", "Reject first pending permission", async (sid) => {
        const res: any = await ctx.permission.list({ sessionID: sid })
        const list = res?.data ?? res ?? []
        if (!Array.isArray(list) || list.length === 0) {
          await ctx.session.synthetic({ sessionID: sid, text: "No pending permissions." })
          return
        }
        await ctx.permission.reply({ sessionID: sid, requestID: list[0].id, decision: "reject" })
        await ctx.session.synthetic({ sessionID: sid, text: `Rejected ${list[0].id}` })
      })
    })

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "mobile_control",
        description:
          "Control OpenCode from a mobile web client: sessions, agents, models, permissions, interrupt, compact.",
        input: {
          type: "object",
          properties: {
            action: {
              type: "string",
              enum: [
                "list_sessions",
                "list_agents",
                "list_models",
                "list_permissions",
                "reply_permission",
                "interrupt",
                "compact",
                "switch_agent",
                "switch_model",
              ],
            },
            sessionID: { type: "string" },
            requestID: { type: "string" },
            decision: { type: "string", enum: ["once", "always", "reject"] },
            message: { type: "string" },
            agent: { type: "string" },
            model: {
              type: "object",
              properties: {
                providerID: { type: "string" },
                id: { type: "string" },
                variant: { type: "string" },
              },
              required: ["providerID", "id"],
            },
          },
          required: ["action"],
          additionalProperties: false,
        },
        execute: async (input: any, context: any) => {
          const sid = input.sessionID || context.sessionID
          switch (input.action) {
            case "list_sessions": {
              const page = await ctx.session.list({ directory: ctx.location.directory, limit: 50 })
              const items = (page as any)?.data ?? page
              return { content: JSON.stringify(items, null, 2) }
            }
            case "list_agents": {
              const res = await ctx.agent.list()
              const items = (res as any)?.data ?? res
              return { content: JSON.stringify(items, null, 2) }
            }
            case "list_models": {
              const res = await ctx.model.list()
              const items = (res as any)?.data ?? res
              return { content: JSON.stringify(items, null, 2) }
            }
            case "list_permissions": {
              const res = await ctx.permission.list({ sessionID: sid })
              const items = (res as any)?.data ?? res
              return { content: JSON.stringify(items, null, 2) }
            }
            case "reply_permission": {
              await ctx.permission.reply({
                sessionID: sid,
                requestID: input.requestID,
                decision: input.decision,
                message: input.message,
              })
              return { content: `Permission ${input.requestID} -> ${input.decision}` }
            }
            case "interrupt": {
              const res = await ctx.session.interrupt({ sessionID: sid })
              return { content: JSON.stringify(res) }
            }
            case "compact": {
              const res = await ctx.session.compact({ sessionID: sid })
              return { content: JSON.stringify(res) }
            }
            case "switch_agent": {
              await ctx.session.switchAgent({ sessionID: sid, agent: input.agent })
              return { content: `Switched agent to ${input.agent}` }
            }
            case "switch_model": {
              await ctx.session.switchModel({ sessionID: sid, model: input.model })
              return { content: `Switched model to ${input.model.providerID}/${input.model.id}` }
            }
            default:
              return { content: `Unknown action: ${input.action}` }
          }
        },
      })
    })

    return () => {}
  },
})